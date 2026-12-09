import { readFileSync } from 'node:fs'
import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { ensureCompanyFixture } from './company-fixture.mjs'

if (process.env.FIRESTORE_EMULATOR_HOST) {
  throw new Error('No ejecutes seed-prod.mjs contra FIRESTORE_EMULATOR_HOST')
}

const projectId = process.env.FIREBASE_PROJECT_ID || 'appgheasy'
const snapshotPath = process.argv[2] || 'private-data/prod-seed-snapshot.json'
const snapshot = JSON.parse(readFileSync(snapshotPath, 'utf8'))

const app = initializeApp({ projectId })
const db = getFirestore(app)

let written = 0
for (let offset = 0; offset < snapshot.records.length; offset += 400) {
  const batch = db.batch()
  for (const item of snapshot.records.slice(offset, offset + 400)) {
    batch.set(db.doc(item.path), item.data, { merge: true })
    written += 1
  }
  await batch.commit()
}

await ensureCompanyFixture(db, 'alpha')
if (!(await db.doc('tenants/alpha').get()).exists) {
  await db.doc('tenants/alpha').set({ id: 'alpha', name: 'Empresa Piloto Alpha', slug: 'alpha', status: 'active', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() })
}

const superAdminEmail = (process.env.SUPERADMIN_EMAIL || 'mekanalisis@gmail.com').trim().toLowerCase()
await db.doc(`tenants/alpha/emailBindings/${superAdminEmail}`).set({
  email: superAdminEmail,
  companyId: 'alpha',
  role: 'Superadministrador',
  label: superAdminEmail,
  isPlatformAdmin: true,
  status: 'active',
}, { merge: true })

for (const item of snapshot.records) {
  if (item.path.startsWith('tenants/alpha/people/') && item.data?.email) {
    const email = String(item.data.email).trim().toLowerCase()
    if (email && email !== superAdminEmail) {
      await db.doc(`tenants/alpha/emailBindings/${email}`).set({
        email,
        companyId: 'alpha',
        role: 'Empleado',
        label: item.data.label || email,
        personId: item.data.id || item.path.split('/').pop(),
        ...(item.data.ownerUid ? { legacyOwnerUid: item.data.ownerUid } : {}),
        status: 'active',
      }, { merge: true })
    }
  }
}

console.log(`[prod-seed] Cargados ${written} documentos en ${projectId} y registrado ${superAdminEmail} como Superadministrador.`)
