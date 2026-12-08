import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { runCommand } from '../server/commands.mjs'

test('perfil sin compensación no recibe salario ni importes de liquidación', async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Requiere Firestore Emulator aislado')
  const db = getFirestore(initializeApp({ projectId: 'demo-identity-corte-02' }, `privacy-${crypto.randomUUID()}`))
  const companyId = `privacy-${crypto.randomUUID()}`
  const actor = { uid: 'viewer', role: 'GH', companyId }
  await db.doc(`tenants/${companyId}/members/viewer`).set({ ...actor, status: 'active', allowedAreas: ['people', 'contracts', 'pilotCases', 'settlements', 'payments'] })
  await db.doc(`tenants/${companyId}/people/person`).set({ id: 'person', entityId: 'person', companyId, label: 'Persona ficticia', salaryCop: 7654321, validFrom: '2026-01-01' })
  await db.doc(`tenants/${companyId}/settlements/settlement`).set({ id: 'settlement', personId: 'person', companyId, date: '2026-12-04', concepts: [{ key: 'cesantias', label: 'Cesantías', calculatedCop: 123456 }] })
  const result = await runCommand(db, () => '2026-12-04T15:00:00Z', actor, 'payrollRead', { companyId, eventId: crypto.randomUUID() })
  assert.equal(result.people[0].salaryCop, undefined)
  assert.equal(result.settlements.length, 0)
  assert.ok(result.forecast.every(row => row.costCop === null || row.costCop === undefined))
})

test('una anomalía resuelta no admite una segunda decisión', async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Requiere Firestore Emulator aislado')
  const db = getFirestore(initializeApp({ projectId: 'demo-identity-corte-02' }, `resolve-${crypto.randomUUID()}`))
  const companyId = `resolve-${crypto.randomUUID()}`
  const actor = { uid: 'staff', role: 'GH', companyId }
  await db.doc(`tenants/${companyId}/members/staff`).set({ ...actor, status: 'active' })
  await db.doc(`tenants/${companyId}/anomalies/a`).set({ id: 'a', companyId, ownerUid: 'employee', state: 'Abierta' })
  const resolve = () => runCommand(db, () => '2026-12-04T15:00:00Z', actor, 'payrollSave', { companyId, eventId: crypto.randomUUID(), action: 'resolve', targetId: 'a', reason: 'Soporte revisado' })
  await resolve()
  await assert.rejects(resolve(), /resuelta|cerrada|ya se resolvió/i)
})

test('contrato posterior prevalece sobre una edición salarial anterior en ficha y pronóstico', async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Requiere Firestore Emulator aislado')
  const db = getFirestore(initializeApp({ projectId: 'demo-identity-corte-02' }, `salary-${crypto.randomUUID()}`))
  const companyId = `salary-${crypto.randomUUID()}`
  const actor = { uid: 'staff', role: 'GH', companyId }
  await db.doc(`tenants/${companyId}/members/staff`).set({ ...actor, status: 'active' })
  await db.doc(`tenants/${companyId}/people/person`).set({ id: 'person', entityId: 'person', companyId, label: 'Persona ficticia', validFrom: '2026-01-01' })
  await db.doc(`tenants/${companyId}/compensation/old`).set({ id: 'old', personId: 'person', companyId, validFrom: '2026-05-12', createdAt: '2026-05-12T10:00:00Z', fields: { salaryCop: 4400000, transportCop: 0 } })
  await db.doc(`tenants/${companyId}/contracts/new`).set({ id: 'new', entityId: 'new', personId: 'person', companyId, validFrom: '2026-01-01', createdAt: '2026-06-01T10:00:00Z', salaryCop: 3000000, transportCop: 0 })
  const result = await runCommand(db, () => '2026-12-04T15:00:00Z', actor, 'payrollRead', { companyId, eventId: crypto.randomUUID(), start: '2026-12-01' })
  assert.equal(result.people[0].salaryCop, 3000000)
  assert.equal(result.forecast[0].grossCop, 3000000)
})

test('importación rechaza dos filas de horas para la misma persona y fecha en un lote', async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Requiere Firestore Emulator aislado')
  const db = getFirestore(initializeApp({ projectId: 'demo-identity-corte-02' }, `import-${crypto.randomUUID()}`))
  const companyId = `import-${crypto.randomUUID()}`
  const actor = { uid: 'staff', role: 'GH', companyId }
  await db.doc(`tenants/${companyId}/members/staff`).set({ ...actor, status: 'active' })
  await db.doc(`tenants/${companyId}/people/person`).set({ id: 'person', entityId: 'person', companyId, label: 'Persona ficticia' })
  const file = { name: 'hours.csv', base64: Buffer.from('Fecha;Entrada;Salida almuerzo;Regreso;Salida\n11/05/2026;08:00;12:00;13:00;17:00\n11/05/2026;08:30;12:00;13:00;17:30').toString('base64') }
  const preview = await runCommand(db, () => '2026-12-04T15:00:00Z', actor, 'payrollPreview', { companyId, eventId: crypto.randomUUID(), kind: 'hours', personId: 'person', file })
  assert.equal(preview.rows.length, 2)
  await assert.rejects(runCommand(db, () => '2026-12-04T15:00:00Z', actor, 'payrollImport', { companyId, eventId: crypto.randomUUID(), batchId: preview.batchId, rowIds: preview.rows.map(r => r.id) }), /misma fecha|duplicad/i)
})

