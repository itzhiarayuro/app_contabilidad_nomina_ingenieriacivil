import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { runCommand } from '../server/commands.mjs'

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'
const db = getFirestore(initializeApp({ projectId: 'demo-identity-corte-02' }, 'mvp-test'))
const ref = (area, id) => db.doc(`tenants/mvp/${area}/${id}`)
const employee = { uid: 'worker', role: 'Empleado', companyId: 'mvp' }
const gh = { uid: 'hr', role: 'GH', companyId: 'mvp' }
const gh2 = { uid: 'hr2', role: 'GH', companyId: 'mvp' }
const base = { companyId: 'mvp' }
const at = '2026-11-26T13:00:00.000Z'
const clock = () => at
const send = (actor, command, eventId, extra = {}) => runCommand(db, clock, actor, command, { ...base, eventId, ...extra })

test('vertical: versiones, jornada, corrida, obligación, liquidación y bloqueo', async () => {
  for (const actor of [employee, gh, gh2]) await ref('members', actor.uid).set({ ...actor, status: 'active' })
  await send(gh, 'upsertPerson', 'p1', { id: 'anon-worker', label: 'Persona ficticia', ownerUid: 'worker', validFrom: '2026-01-01' })
  await send(gh, 'upsertContract', 'c1', { id: 'contract-1', personId: 'anon-worker', salaryCop: 2100000, transportCop: 0, mode: 'FIN_CONTRATO', validFrom: '2026-01-01', validTo: '2026-11-26' })
  await send(gh, 'upsertSchedule', 's1', { id: 'schedule-1', contractId: 'contract-1', dailyMinutes: 420, weeklyMinutes: 2520, validFrom: '2026-01-01' })
  const lawyer = { uid: 'legal-fixture', role: 'Abogado', companyId: 'mvp' }
  await ref('members', lawyer.uid).set({ ...lawyer, status: 'active' })
  await send(gh, 'config', 'r1', { key: 'laborRule', validFrom: '2026-11-26', value: { divisor: 210, extraDayPercent: 25, extraNightPercent: 75 }, reason: 'Fuente sintética de prueba' })
  await send(lawyer, 'reviewRule', 'r1-approved', { proposalId: 'r1', decision: 'approve', reason: 'Aprobación sintética para probar el flujo' })
  await send(employee, 'consent', 'co1', { policyVersion: 'demo-v1' })
  const times = ['2026-11-26T13:00:00.000Z', '2026-11-26T17:00:00.000Z', '2026-11-26T18:00:00.000Z', '2026-11-26T22:00:00.000Z']
  for (const [i, type] of ['ARRIVAL', 'LUNCH_OUT', 'LUNCH_IN', 'DEPARTURE'].entries()) {
    await runCommand(db, () => times[i], employee, 'punch', { ...base, eventId: `mark-${i}`, type, clientAt: times[i], consentVersion: 'demo-v1', locationState: 'Dentro de sede' })
  }
  const run = await send(gh, 'calculateRun', 'run-1', { contractId: 'contract-1' })
  const pendingCorrection = await send(employee, 'correction', 'correction-before-lock', { targetId: 'mark-0', reason: 'Aclaración ficticia' })
  assert.equal(run.registeredMinutes, 480)
  assert.equal(run.proposedExtraMinutes, 60)
  assert.equal(run.amountCop, 12500)
  const obligation = (await ref('obligations', 'run-1').get()).data()
  assert.equal(obligation.mode, 'FIN_CONTRATO')
  assert.equal(obligation.dueAt, '2026-12-31')
  assert.deepEqual(await send(gh, 'calculateRun', 'run-1', { contractId: 'contract-1' }), run)
  const draft = await send(gh, 'draft', 'draft-1', { contractId: 'contract-1', concepts: { primaCop: 0 } })
  assert.ok(draft.concepts.primaCop > 0)
  assert.equal(draft.concepts.extrasCop, 12500)
  await assert.rejects(send(gh, 'approve', 'approve-self', { contractId: 'contract-1', targetId: 'draft-1' }), /propia/i)
  await send(gh2, 'approve', 'approve-1', { contractId: 'contract-1', targetId: 'draft-1' })
  await assert.rejects(send(gh, 'calculateRun', 'run-2', { contractId: 'contract-1' }), /bloquead/i)
  await assert.rejects(send(employee, 'correction', 'fix-1', { targetId: 'mark-0', reason: 'Corrección' }), /bloquead/i)
  await assert.rejects(send(gh, 'resolve', 'resolve-after-lock', { targetId: pendingCorrection.id, reason: 'Tardío', outcome: 'Resuelta' }), /bloquead/i)
  await assert.rejects(send(gh, 'upsertPerson', 'p2', { id: 'anon-worker', label: 'Nueva versión', ownerUid: 'worker', validFrom: '2026-12-01' }), /bloquead/i)
  await assert.rejects(send(gh, 'upsertSchedule', 's2', { id: 'schedule-1', contractId: 'contract-1', dailyMinutes: 400, weeklyMinutes: 2400, validFrom: '2026-12-01' }), /bloquead/i)
  await assert.rejects(send(employee, 'punch', 'mark-after-lock', { type: 'ARRIVAL', clientAt: at, consentVersion: 'demo-v1' }), /bloquead/i)
  const reversal = await send(gh, 'reverse', 'reverse-1', { contractId: 'contract-1', reason: 'Revisión ficticia' })
  assert.equal(reversal.previousId, 'approve-1')
  assert.equal(reversal.reason, 'Revisión ficticia')
})

