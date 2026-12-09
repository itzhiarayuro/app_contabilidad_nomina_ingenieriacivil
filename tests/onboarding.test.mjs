import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { selfServiceOnboard } from '../server/onboarding.mjs'
import { handleApiRequest } from '../server/api-handler.mjs'

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099'

const app = initializeApp({ projectId: 'demo-identity-corte-02' }, `onboarding-test-${crypto.randomUUID()}`)
const db = getFirestore(app)
const clock = () => '2026-12-08T14:15:00.000Z'

after(async () => {
  await app.delete()
})

test('onboarding autoservicio crea espacio nuevo con creador como Gerencia y nunca platformAdmin', async () => {
  const companyId = `cliente-${crypto.randomUUID().slice(0, 8)}`
  const uid = `owner-${crypto.randomUUID()}`
  const result = await selfServiceOnboard({
    db,
    clock,
    uid,
    email: 'gerente@cliente.com',
    payload: {
      eventId: crypto.randomUUID(),
      companyId,
      companyName: 'Ingeniería Cliente Nuevo SAS',
      adminName: 'Laura Gerente',
    },
  })

  assert.equal(result.companyId, companyId)
  assert.equal(result.role, 'Gerencia')
  assert.equal(result.shareParam, `?empresa=${companyId}`)
  assert.equal((await db.doc(`tenants/${companyId}`).get()).data().onboardingMode, 'self-service')
  assert.equal((await db.doc(`tenants/${companyId}/members/${uid}`).get()).data().role, 'Gerencia')
  assert.equal((await db.doc(`tenants/${companyId}/settings/brand`).get()).data().value.name, 'Ingeniería Cliente Nuevo SAS')
  assert.equal((await db.doc(`tenants/${companyId}/employers/principal`).get()).data().label, 'Ingeniería Cliente Nuevo SAS')
  assert.equal((await db.doc(`platformAdmins/${uid}`).get()).exists, false)
})

test('onboarding rechaza slugs reservados, inválidos o empresas ya existentes', async () => {
  await db.doc('tenants/alpha/people/seed-1').set({ id: 'seed-1', companyId: 'alpha' })
  await assert.rejects(
    selfServiceOnboard({ db, clock, uid: 'u1', email: 'a@b.com', payload: { companyId: 'admin', companyName: 'Admin' } }),
    /reservado|inválido/i,
  )
  await assert.rejects(
    selfServiceOnboard({ db, clock, uid: 'u1', email: 'a@b.com', payload: { companyId: 'alpha', companyName: 'Alpha' } }),
    /existe/i,
  )
})

test('HTTP POST /api/onboard exige token válido y crea el tenant', async () => {
  const password = crypto.randomUUID()
  const email = `nuevo-${crypto.randomUUID()}@example.invalid`
  const signup = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-local-only', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  })
  const { idToken, localId } = await signup.json()
  const companyId = `http-emp-${crypto.randomUUID().slice(0, 8)}`

  await assert.rejects(
    handleApiRequest({ db, auth: getAuth(app), clock, method: 'POST', path: '/api/onboard', headers: {}, body: { companyId, companyName: 'Sin Auth' } }),
    /Auth requerida/i,
  )

  const res = await handleApiRequest({
    db,
    auth: getAuth(app),
    clock,
    method: 'POST',
    path: '/api/onboard',
    headers: { authorization: `Bearer ${idToken}` },
    body: { eventId: crypto.randomUUID(), companyId, companyName: 'Empresa HTTP SAS' },
  })
  assert.equal(res.companyId, companyId)
  assert.equal(res.role, 'Gerencia')
  assert.equal((await db.doc(`tenants/${companyId}/members/${localId}`).get()).data().role, 'Gerencia')
})
