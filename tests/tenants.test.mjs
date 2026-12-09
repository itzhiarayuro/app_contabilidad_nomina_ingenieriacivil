import { before, after, test } from 'node:test'
import assert from 'node:assert/strict'
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { runPlatformCommand } from '../server/tenants.mjs'
import { handleApiRequest } from '../server/api-handler.mjs'

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099'

const app = initializeApp({ projectId: 'demo-identity-corte-02' }, `tenants-test-${crypto.randomUUID()}`)
const db = getFirestore(app)
const clock = () => '2026-12-08T14:00:00.000Z'

const adminUid = `platform-admin-${crypto.randomUUID()}`
const tenantOnlyAdminUid = `tenant-admin-${crypto.randomUUID()}`

before(async () => {
  await db.doc(`platformAdmins/${adminUid}`).set({ uid: adminUid, email: 'platform@example.invalid', active: true, createdAt: clock() })
  await db.doc(`tenants/beta/members/${tenantOnlyAdminUid}`).set({ uid: tenantOnlyAdminUid, companyId: 'beta', role: 'Superadministrador', status: 'active' })
})

after(async () => {
  await app.delete()
})

test('rechaza cualquier operación de plataforma si el actor no está activo en platformAdmins', async () => {
  await assert.rejects(
    runPlatformCommand({ db, clock, uid: tenantOnlyAdminUid, email: 'beta@example.invalid', command: 'listTenants', payload: { eventId: crypto.randomUUID() } }),
    /platformAdmins|Superadministrador de plataforma|autorización/i,
  )
  await assert.rejects(
    runPlatformCommand({ db, clock, uid: 'random-user', email: 'x@example.invalid', command: 'createTenant', payload: { eventId: crypto.randomUUID(), companyId: 'nueva-emp', name: 'Nueva' } }),
    /platformAdmins|Superadministrador de plataforma|autorización/i,
  )
})

test('CRUD de tenants: descubre espacios sin doc padre, crea, renombra/edita y elimina recursivamente', async () => {
  const legacyId = `legacy-${crypto.randomUUID().slice(0, 8)}`
  await db.doc(`tenants/${legacyId}/people/p-1`).set({ id: 'p-1', companyId: legacyId, label: 'Persona heredada' })

  const listBefore = await runPlatformCommand({ db, clock, uid: adminUid, email: 'platform@example.invalid', command: 'listTenants', payload: { eventId: crypto.randomUUID() } })
  const legacyEntry = listBefore.tenants.find(t => t.id === legacyId)
  assert.ok(legacyEntry)
  assert.equal(legacyEntry.hasMetadata, false)

  const newId = `acme-${crypto.randomUUID().slice(0, 8)}`
  const created = await runPlatformCommand({
    db,
    clock,
    uid: adminUid,
    email: 'platform@example.invalid',
    command: 'createTenant',
    payload: { eventId: crypto.randomUUID(), companyId: newId, name: 'Constructora Acme SAS', slug: newId },
  })
  assert.equal(created.id, newId)
  assert.equal(created.name, 'Constructora Acme SAS')
  assert.equal((await db.doc(`tenants/${newId}/settings/brand`).get()).data().value.name, 'Constructora Acme SAS')
  assert.equal((await db.doc(`tenants/${newId}/members/${adminUid}`).get()).data().role, 'Superadministrador')

  await assert.rejects(
    runPlatformCommand({ db, clock, uid: adminUid, email: 'platform@example.invalid', command: 'createTenant', payload: { eventId: crypto.randomUUID(), companyId: newId, name: 'Duplicada' } }),
    /existe/i,
  )

  const updated = await runPlatformCommand({
    db,
    clock,
    uid: adminUid,
    email: 'platform@example.invalid',
    command: 'updateTenant',
    payload: { eventId: crypto.randomUUID(), companyId: newId, name: 'Acme Renombrada', status: 'archived', syncBrandName: true },
  })
  assert.equal(updated.name, 'Acme Renombrada')
  assert.equal(updated.status, 'archived')
  assert.equal((await db.doc(`tenants/${newId}/settings/brand`).get()).data().value.name, 'Acme Renombrada')

  await db.doc(`tenants/${newId}/importBatches/b-1/rows/r-1`).set({ id: 'r-1', companyId: newId })

  await assert.rejects(
    runPlatformCommand({
      db,
      clock,
      uid: adminUid,
      email: 'platform@example.invalid',
      command: 'deleteTenant',
      payload: { eventId: crypto.randomUUID(), companyId: newId, activeCompanyId: newId, confirmCompanyId: newId, reason: 'Autobloqueo' },
    }),
    /sesión activa|actual/i,
  )

  await assert.rejects(
    runPlatformCommand({
      db,
      clock,
      uid: adminUid,
      email: 'platform@example.invalid',
      command: 'deleteTenant',
      payload: { eventId: crypto.randomUUID(), companyId: newId, activeCompanyId: 'alpha', confirmCompanyId: 'otro', reason: 'Mal escrito' },
    }),
    /confirmación/i,
  )

  const deleted = await runPlatformCommand({
    db,
    clock,
    uid: adminUid,
    email: 'platform@example.invalid',
    command: 'deleteTenant',
    payload: { eventId: crypto.randomUUID(), companyId: newId, activeCompanyId: 'alpha', confirmCompanyId: newId, reason: 'Limpieza de prueba' },
  })
  assert.equal(deleted.deleted, true)
  assert.equal((await db.doc(`tenants/${newId}`).get()).exists, false)
  assert.equal((await db.doc(`tenants/${newId}/importBatches/b-1/rows/r-1`).get()).exists, false)
})

