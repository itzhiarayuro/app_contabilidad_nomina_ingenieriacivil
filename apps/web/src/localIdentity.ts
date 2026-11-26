import { initializeApp, getApps } from 'firebase/app'
import { initializeAuth, inMemoryPersistence, connectAuthEmulator, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { getFirestore, connectFirestoreEmulator, doc, getDoc, collection, getDocs, query, where } from 'firebase/firestore'

// Solo proyecto demo y endpoints loopback. No existe configuración cloud ni fallback remoto.
const app = getApps()[0] ?? initializeApp({ apiKey: 'demo-local-only', projectId: 'demo-identity-corte-02', authDomain: 'localhost' })
const auth = initializeAuth(app, { persistence: inMemoryPersistence })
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
  let profile: { profileName?: string; allowedAreas?: string[]; allowedCommands?: string[] } = {}
  try {
    const membership = await getDoc(doc(db, 'tenants', companyId, 'members', uid))
    if (membership.exists() && membership.data().status === 'active') {
      role = membership.data().role as string
      profile = membership.data()
    }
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
  const brand = role && (!profile.allowedAreas || profile.allowedAreas.includes('settings')) ? await getDoc(doc(db, 'tenants', companyId, 'settings', 'brand')) : null
  return { uid, role, invitation, profileName: profile.profileName, allowedAreas: profile.allowedAreas, allowedCommands: profile.allowedCommands, brand: brand?.exists() ? brand.data().value : undefined }
}

export async function leaveLocalIdentity() {
  await signOut(auth)
}

export async function localCommand(command: string, payload: Record<string, unknown>) {
  const user = auth.currentUser
  if (!user) throw new Error('Inicia sesión en Auth Emulator')
  const response = await fetch('http://127.0.0.1:8787/command', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${await user.getIdToken()}` },
    body: JSON.stringify({ command, payload }),
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error ?? 'Comando rechazado')
  return data
}

export async function localRead(companyId: string, role: string, uid: string, area: string) {
  if (!/^[a-z0-9-]{1,40}$/.test(companyId) || !/^[a-zA-Z0-9-]{1,80}$/.test(uid)) throw new Error('ID inválido')
  const allowed = ['events', 'anomalies', 'consents', 'decisions', 'payments', 'settlements', 'settings', 'operationalFacts', 'people', 'contracts', 'schedules', 'sites', 'projects', 'projectAssignments', 'calculationRuns', 'imports', 'obligations', 'pilotCases', 'pilotDocuments', 'roleProfiles']
  if (!allowed.includes(area) && area !== 'medical') return []
  const collectionRef = collection(db, 'tenants', companyId, area)
  const own = role === 'Empleado'
  const snapshots = await getDocs(own ? query(collectionRef, where('companyId', '==', companyId), where('ownerUid', '==', uid)) : query(collectionRef, where('companyId', '==', companyId)))
  return snapshots.docs.map(snapshot => ({ ...snapshot.data(), id: snapshot.id }))
}
