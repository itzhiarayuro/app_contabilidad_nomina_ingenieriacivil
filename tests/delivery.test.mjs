import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { runCommand } from '../server/commands.mjs'
import { ensurePrivateCase } from '../server/private-import.mjs'

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'
const db = getFirestore(initializeApp({ projectId: 'demo-identity-corte-02' }, 'delivery-tests'))
const companyId = `delivery-${crypto.randomUUID()}`
const at = '2026-12-04T15:00:00.000Z'
const actors = Object.fromEntries(['Empleado', 'GH', 'Gerencia', 'Superadministrador', 'Abogado'].map(role => [role, { uid: role.toLowerCase(), role, companyId }]))
const send = (role, command, payload = {}) => runCommand(db, () => at, actors[role], command, { companyId, eventId: crypto.randomUUID(), ...payload })
const ref = (area, id) => db.doc(`tenants/${companyId}/${area}/${id}`)

test('inventario del superadministrador conserva colecciones privadas y bloquea otros roles', async () => {
  for (const actor of Object.values(actors)) await ref('members', actor.uid).set({ ...actor, status: 'active' })
  await ref('pilotCases', 'historical').set({ companyId, name: 'Fixture privado', days: [{ date: '2026-01-01' }] })
  const inventory = await send('Superadministrador', 'dataInventory')
  assert.equal(inventory.find(row => row.area === 'pilotCases').count, 1)
  assert.equal(inventory.find(row => row.area === 'members').count, 5)
  await assert.rejects(send('Empleado', 'dataInventory'), /autorización/)
  await assert.rejects(runCommand(db, () => at, actors.Superadministrador, 'dataInventory', { companyId: 'beta', eventId: crypto.randomUUID() }), /Empresa/)
})

test('reimportar conserva íntegro un expediente existente y solo agrega documentos faltantes', async () => {
  const data = { companyId, id: 'preserved', name: 'Fuente sintética', payroll: { salaryCop: 1234567 }, days: [{ date: '2026-01-01', reviewed: true }] }
  await ref('pilotCases', data.id).set(data)
  await ensurePrivateCase(db, companyId, { ...data, payroll: { salaryCop: null }, days: [] }, [])
  assert.deepEqual((await ref('pilotCases', data.id).get()).data(), data)
})

test('editar propone; abogado aprueba; administrador no suplanta abogado y una propuesta obsoleta no se aplica', async () => {
  const before = await send('GH', 'getRules')
  const night = before.rules.find(row => row.key === 'enginePolicy' && row.field === 'nightStartHour')
  assert.equal(night.value, 19)
  const proposal = await send('GH', 'proposeRule', { key: night.key, field: night.field, value: 20, baseVersionId: night.versionId, reason: 'Ensayo sintético', validFrom: '2026-12-05' })
  const other = await send('Gerencia', 'proposeRule', { key: night.key, field: night.field, value: 21, baseVersionId: night.versionId, reason: 'Otra propuesta', validFrom: '2026-12-06' })
  assert.equal(proposal.state, 'Propuesta pendiente')
  assert.equal((await send('GH', 'getRules')).rules.find(row => row.field === 'nightStartHour').value, 19)
  await assert.rejects(send('GH', 'reviewRule', { proposalId: proposal.id, decision: 'approve', reason: 'Sin rol' }), /autorización/)
  await assert.rejects(send('Superadministrador', 'reviewRule', { proposalId: proposal.id, decision: 'approve', reason: 'Hay abogado' }), /abogado activo/i)
  await send('Abogado', 'reviewRule', { proposalId: proposal.id, decision: 'approve', reason: 'Revisión sintética' })
  const result = await send('Abogado', 'getRules')
  assert.equal(result.rules.find(row => row.field === 'nightStartHour').value, 19, 'vigencia futura no cambia hoy')
  assert.ok(result.history.some(row => row.proposalId === proposal.id && row.value.nightStartHour === 20))
  await assert.rejects(send('Abogado', 'reviewRule', { proposalId: other.id, decision: 'approve', reason: 'Obsoleta' }), /obsoleta/i)
  await assert.rejects(send('Empleado', 'getRules'), /autorización/)
})

test('superadministrador asigna y retira roles; gerencia no concede el rol legal y se conserva la cuenta', async () => {
  await send('Superadministrador', 'saveProfile', { id: 'legal-reviewer', label: 'Revisión jurídica', baseRole: 'Abogado', commands: ['getRules', 'reviewRule'], areas: ['versions'] })
  await assert.rejects(send('Gerencia', 'assignProfile', { targetUid: actors.Empleado.uid, profileId: 'legal-reviewer' }), /Solo Superadministrador/)
  await send('Superadministrador', 'assignProfile', { targetUid: actors.Empleado.uid, profileId: 'legal-reviewer' })
  assert.equal((await ref('members', actors.Empleado.uid).get()).data().role, 'Abogado')
  await send('Superadministrador', 'removeProfile', { targetUid: actors.Empleado.uid, reason: 'Final del ensayo' })
  const member = (await ref('members', actors.Empleado.uid).get()).data()
  assert.equal(member.status, 'active')
  assert.deepEqual(member.allowedCommands, [])
  await assert.rejects(send('Empleado', 'consent', { policyVersion: 'demo-v1' }), /alcance/)
  await assert.rejects(send('Superadministrador', 'removeProfile', { targetUid: actors.Superadministrador.uid, reason: 'Propio' }), /propio/)
})

test('sin abogado activo administrador puede rechazar y aprobar con historial', async () => {
  await ref('members', actors.Abogado.uid).update({ status: 'inactive' })
  const catalog = await send('Superadministrador', 'getRules')
  assert.equal(catalog.canApprove, true)
  const base = catalog.history.filter(row => row.key === 'enginePolicy').sort((a, b) => b.validFrom.localeCompare(a.validFrom))[0]
  const proposed = await send('Superadministrador', 'proposeRule', { key: 'enginePolicy', field: 'nightEndHour', value: 7, baseVersionId: base.id, validFrom: '2026-12-07', reason: 'Ensayo sin abogado' })
  await send('Superadministrador', 'reviewRule', { proposalId: proposed.id, decision: 'reject', reason: 'Requiere más evidencia' })
  assert.equal((await send('Superadministrador', 'getRules')).proposals.find(row => row.id === proposed.id).state, 'Rechazada')
  const accepted = await send('Superadministrador', 'proposeRule', { key: 'enginePolicy', field: 'nightEndHour', value: 7, baseVersionId: base.id, validFrom: '2026-12-07', reason: 'Segundo ensayo' })
  const decision = await send('Superadministrador', 'reviewRule', { proposalId: accepted.id, decision: 'approve', reason: 'Suplencia documentada' })
  assert.equal(decision.proposedBy, actors.Superadministrador.uid)
  assert.equal(decision.previousValue.nightEndHour, 6)
  await assert.rejects(send('Superadministrador', 'reviewRule', { proposalId: accepted.id, decision: 'approve', reason: 'Repetida' }), /ya revisada/)
})
