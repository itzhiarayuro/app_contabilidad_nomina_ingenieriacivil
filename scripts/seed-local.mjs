import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'

if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080' || process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099') throw new Error('Solo emuladores loopback')
const app = initializeApp({ projectId: 'demo-identity-corte-02' })
const db = getFirestore(app)
for (const company of ['alpha', 'beta']) {
  for (const role of ['Empleado', 'Supervisor', 'GH', 'Gerencia']) {
    const label = `${role.toLowerCase()}-${company}`
    const email = `${label}@example.invalid`
    const password = crypto.randomUUID()
    const user = await getAuth(app).createUser({ email, password, emailVerified: true })
    await db.doc(`tenants/${company}/members/${user.uid}`).create({ uid: user.uid, companyId: company, role, status: 'active' })
    console.log(`${company} ${role}: ${email} / clave efímera: ${password}`)
  }
}
console.log('No guardar estas claves ni cargar datos reales. Emuladores efímeros.')
