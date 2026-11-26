import { initializeApp, getApps } from 'firebase/app'
import { getAuth, connectAuthEmulator, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { getFirestore, connectFirestoreEmulator, doc, getDoc } from 'firebase/firestore'

// Solo proyecto demo y endpoints loopback. No existe configuración cloud ni fallback remoto.
const app = getApps()[0] ?? initializeApp({ apiKey: 'demo-local-only', projectId: 'demo-identity-corte-02', authDomain: 'localhost' })
const auth = getAuth(app)
const db = getFirestore(app)
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
connectFirestoreEmulator(db, '127.0.0.1', 8080)

export async function inspectLocalIdentity(companyId: string, email: string, password: string, invitationId: string) {
  if (!/^[a-z0-9-]{1,40}$/.test(companyId) || (invitationId && !/^[a-zA-Z0-9-]{1,80}$/.test(invitationId))) {
    throw new Error('Identificador DEMO inválido.')
  }
  const credential = await signInWithEmailAndPassword(auth, email, password)
  const uid = credential.user.uid
  let role: string | null = null
  try {
    const membership = await getDoc(doc(db, 'tenants', companyId, 'members', uid))
    if (membership.exists()) role = membership.data().role as string
  } catch {
    // Invitados todavía no tienen membresía y no pueden consultar esa ruta.
  }
  let invitation = false
  if (invitationId) {
    try {
      invitation = (await getDoc(doc(db, 'tenants', companyId, 'invitations', invitationId))).exists()
    } catch {
      // Ausencia o denegación tienen el mismo resultado público.
    }
  }
  return { uid, role, invitation }
}

export async function leaveLocalIdentity() {
  await signOut(auth)
}