test('importación de persona no pisa una edición posterior a la previsualización', async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Requiere Firestore Emulator aislado')
  const db = getFirestore(initializeApp({ projectId: 'demo-identity-corte-02' }, `people-${crypto.randomUUID()}`))
  const companyId = `people-${crypto.randomUUID()}`
  const actor = { uid: 'staff', role: 'GH', companyId }
  await db.doc(`tenants/${companyId}/members/staff`).set({ ...actor, status: 'active' })
  for (const [area, id, label] of [['employers', 'employer-a', 'Empresa A'], ['projects', 'project-a', 'Proyecto A'], ['sites', 'site-a', 'Sede A']]) {
    await db.doc(`tenants/${companyId}/${area}/${id}`).set({ id, companyId, label, revision: 0, createdAt: '2026-01-01T00:00:00Z' })
  }
  const call = (action, data) => runCommand(db, () => '2026-12-04T15:00:00Z', actor, 'payrollSave', { companyId, eventId: crypto.randomUUID(), action, ...data })
  const person = await call('person', { record: { label: 'Persona ficticia', document: 'AB-1', employer: 'Empresa A', project: 'Proyecto A', site: 'Sede A' } })
  const file = { name: 'people.csv', base64: Buffer.from('Nombre;Documento;Empresa\nNombre importado;ab-1;empresa a').toString('base64') }
  const preview = await runCommand(db, () => '2026-12-04T15:00:00Z', actor, 'payrollPreview', { companyId, eventId: crypto.randomUUID(), kind: 'people', file })
  await call('person', { record: { ...person, label: 'Edición reciente' }, expectedRevision: person.revision })
  await assert.rejects(runCommand(db, () => '2026-12-04T15:00:00Z', actor, 'payrollImport', { companyId, eventId: crypto.randomUUID(), batchId: preview.batchId, rowIds: preview.rows.map(r => r.id) }), /cambi[oó]|revisi[oó]n|actualiza/i)
})

test('corregir una fecha conserva en el historial toda la semana recalculada', async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Requiere Firestore Emulator aislado')
  const db = getFirestore(initializeApp({ projectId: 'demo-identity-corte-02' }, `history-${crypto.randomUUID()}`))
  const companyId = `history-${crypto.randomUUID()}`
  const actor = { uid: 'staff', role: 'GH', companyId }
  await db.doc(`tenants/${companyId}/members/staff`).set({ ...actor, status: 'active' })
  await db.doc(`tenants/${companyId}/people/person`).set({ id: 'person', entityId: 'person', companyId, label: 'Persona ficticia' })
  await db.doc(`tenants/${companyId}/pilotCases/case`).set({ id: 'case', companyId, personId: 'person', method: 'punch-recalculation-v2', revision: 0, days: [
    { id: 'monday', date: '2026-05-11', arrival: '06:00', departure: '20:00' },
    { id: 'tuesday', date: '2026-05-12', arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '17:00' },
  ] })
  const result = await runCommand(db, () => '2026-12-04T15:00:00Z', actor, 'payrollSave', { companyId, eventId: crypto.randomUUID(), action: 'correctHours', caseId: 'case', expectedRevision: 0, reason: 'Soporte de prueba', changes: [{ id: 'monday', arrival: '06:00', lunchOut: '12:00', lunchIn: '13:00', departure: '20:00' }] })
  const history = (await db.collection(`tenants/${companyId}/payrollHistory`).get()).docs[0].data()
  assert.equal(history.before.length, 2)
  assert.equal(history.after.length, 2)
  assert.equal(result.days.find(day => day.id === 'tuesday').weeklyExcessMinutes !== null, true)
})

test('marcación en festivo colombiano abre revisión aun sin calendario manual', async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Requiere Firestore Emulator aislado')
  const db = getFirestore(initializeApp({ projectId: 'demo-identity-corte-02' }, `holiday-${crypto.randomUUID()}`))
  const companyId = `holiday-${crypto.randomUUID()}`
  const actor = { uid: 'employee', role: 'Empleado', companyId }
  await db.doc(`tenants/${companyId}/members/employee`).set({ ...actor, status: 'active' })
  await db.doc(`tenants/${companyId}/consents/employee`).set({ companyId, ownerUid: 'employee', policyVersion: 'v1' })
  await runCommand(db, () => '2026-05-01T15:00:00Z', actor, 'punch', { companyId, eventId: crypto.randomUUID(), type: 'ARRIVAL', clientAt: '2026-05-01T15:00:00Z', consentVersion: 'v1', locationState: 'Dentro de sede' })
  const kinds = (await db.collection(`tenants/${companyId}/anomalies`).get()).docs.map(doc => doc.data().kind)
  assert.ok(kinds.includes('Festivo sin autorización'))
})
