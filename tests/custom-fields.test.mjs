import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { runCommand } from '../server/commands.mjs'
import { validateCustomFieldsSchema, sanitizeCustomFieldValues } from '../shared/custom-fields.mjs'
import { settlementComparison } from '../shared/payroll.mjs'

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'

const app = initializeApp({ projectId: 'demo-identity-corte-02' }, `custom-fields-test-${crypto.randomUUID()}`)
const db = getFirestore(app)
const clock = () => '2026-12-08T14:45:00.000Z'

after(async () => {
  await app.delete()
})

test('valida esquema de customFields y rechaza tipos u opciones inválidas', () => {
  const valid = validateCustomFieldsSchema({
    people: [{ key: 'eps', label: 'EPS', type: 'text', required: true }],
    contracts: [{ key: 'nivel_riesgo', label: 'Nivel ARL', type: 'select', options: ['I', 'II', 'III'], required: false }],
    sites: [{ key: 'capacidad', label: 'Capacidad', type: 'number', required: false }],
    projects: [{ key: 'fecha_entrega', label: 'Entrega', type: 'date', required: false }],
  })
  assert.equal(valid.people[0].key, 'eps')
  assert.throws(() => validateCustomFieldsSchema({ people: [{ key: 'lista_vacia', label: 'Lista vacía', type: 'select', options: [] }] }), /opci/i)
  assert.throws(() => validateCustomFieldsSchema({ unknownEntity: [] }), /entidad/i)
})

test('persiste definiciones y valores customFields en Personas, Contratos, Sedes y Proyectos sin alterar cálculo', async () => {
  const companyId = `cf-${crypto.randomUUID().slice(0, 8)}`
  const actor = { uid: 'ger-1', role: 'Gerencia', companyId }
  await db.doc(`tenants/${companyId}/members/ger-1`).set({ ...actor, status: 'active' })
  await db.doc(`tenants/${companyId}/employers/emp-1`).set({ id: 'emp-1', companyId, label: 'Constructora CF', revision: 1, createdAt: clock() })

  await runCommand(db, clock, actor, 'customFields', {
    companyId,
    eventId: crypto.randomUUID(),
    value: {
      people: [
        { key: 'eps', label: 'EPS', type: 'text', required: true },
        { key: 'talla', label: 'Talla', type: 'select', options: ['S', 'M', 'L'], required: false },
      ],
      contracts: [{ key: 'centro_costo', label: 'Centro de costo', type: 'number', required: false }],
      sites: [{ key: 'aforo', label: 'Aforo', type: 'number', required: false }],
      projects: [{ key: 'inicio_obra', label: 'Inicio obra', type: 'date', required: false }],
    },
  })

  const site = await runCommand(db, clock, actor, 'payrollSave', {
    companyId,
    eventId: crypto.randomUUID(),
    action: 'catalog',
    area: 'sites',
    record: { id: 'site-1', label: 'Sede Norte', customFields: { aforo: 45, extraIgnorado: 'hack' } },
  })
  assert.deepEqual(site.customFields, { aforo: 45 })

  const project = await runCommand(db, clock, actor, 'payrollSave', {
    companyId,
    eventId: crypto.randomUUID(),
    action: 'catalog',
    area: 'projects',
    record: { id: 'proj-1', label: 'Puente Sur', customFields: { inicio_obra: '2026-02-01' } },
  })
  assert.deepEqual(project.customFields, { inicio_obra: '2026-02-01' })

  await assert.rejects(
    runCommand(db, clock, actor, 'payrollSave', {
      companyId,
      eventId: crypto.randomUUID(),
      action: 'person',
      record: { label: 'Ana', employer: 'Constructora CF', project: 'Puente Sur', site: 'Sede Norte', validFrom: '2026-01-01', customFields: {} },
    }),
    /obligatorio.*EPS/i,
  )

  const person = await runCommand(db, clock, actor, 'payrollSave', {
    companyId,
    eventId: crypto.randomUUID(),
    action: 'person',
    record: {
      label: 'Ana',
      employer: 'Constructora CF',
      project: 'Puente Sur',
      site: 'Sede Norte',
      validFrom: '2026-01-01',
      salaryCop: 2000000,
      transportCop: 0,
      customFields: { eps: 'Sura', talla: 'M' },
    },
  })
  assert.deepEqual(person.customFields, { eps: 'Sura', talla: 'M' })

  const contract = await runCommand(db, clock, actor, 'payrollSave', {
    companyId,
    eventId: crypto.randomUUID(),
    action: 'contract',
    record: { personId: person.entityId, label: 'Contrato Obra', validFrom: '2026-01-01', salaryCop: 2000000, transportCop: 0, mode: 'MENSUAL', customFields: { centro_costo: 104 } },
  })
  assert.deepEqual(contract.customFields, { centro_costo: 104 })

  const workspace = await runCommand(db, clock, actor, 'payrollRead', { companyId, eventId: crypto.randomUUID() })
  assert.equal(workspace.customFields.people[0].key, 'eps')
  assert.equal(workspace.people[0].customFields.eps, 'Sura')

  // El motor determinista no se altera por customFields
  const baseCalc = settlementComparison({ salaryCop: 2000000, transportCop: 0, days: 30 })
  assert.deepEqual(sanitizeCustomFieldValues([], { eps: 'Sura' }), {})
  assert.equal(baseCalc[0].calculatedCop > 0, true)
})