test('preview confirmado crea saldos idempotentes y reportes separados con hash', async () => {
  await ref('members', 'hr').set({ ...gh, status: 'active' })
  await send(gh, 'upsertPerson', 'import-person-version', { id: 'anon-import', label: 'Saldo ficticio', ownerUid: 'import-worker', validFrom: '2026-01-01' })
  const preview = await send(gh, 'import', 'preview-anon', { rows: [{ personId: 'anon-import', amountCop: 20000 }] })
  assert.equal(preview.state, 'PREVIEW')
  const confirmed = await send(gh, 'confirmImport', 'confirm-anon', { targetId: 'preview-anon' })
  assert.deepEqual(await send(gh, 'confirmImport', 'confirm-anon-again', { targetId: 'preview-anon' }), confirmed)
  assert.equal((await ref('openingBalances', 'preview-anon-0').get()).data().amountCop, 20000)
  const attendance = await send(gh, 'report', 'report-attendance', { type: 'attendance' })
  const extras = await send(gh, 'report', 'report-extras', { type: 'extras' })
  assert.match(attendance.csv, /^id,ownerUid,type,receivedAt/)
  assert.match(extras.csv, /^id,ownerUid,amountCop,paidCop,outstandingCop,dueAt,overdue,mode/)
  assert.match(extras.csv, /run-1","worker","12500","0","12500"/)
  assert.notEqual(attendance.sha256, extras.sha256)
  await assert.rejects(send(employee, 'report', 'report-employee', { type: 'evidence' }), /rol/i)
  await assert.rejects(send(gh, 'import', 'locked-preview', { rows: [{ personId: 'anon-worker', amountCop: 20000 }] }), /bloquead/i)
})

test('festivo y conflicto médico surgen de datos del servidor, no de flags del cliente', async () => {
  const sick = { ...employee, uid: 'worker-med' }
  await ref('members', sick.uid).set({ ...sick, status: 'active' })
  await send(sick, 'consent', 'consent-medical', { policyVersion: 'demo-v1' })
  await ref('medical', 'med-1').set({ companyId: 'mvp', ownerUid: sick.uid, validFrom: '2026-11-29', validTo: '2026-11-29', kind: 'Incapacidad' })
  await runCommand(db, () => '2026-11-29T13:00:00.000Z', sick, 'punch', { ...base, eventId: 'sunday-mark', type: 'ARRIVAL', clientAt: '2026-11-29T13:00:00.000Z', consentVersion: 'demo-v1', locationState: 'Dentro de sede' })
  assert.equal((await ref('anomalies', 'sunday-mark-Festivo-sin-autorizacion').get()).data().kind, 'Festivo sin autorización')
  assert.equal((await ref('anomalies', 'sunday-mark-Conflicto-incapacidad-trabajo').get()).data().kind, 'Conflicto incapacidad/trabajo')
})

test('costos asignados a proyectos por persona suman 100 % y reportan COP real', async () => {
  await ref('members', 'hr').set({ ...gh, status: 'active' })
  await send(gh, 'upsertPerson', 'project-person-version', { id: 'anon-project', label: 'Proyecto ficticio', ownerUid: 'worker-project', validFrom: '2026-01-01' })
  const contract = await send(gh, 'upsertContract', 'project-contract-version', { id: 'contract-project', personId: 'anon-project', salaryCop: 2100000, mode: 'MENSUAL', validFrom: '2026-01-01' })
  await ref('calculationRuns', 'project-run').set({ id: 'project-run', companyId: 'mvp', contractId: 'contract-project', contractVersion: contract.id, amountCop: 12500, createdAt: at, ownerUid: 'worker-project' })
  await send(gh, 'upsertProject', 'project-a', { id: 'project-a', label: 'Proyecto A', percent: 60, validFrom: '2026-01-01' })
  await send(gh, 'upsertProject', 'project-b', { id: 'project-b', label: 'Proyecto B', percent: 40, validFrom: '2026-01-01' })
  await send(gh, 'assignProject', 'assignment-a', { personId: 'anon-project', projectId: 'project-a', percent: 60, validFrom: '2026-01-01' })
  await send(gh, 'assignProject', 'assignment-b', { personId: 'anon-project', projectId: 'project-b', percent: 40, validFrom: '2026-01-01' })
  const result = await send(gh, 'report', 'project-report', { type: 'projectCosts' })
  assert.match(result.csv, /project-a","7500/)
  assert.match(result.csv, /project-b","5000/)
})

test('baja lógica CRUD crea versión enlazada y no borra la original', async () => {
  await ref('members', 'hr').set({ ...gh, status: 'active' })
  const original = await send(gh, 'upsertSite', 'site-create', { id: 'site-archive', latitude: 4.6, longitude: -74.1, radiusMeters: 100, validFrom: '2026-01-01' })
  const archived = await send(gh, 'archiveEntity', 'site-archive-event', { area: 'sites', id: 'site-archive', validFrom: '2026-12-01', reason: 'Cierre ficticio' })
  assert.equal(archived.previousId, original.id)
  assert.equal(archived.state, 'ARCHIVADO')
  assert.ok((await ref('sites', original.id).get()).exists)
  await assert.rejects(send(employee, 'archiveEntity', 'site-employee', { area: 'sites', id: 'site-archive', validFrom: '2026-12-02', reason: 'No autorizado' }), /rol/i)
})

test('corrida de jornada abierta conserva hecho y abre anomalía sin inventar salida', async () => {
  const openWorker = { ...employee, uid: 'worker-open' }
  await ref('members', openWorker.uid).set({ ...openWorker, status: 'active' })
  await ref('members', 'hr').set({ ...gh, status: 'active' })
  await send(gh, 'upsertPerson', 'open-person', { id: 'anon-open', label: 'Jornada ficticia', ownerUid: openWorker.uid, validFrom: '2026-01-01' })
  await send(gh, 'upsertContract', 'open-contract-version', { id: 'contract-open', personId: 'anon-open', salaryCop: 2100000, mode: 'MENSUAL', validFrom: '2026-01-01' })
  await send(gh, 'upsertSchedule', 'open-schedule', { id: 'schedule-open', contractId: 'contract-open', dailyMinutes: 420, weeklyMinutes: 2520, validFrom: '2026-01-01' })
  await send(openWorker, 'consent', 'open-consent', { policyVersion: 'demo-v1' })
  await runCommand(db, () => at, openWorker, 'punch', { ...base, eventId: 'open-arrival', type: 'ARRIVAL', clientAt: at, consentVersion: 'demo-v1', locationState: 'Dentro de sede' })
  const run = await runCommand(db, () => '2026-11-27T13:00:00.000Z', gh, 'calculateRun', { ...base, eventId: 'open-run', contractId: 'contract-open' })
  assert.equal(run.open, true)
  assert.equal((await ref('anomalies', 'open-run-unclosed').get()).data().kind, 'Jornada sin cerrar')
  assert.equal((await ref('obligations', 'open-run').get()).exists, false)
})
