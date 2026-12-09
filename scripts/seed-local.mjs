import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { mkdirSync, writeFileSync } from 'node:fs'
import { ensureCompanyFixture } from './company-fixture.mjs'

if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080' || process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099') throw new Error('Solo emuladores loopback')
const app = initializeApp({ projectId: 'demo-identity-corte-02' })
const db = getFirestore(app)
const auth = getAuth(app)
const accesses = []
for (const company of ['alpha', 'beta']) {
  const tenantRef = db.doc(`tenants/${company}`)
  if (!(await tenantRef.get()).exists) {
    await tenantRef.set({ id: company, name: company === 'alpha' ? 'Empresa Piloto Alpha' : 'Empresa Beta', slug: company, status: 'active', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() })
  }
  if (company === 'alpha') await ensureCompanyFixture(db, company)
  for (const role of ['Empleado', 'Supervisor', 'GH', 'Gerencia', 'Superadministrador', 'Abogado']) {
    const label = `${role.toLowerCase()}-${company}`
    const email = `${label}@example.invalid`
    const password = crypto.randomUUID()
    let user
    try {
      const existing = await auth.getUserByEmail(email)
      user = await auth.updateUser(existing.uid, { password, emailVerified: true })
    } catch (error) {
      if (error?.code !== 'auth/user-not-found') throw error
      user = await auth.createUser({ email, password, emailVerified: true })
    }
    const ref = db.doc(`tenants/${company}/members/${user.uid}`)
    if (!(await ref.get()).exists) await ref.set({ uid: user.uid, companyId: company, role, label: email, status: 'active' })
    if (!(await ref.get()).data()?.label) await ref.set({ label: email }, { merge: true })
    if (company === 'alpha' && role === 'Superadministrador') {
      await db.doc(`platformAdmins/${user.uid}`).set({ uid: user.uid, email, active: true, updatedAt: new Date().toISOString() }, { merge: true })
    }
    // Legacy supervisor fixtures remain for regression tests, outside the initial MVP spaces.
    if (role !== 'Supervisor') console.log(`${company} ${role}: ${email} / clave efímera: ${password}`)
    if (role !== 'Supervisor') accesses.push({ companyId: company, role, email, password })
  }
}
mkdirSync('private-data', { recursive: true, mode: 0o700 })
writeFileSync('private-data/local-demo-access.json', JSON.stringify(accesses, null, 2), { mode: 0o600 })
console.log('Solo las claves de esta última ejecución están vigentes. Los expedientes privados se cargan separadamente en la BD local.')
