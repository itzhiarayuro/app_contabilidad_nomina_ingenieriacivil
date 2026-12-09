import { initializeApp, getApps } from 'firebase/app'
import { initializeAuth, inMemoryPersistence, browserLocalPersistence, connectAuthEmulator, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut } from 'firebase/auth'
import { getFirestore, connectFirestoreEmulator, doc, getDoc, collection, getDocs, query, where } from 'firebase/firestore'

const env = import.meta.env
const isCloud = Boolean(env.VITE_FIREBASE_API_KEY) && env.VITE_FIREBASE_USE_EMULATORS !== 'true'
const firebaseConfig = isCloud
  ? {
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: env.VITE_FIREBASE_APP_ID,
    }
  : { apiKey: 'demo-local-only', projectId: 'demo-identity-corte-02', authDomain: 'localhost' }

const app = getApps()[0] ?? initializeApp(firebaseConfig)
const auth = initializeAuth(app, { persistence: isCloud ? browserLocalPersistence : inMemoryPersistence })
const db = getFirestore(app)
if (!isCloud) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
}

const commandUrl = env.VITE_COMMAND_URL || (isCloud ? '/api/command' : 'http://127.0.0.1:8787/command')
const claimUrl = env.VITE_CLAIM_URL || (isCloud ? '/api/claim' : 'http://127.0.0.1:8787/claim')
const platformUrl = env.VITE_PLATFORM_URL || (isCloud ? '/api/platform' : 'http://127.0.0.1:8787/platform')
const onboardUrl = env.VITE_ONBOARD_URL || (isCloud ? '/api/onboard' : 'http://127.0.0.1:8787/onboard')
const brandUrl = env.VITE_BRAND_URL || (isCloud ? '/api/brand' : 'http://127.0.0.1:8787/brand')

export const isCloudEnvironment = () => isCloud

async function readMembership(companyId: string, uid: string) {
  const membership = await getDoc(doc(db, 'tenants', companyId, 'members', uid))
  if (membership.exists() && membership.data().status === 'active') {
    return {
      role: membership.data().role as string,
      profile: membership.data() as { profileName?: string; allowedAreas?: string[]; allowedCommands?: string[] },
    }
  }
  return { role: null as string | null, profile: {} as { profileName?: string; allowedAreas?: string[]; allowedCommands?: string[] } }
}

