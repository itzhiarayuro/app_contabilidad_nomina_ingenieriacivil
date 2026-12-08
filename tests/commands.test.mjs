import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { runCommand } from '../server/commands.mjs'
import { startLocalServer } from '../server/commands.mjs'

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'
const app = initializeApp({ projectId: 'demo-identity-corte-02' }, 'commands-test')
const db = getFirestore(app)
const path = (area, id) => db.doc(`tenants/alpha/${area}/${id}`)
const at = '2026-11-26T13:00:00.000Z'
const actor = { uid: 'employee-a', role: 'Empleado', companyId: 'alpha' }
const gh = { uid: 'gh-a', role: 'GH', companyId: 'alpha' }

test('un reintento no recupera el resultado de otro actor o comando', async () => {
  const companyId = `retry-${crypto.randomUUID()}`
  const staff = { uid: 'staff', role: 'GH', companyId }
  const worker = { uid: 'worker', role: 'Empleado', companyId }
  for (const actor of [staff, worker]) await db.doc(`tenants/${companyId}/members/${actor.uid}`).set({ ...actor, status: 'active' })
  const payload = { companyId, eventId: 'shared-event', key: 'fixture', value: { label: 'Datos sintéticos' }, reason: 'Fixture de reintento', validFrom: '2026-11-26' }
  await runCommand(db, () => at, staff, 'config', payload)
  await assert.rejects(runCommand(db, () => at, worker, 'consent', { ...payload, policyVersion: 'demo-v1' }), /otro actor|otro comando/i)
})

test('empleado declara incapacidad propia como pendiente sin decidir efectos económicos', async () => {
  const worker = { uid: 'absence-worker', role: 'Empleado', companyId: 'alpha' }
  await path('members', worker.uid).set({ ...worker, status: 'active' })
  const result = await runCommand(db, () => at, worker, 'absence', { companyId: 'alpha', eventId: 'absence-test', kind: 'Incapacidad', validFrom: '2026-11-26', validTo: '2026-11-27', reason: 'Soporte pendiente de revisión' })
  assert.equal(result.ownerUid, worker.uid)
  assert.equal(result.state, 'Pendiente de revisión')
  const reviewer = { uid: 'absence-gh', role: 'GH', companyId: 'alpha' }
  await path('members', reviewer.uid).set({ ...reviewer, status: 'active' })
  const decision = await runCommand(db, () => at, reviewer, 'reviewAbsence', { companyId: 'alpha', eventId: 'absence-reviewed', targetId: result.id, reason: 'Soporte de prueba revisado', outcome: 'Confirmada' })
  assert.equal(decision.outcome, 'Confirmada')
  await assert.rejects(runCommand(db, () => at, worker, 'absence', { companyId: 'alpha', eventId: 'absence-other', ownerUid: 'another', kind: 'Incapacidad', validFrom: '2026-11-26', validTo: '2026-11-27', reason: 'Ajena' }), /propia/i)
})

test('perfiles: gerencia define alcance, empleado no escala y perfil limitado no ejecuta otros comandos', async () => {
  const manager = { uid: 'profile-manager', role: 'Gerencia', companyId: 'alpha' }
  const worker = { uid: 'profile-worker', role: 'Empleado', companyId: 'alpha' }
  for (const who of [manager, worker]) await path('members', who.uid).set({ ...who, status: 'active' })
  const payload = { companyId: 'alpha', eventId: 'profile-create', id: 'consulta', label: 'Consulta de asistencia', baseRole: 'GH', commands: ['report'], areas: ['events', 'anomalies'] }
  await assert.rejects(runCommand(db, () => at, worker, 'saveProfile', payload), /autorización/i)
  await runCommand(db, () => at, manager, 'saveProfile', payload)
  await runCommand(db, () => at, manager, 'assignProfile', { companyId: 'alpha', eventId: 'profile-assign', targetUid: worker.uid, profileId: 'consulta' })
  const limited = { ...worker, role: 'GH' }
  await assert.rejects(runCommand(db, () => at, limited, 'payment', { companyId: 'alpha', eventId: 'forbidden-pay', amountCop: 100 }), /alcance/i)
  await assert.rejects(runCommand(db, () => at, manager, 'assignProfile', { companyId: 'alpha', eventId: 'self-assign', targetUid: manager.uid, profileId: 'consulta' }), /propio/i)
})

