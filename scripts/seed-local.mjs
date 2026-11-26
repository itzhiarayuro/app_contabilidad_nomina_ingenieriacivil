import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'

if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080' || process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099') throw new Error('Solo emuladores loopback')
const app = initializeApp({ projectId: 'demo-identity-corte-02' })
const db = getFirestore(app)
const auth = getAuth(app)
for (const company of ['alpha', 'beta']) {
  for (const role of ['Empleado', 'Supervisor', 'GH', 'Gerencia']) {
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
    await db.doc(`tenants/${company}/members/${user.uid}`).set({ uid: user.uid, companyId: company, role, status: 'active' })
    console.log(`${company} ${role}: ${email} / clave efímera: ${password}`)
  }
}
console.log('Solo las claves de esta última ejecución están vigentes. No guardarlas ni cargar datos reales.')
