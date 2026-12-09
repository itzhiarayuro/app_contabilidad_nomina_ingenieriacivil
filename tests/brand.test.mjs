import { before, after, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { doc, getDoc, getDocs, collection } from 'firebase/firestore'
import { resolvePublicBrand } from '../server/brand.mjs'
import { handleApiRequest } from '../server/api-handler.mjs'
import { runCommand } from '../server/commands.mjs'

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'

const app = initializeApp({ projectId: 'demo-identity-corte-02' }, `brand-test-${crypto.randomUUID()}`)
const db = getFirestore(app)
let rulesEnv

before(async () => {
  rulesEnv = await initializeTestEnvironment({
    projectId: 'demo-identity-corte-02',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8080 },
  })
})

after(async () => {
  await rulesEnv?.cleanup()
  await app.delete()
})

test('resuelve marca pública por ?empresa= y por dominio sin requerir autenticación', async () => {
  const companyId = `brand-${crypto.randomUUID().slice(0, 8)}`
  await db.doc(`tenants/${companyId}/members/ger-1`).set({ uid: 'ger-1', companyId, role: 'Gerencia', status: 'active' })
  await runCommand(db, () => '2026-12-08T14:30:00.000Z', { uid: 'ger-1', role: 'Gerencia', companyId }, 'brand', {
    companyId,
    eventId: crypto.randomUUID(),
    key: 'brand',
    value: {
      name: 'Constructora Horizonte',
      mark: 'CH',
      primary: '#112233',
      accent: '#dd8822',
      logoUrl: 'https://cdn.example.com/logo.png',
      tagline: 'Obras Civiles',
      welcomeTitle: 'Portal Horizonte',
      welcomeSubtitle: 'Control de asistencia en obra',
      customDomain: 'obras.horizonte.test',
    },
  })

  await assert.rejects(
    runCommand(db, () => '2026-12-08T14:30:00.000Z', { uid: 'ger-1', role: 'Gerencia', companyId }, 'brand', {
      companyId,
      eventId: crypto.randomUUID(),
      key: 'brand',
      value: { name: 'X', logoUrl: 'javascript:alert(1)' },
    }),
    /logo/i,
  )

  const bySlug = await resolvePublicBrand({ db, empresa: companyId })
  assert.equal(bySlug.companyId, companyId)
  assert.equal(bySlug.brand.name, 'Constructora Horizonte')
  assert.equal(bySlug.brand.welcomeTitle, 'Portal Horizonte')

  const byDomain = await resolvePublicBrand({ db, domain: 'obras.horizonte.test' })
  assert.equal(byDomain.companyId, companyId)
  assert.equal(byDomain.brand.primary, '#112233')

  const httpRes = await handleApiRequest({
    db,
    method: 'GET',
    path: `/api/brand?empresa=${companyId}`,
    headers: {},
    body: null,
  })
  assert.equal(httpRes.companyId, companyId)
  assert.equal(httpRes.brand.logoUrl, 'https://cdn.example.com/logo.png')
})

test('reglas Firestore permiten get público solo en settings/brand y niegan list o settings privados', async () => {
  const companyId = `rules-brand-${crypto.randomUUID().slice(0, 8)}`
  await db.doc(`tenants/${companyId}/settings/brand`).set({ companyId, value: { name: 'Pública' } })
  await db.doc(`tenants/${companyId}/settings/normativeMonitor`).set({ companyId, state: 'Privado' })

  const anon = rulesEnv.unauthenticatedContext().firestore()
  await assertSucceeds(getDoc(doc(anon, `tenants/${companyId}/settings/brand`)))
  await assertFails(getDoc(doc(anon, `tenants/${companyId}/settings/normativeMonitor`)))
  await assertFails(getDocs(collection(anon, `tenants/${companyId}/settings`)))
})