test('migración segura de alpha: preview, copy idempotente, manejo de colisiones y move con continuidad', async () => {
  const srcId = `alpha-src-${crypto.randomUUID().slice(0, 8)}`
  const copyTargetId = `copy-dst-${crypto.randomUUID().slice(0, 8)}`
  const moveTargetId = `move-dst-${crypto.randomUUID().slice(0, 8)}`

  await db.doc(`tenants/${srcId}/people/p-1`).set({ id: 'p-1', companyId: srcId, label: 'Persona Piloto', ownerUid: 'emp-1' })
  await db.doc(`tenants/${srcId}/members/${adminUid}`).set({ uid: adminUid, companyId: srcId, role: 'Superadministrador', status: 'active' })
  await db.doc(`tenants/${srcId}/emailBindings/emp@example.invalid`).set({ email: 'emp@example.invalid', companyId: srcId, role: 'Empleado', status: 'active' })
  await db.doc(`tenants/${srcId}/importBatches/batch-1`).set({ id: 'batch-1', companyId: srcId })
  await db.doc(`tenants/${srcId}/importBatches/batch-1/rows/row-1`).set({ id: 'row-1', companyId: srcId, value: 10 })
  await db.doc(`tenants/${srcId}/importFiles/sha-1/chunks/000`).set({ index: 0, base64: 'AAAA' })

  const preview = await runPlatformCommand({
    db,
    clock,
    uid: adminUid,
    email: 'platform@example.invalid',
    command: 'previewTenantMigration',
    payload: { eventId: crypto.randomUUID(), sourceCompanyId: srcId, targetCompanyId: copyTargetId },
  })
  assert.equal(preview.targetExists, false)
  assert.equal(preview.totalDocs, 6)
  assert.equal(preview.canProceedWithoutOverwrite, true)

  const copyEventId = crypto.randomUUID()
  const copied = await runPlatformCommand({
    db,
    clock,
    uid: adminUid,
    email: 'platform@example.invalid',
    command: 'migrateTenant',
    payload: {
      eventId: copyEventId,
      sourceCompanyId: srcId,
      targetCompanyId: copyTargetId,
      targetName: 'Empresa Copiada',
      mode: 'copy',
      reason: 'Respaldo de alpha',
    },
  })
  assert.equal(copied.migratedCount, 6)
  assert.equal((await db.doc(`tenants/${copyTargetId}/people/p-1`).get()).data().companyId, copyTargetId)
  assert.equal((await db.doc(`tenants/${copyTargetId}/emailBindings/emp@example.invalid`).get()).data().companyId, copyTargetId)
  assert.equal((await db.doc(`tenants/${copyTargetId}/importBatches/batch-1/rows/row-1`).get()).data().companyId, copyTargetId)
  assert.equal((await db.doc(`tenants/${srcId}/people/p-1`).get()).exists, true)

  const idempotentRepeat = await runPlatformCommand({
    db,
    clock,
    uid: adminUid,
    email: 'platform@example.invalid',
    command: 'migrateTenant',
    payload: {
      eventId: copyEventId,
      sourceCompanyId: srcId,
      targetCompanyId: copyTargetId,
      targetName: 'Empresa Copiada',
      mode: 'copy',
      reason: 'Respaldo de alpha',
    },
  })
  assert.equal(idempotentRepeat.migratedCount, 6)

  await assert.rejects(
    runPlatformCommand({
      db,
      clock,
      uid: adminUid,
      email: 'platform@example.invalid',
      command: 'migrateTenant',
      payload: {
        eventId: crypto.randomUUID(),
        sourceCompanyId: srcId,
        targetCompanyId: copyTargetId,
        mode: 'copy',
        conflictStrategy: 'fail',
        reason: 'Colisión sin autorizar',
      },
    }),
    /colisión|existen|sobrescribir/i,
  )

  const moved = await runPlatformCommand({
    db,
    clock,
    uid: adminUid,
    email: 'platform@example.invalid',
    command: 'migrateTenant',
    payload: {
      eventId: crypto.randomUUID(),
      sourceCompanyId: srcId,
      targetCompanyId: moveTargetId,
      targetName: 'Empresa Destino Definitiva',
      mode: 'move',
      reason: 'Traslado definitivo de alpha',
    },
  })
  assert.equal(moved.mode, 'move')
  assert.equal(moved.nextCompanyId, moveTargetId)
  assert.equal((await db.doc(`tenants/${srcId}/people/p-1`).get()).exists, false)
  assert.equal((await db.doc(`tenants/${moveTargetId}/people/p-1`).get()).data().companyId, moveTargetId)
  assert.equal((await db.doc(`tenants/${moveTargetId}/members/${adminUid}`).get()).data().role, 'Superadministrador')
})

test('HTTP /api/platform exige token válido y autoriza platformAdmins', async () => {
  const password = crypto.randomUUID()
  const email = `plat-${crypto.randomUUID()}@example.invalid`
  const signup = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-local-only', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  })
  const { idToken, localId } = await signup.json()
  await db.doc(`platformAdmins/${localId}`).set({ uid: localId, email, active: true, createdAt: clock() })

  const result = await handleApiRequest({
    db,
    auth: getAuth(app),
    clock,
    method: 'POST',
    path: '/api/platform',
    headers: { authorization: `Bearer ${idToken}` },
    body: { command: 'listTenants', payload: { eventId: crypto.randomUUID() } },
  })
  assert.ok(Array.isArray(result.tenants))
})