export async function inspectLocalIdentity(companyId: string, email: string, password: string, invitationId: string) {
  if (!/^[a-z0-9-]{1,40}$/.test(companyId) || (invitationId && !/^[a-zA-Z0-9-]{1,80}$/.test(invitationId))) {
    throw new Error('Identificador DEMO inválido.')
  }
  const credential = await signInWithEmailAndPassword(auth, email, password)
  const uid = credential.user.uid
  let role: string | null = null
  let profile: { profileName?: string; allowedAreas?: string[]; allowedCommands?: string[] } = {}
  try {
    ;({ role, profile } = await readMembership(companyId, uid))
  } catch {
    // Invitados todavía no tienen membresía y no pueden consultar esa ruta.
  }
  if (!role) {
    try {
      const claimResponse = await fetch(claimUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${await credential.user.getIdToken()}` },
        body: JSON.stringify({ companyId }),
      })
      if (claimResponse.ok) {
        const claimResult = await claimResponse.json() as { claimed?: boolean }
        if (claimResult.claimed) {
          ;({ role, profile } = await readMembership(companyId, uid))
        }
      }
    } catch {
      // Si el endpoint de vinculación no responde, se mantiene la validación de membresía existente.
    }
  }
  let invitation = false
  if (invitationId) {
    try {
      invitation = (await getDoc(doc(db, 'tenants', companyId, 'invitations', invitationId))).exists()
    } catch {
      // Ausencia o denegación tienen el mismo resultado público.
    }
  }
  let isPlatformAdmin = false
  try {
    const adminSnap = await getDoc(doc(db, 'platformAdmins', uid))
    isPlatformAdmin = adminSnap.exists() && adminSnap.data()?.active === true
  } catch {
    // Solo cuentas en platformAdmins tienen lectura permitida.
  }
  const brand = role && (!profile.allowedAreas || profile.allowedAreas.includes('settings')) ? await getDoc(doc(db, 'tenants', companyId, 'settings', 'brand')) : null
  return { uid, role, invitation, isPlatformAdmin, profileName: profile.profileName, allowedAreas: profile.allowedAreas, allowedCommands: profile.allowedCommands, brand: brand?.exists() ? brand.data().value : undefined }
}

export async function switchTenantSession(companyId: string) {
  if (!/^[a-z0-9-]{1,40}$/.test(companyId)) throw new Error('Código de empresa inválido.')
  const user = auth.currentUser
  if (!user) throw new Error('Inicia sesión para cambiar de empresa')
  const { role, profile } = await readMembership(companyId, user.uid)
  if (!role) throw new Error(`Tu cuenta no tiene membresía activa en ${companyId}`)
  let isPlatformAdmin = false
  try {
    const adminSnap = await getDoc(doc(db, 'platformAdmins', user.uid))
    isPlatformAdmin = adminSnap.exists() && adminSnap.data()?.active === true
  } catch {
    isPlatformAdmin = false
  }
  const brand = !profile.allowedAreas || profile.allowedAreas.includes('settings') ? await getDoc(doc(db, 'tenants', companyId, 'settings', 'brand')) : null
  return { uid: user.uid, companyId, role, isPlatformAdmin, profileName: profile.profileName, allowedAreas: profile.allowedAreas, allowedCommands: profile.allowedCommands, brand: brand?.exists() ? brand.data().value : undefined }
}

export async function leaveLocalIdentity() {
  await signOut(auth)
}

export async function localPlatformCommand(command: string, payload: Record<string, unknown>) {
  const user = auth.currentUser
  if (!user) throw new Error(isCloud ? 'Inicia sesión para continuar' : 'Inicia sesión en Auth Emulator')
  const response = await fetch(platformUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${await user.getIdToken()}` },
    body: JSON.stringify({ command, payload }),
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error ?? 'Comando de plataforma rechazado')
  return data
}

export async function registerSelfServiceCompany(input: { companyId: string; companyName: string; adminName?: string; email: string; password: string; useExistingAccount?: boolean }) {
  const credential = input.useExistingAccount
    ? await signInWithEmailAndPassword(auth, input.email, input.password)
    : await createUserWithEmailAndPassword(auth, input.email, input.password)
  const response = await fetch(onboardUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${await credential.user.getIdToken()}` },
    body: JSON.stringify({
      eventId: crypto.randomUUID(),
      companyId: input.companyId,
      companyName: input.companyName,
      adminName: input.adminName,
    }),
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error ?? 'No fue posible crear el espacio de empresa')
  return {
    session: {
      uid: credential.user.uid,
      role: data.role as string,
      companyId: data.companyId as string,
      isPlatformAdmin: false,
      brand: data.brand,
    },
    shareParam: data.shareParam as string,
  }
}

export async function loadPublicBrand(empresa?: string, domain?: string) {
  const cleanSlug = String(empresa ?? '').trim().toLowerCase()
  if (/^[a-z0-9-]{2,40}$/.test(cleanSlug)) {
    try {
      const snap = await getDoc(doc(db, 'tenants', cleanSlug, 'settings', 'brand'))
      if (snap.exists()) {
        return { companyId: cleanSlug, brand: snap.data().value }
      }
    } catch {
      // Continúa con endpoint público si Firestore aún no responde.
    }
  }
  const params = new URLSearchParams()
  if (cleanSlug) params.set('empresa', cleanSlug)
  if (domain) params.set('domain', domain)
  const response = await fetch(`${brandUrl}?${params.toString()}`)
  if (!response.ok) return { companyId: cleanSlug || null, brand: null }
  return (await response.json()) as { companyId: string | null; brand: Record<string, string> | null }
}

export async function localCommand(command: string, payload: Record<string, unknown>) {
  const user = auth.currentUser
  if (!user) throw new Error(isCloud ? 'Inicia sesión para continuar' : 'Inicia sesión en Auth Emulator')
  const response = await fetch(commandUrl, {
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
  if (!allowed.includes(area) && !['medical', 'versions', 'openingBalances'].includes(area)) return []
  const collectionRef = collection(db, 'tenants', companyId, area)
  const own = role === 'Empleado'
  const snapshots = await getDocs(own ? query(collectionRef, where('companyId', '==', companyId), where('ownerUid', '==', uid)) : query(collectionRef, where('companyId', '==', companyId)))
  return snapshots.docs.map(snapshot => ({ ...snapshot.data(), id: snapshot.id }))
}
