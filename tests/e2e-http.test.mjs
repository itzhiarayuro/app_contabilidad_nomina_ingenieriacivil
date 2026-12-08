import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { startLocalServer } from '../server/commands.mjs'

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099'
const db = getFirestore(initializeApp({ projectId: 'demo-identity-corte-02' }, 'e2e-http'))
const companyId = 'e2e'
const ref = (area, id) => db.doc(`tenants/${companyId}/${area}/${id}`)
const signup = async role => {
  const response = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-local-only', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: `anon-${crypto.randomUUID()}@example.invalid`, password: crypto.randomUUID(), returnSecureToken: true }),
  })
  assert.equal(response.status, 200)
  const { idToken, localId } = await response.json()
  await ref('members', localId).set({ uid: localId, role, companyId, status: 'active' })
  return { token: idToken, uid: localId }
}

test('integration/e2e HTTP: Auth → consentimiento → cuatro marcas → cálculo → excepción → resolución → borrador → aprobación → Firestore', async () => {
  const employee = await signup('Empleado')
  const gh = await signup('GH')
  const reviewer = await signup('GH')
  const lawyer = await signup('Abogado')
  let time = '2026-11-26T13:00:00.000Z'
  const server = startLocalServer(0, () => time)
  await new Promise(resolve => server.once('listening', resolve))
  const url = `http://127.0.0.1:${server.address().port}/command`
  let sequence = 0
  const command = async (who, name, data = {}) => {
    const response = await fetch(url, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${who.token}` },
      body: JSON.stringify({ command: name, payload: { companyId, eventId: `http-${++sequence}`, ...data } }),
    })
    const result = await response.json()
    assert.equal(response.status, 200, `${name}: ${JSON.stringify(result)}`)
    return result
  }
  try {
    await command(gh, 'upsertPerson', { id: 'anon-http', label: 'Fixture anónimo', ownerUid: employee.uid, validFrom: '2026-01-01' })
    await command(gh, 'upsertContract', { id: 'contract-http', personId: 'anon-http', salaryCop: 2100000, transportCop: 0, validFrom: '2026-01-01', validTo: '2026-11-26', mode: 'FIN_CONTRATO' })
    await command(gh, 'upsertSchedule', { id: 'schedule-http', contractId: 'contract-http', dailyMinutes: 420, weeklyMinutes: 2520, validFrom: '2026-01-01' })
    const proposed = await command(gh, 'config', { key: 'laborRule', validFrom: '2026-11-26', value: { divisor: 210, extraDayPercent: 25, extraNightPercent: 75 }, reason: 'Fuente sintética' })
    await command(lawyer, 'reviewRule', { proposalId: proposed.id, decision: 'approve', reason: 'Aprobación sintética' })
    await command(employee, 'consent', { policyVersion: 'demo-v1' })
    for (const [index, type] of ['ARRIVAL', 'LUNCH_OUT', 'LUNCH_IN', 'DEPARTURE'].entries()) {
      time = ['2026-11-26T13:00:00.000Z', '2026-11-26T17:00:00.000Z', '2026-11-26T18:00:00.000Z', '2026-11-26T22:00:00.000Z'][index]
      await command(employee, 'punch', { type, clientAt: time, consentVersion: 'demo-v1', locationState: index === 0 ? 'Ubicación no verificable' : 'Dentro de sede' })
    }
    const run = await command(gh, 'calculateRun', { contractId: 'contract-http' })
    assert.equal(run.amountCop, 12500)
    const caseId = `${(await ref('events', 'http-7').get()).id}-Ubicacion-no-verificable`
    assert.equal((await ref('anomalies', caseId).get()).data().state, 'Abierta')
    await command(gh, 'resolve', { targetId: caseId, reason: 'Revisado en entorno ficticio', outcome: 'Resuelta' })
    const draft = await command(gh, 'draft', { contractId: 'contract-http' })
    assert.ok(draft.concepts.primaCop > 0)
    await command(reviewer, 'approve', { contractId: 'contract-http', targetId: draft.id })
    assert.equal((await ref('settlementLocks', 'contract-http').get()).data().settlementId, `http-${sequence}`)
    assert.equal((await ref('obligations', run.id).get()).data().dueAt, '2026-12-31')
    assert.equal((await ref('anomalies', caseId).get()).data().state, 'Resuelta')
  } finally { await new Promise(resolve => server.close(resolve)) }
})