test('comandos locales: idempotencia, secuencia, tenant, aprobación propia y auditoría', async () => {
  await path('members', 'employee-a').set({ uid: 'employee-a', role: 'Empleado', companyId: 'alpha', status: 'active' })
  await path('members', 'gh-a').set({ uid: 'gh-a', role: 'GH', companyId: 'alpha', status: 'active' })
  const clock = () => at
  const payload = { companyId: 'alpha', eventId: 'event-command-1', type: 'ARRIVAL', clientAt: at, consentVersion: 'demo-v1' }
  await assert.rejects(runCommand(db, clock, actor, 'punch', payload), /consent/i)
  await runCommand(db, clock, actor, 'consent', { companyId: 'alpha', policyVersion: 'demo-v1', eventId: 'consent-1' })
  const first = await runCommand(db, clock, actor, 'punch', payload)
  const repeat = await runCommand(db, clock, actor, 'punch', payload)
  assert.equal(first.id, repeat.id)
  assert.equal((await path('events', payload.eventId).get()).data().receivedAt, at)
  const exceptional = await runCommand(db, clock, actor, 'punch', { ...payload, eventId: 'event-command-2', type: 'LUNCH_IN' })
  assert.equal(exceptional.exceptional, true)
  assert.equal((await path('anomalies', 'event-command-2-sequence').get()).data().kind, 'Secuencia inválida')
  await assert.rejects(runCommand(db, clock, actor, 'punch', { ...payload, companyId: 'beta', eventId: 'cross' }), /empresa/i)
  const anomaly = await runCommand(db, clock, actor, 'correction', { companyId: 'alpha', eventId: 'correction-1', targetId: payload.eventId, reason: 'Aclaración ficticia' })
  await assert.rejects(runCommand(db, clock, actor, 'resolve', { companyId: 'alpha', eventId: 'resolve-1', targetId: anomaly.id, reason: 'Yo mismo' }), /rol|propia/i)
  const result = await runCommand(db, clock, gh, 'resolve', { companyId: 'alpha', eventId: 'resolve-2', targetId: anomaly.id, reason: 'Revisado', outcome: 'Resuelta' })
  assert.equal(result.outcome, 'Resuelta')
  assert.equal((await path('audit', 'resolve-2').get()).data().actorUid, 'gh-a')
  await path('obligations', 'ob-1').set({ companyId: 'alpha', amountCop: 100 })
  await runCommand(db, clock, gh, 'payment', { companyId: 'alpha', eventId: 'pay-1', obligationId: 'ob-1', amountCop: 60 })
  await assert.rejects(runCommand(db, clock, gh, 'payment', { companyId: 'alpha', eventId: 'pay-2', obligationId: 'ob-1', amountCop: 50 }), /supera|saldo/i)
})

test('HTTP exige token Auth Emulator real y niega tenant beta incluso con token alpha', async () => {
  process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099'
  const password = crypto.randomUUID()
  const exchange = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-local-only', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: `fixture-${crypto.randomUUID()}@example.invalid`, password, returnSecureToken: true }),
  })
  assert.equal(exchange.status, 200)
  const { idToken, localId } = await exchange.json()
  await path('members', localId).set({ uid: localId, role: 'Empleado', companyId: 'alpha', status: 'active' })
  const server = startLocalServer(0)
  await new Promise(resolve => server.once('listening', resolve))
  const url = `http://127.0.0.1:${server.address().port}/command`
  try {
    const payload = { command: 'consent', payload: { companyId: 'beta', eventId: 'cross-http', policyVersion: 'demo-v1' } }
    const anonymous = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) })
    assert.equal(anonymous.status, 400)
    const crossed = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${idToken}` }, body: JSON.stringify(payload) })
    assert.equal(crossed.status, 400)
    const own = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${idToken}` }, body: JSON.stringify({ ...payload, payload: { ...payload.payload, companyId: 'alpha' } }) })
    assert.equal(own.status, 200)
  } finally { server.close() }
})
