import { beforeEach, describe, expect, it, vi } from 'vitest'

const firebase = vi.hoisted(() => ({
  app: {},
  auth: { currentUser: { uid: 'uid-1', getIdToken: vi.fn(async () => 'token-123') } },
  db: {},
  initializeAuth: vi.fn(),
  connectAuthEmulator: vi.fn(),
  connectFirestoreEmulator: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  getDoc: vi.fn(),
}))

vi.mock('firebase/app', () => ({
  getApps: vi.fn(() => []),
  initializeApp: vi.fn(() => firebase.app),
}))

vi.mock('firebase/auth', () => ({
  browserLocalPersistence: { kind: 'local' },
  connectAuthEmulator: firebase.connectAuthEmulator,
  inMemoryPersistence: { kind: 'memory' },
  initializeAuth: firebase.initializeAuth,
  signInWithEmailAndPassword: firebase.signInWithEmailAndPassword,
  signOut: vi.fn(),
}))

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  connectFirestoreEmulator: firebase.connectFirestoreEmulator,
  doc: vi.fn((_db, ...segments) => ({ path: segments.join('/') })),
  getDoc: firebase.getDoc,
  getDocs: vi.fn(),
  getFirestore: vi.fn(() => firebase.db),
  query: vi.fn(),
  where: vi.fn(),
}))

describe('identidad local efímera y producción', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    firebase.initializeAuth.mockReset().mockReturnValue(firebase.auth)
    firebase.connectAuthEmulator.mockReset()
    firebase.connectFirestoreEmulator.mockReset()
    firebase.signInWithEmailAndPassword.mockReset()
    firebase.getDoc.mockReset()
  })

  it('inicializa Auth en memoria para no restaurar una sesión de otro emulador', async () => {
    await import('./localIdentity')

    expect(firebase.initializeAuth).toHaveBeenCalledWith(firebase.app, {
      persistence: { kind: 'memory' },
    })
    expect(firebase.connectAuthEmulator).toHaveBeenCalled()
    expect(firebase.connectFirestoreEmulator).toHaveBeenCalled()
  })

  it('usa persistencia local y omite emuladores cuando hay configuración cloud', async () => {
    vi.stubEnv('VITE_FIREBASE_API_KEY', 'AIza-prod-key')
    vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'appgheasy')
    vi.stubEnv('VITE_FIREBASE_AUTH_DOMAIN', 'appgheasy.firebaseapp.com')
    vi.stubEnv('VITE_FIREBASE_APP_ID', '1:1079050933472:web:test')

    await import('./localIdentity')

    expect(firebase.initializeAuth).toHaveBeenCalledWith(firebase.app, {
      persistence: { kind: 'local' },
    })
    expect(firebase.connectAuthEmulator).not.toHaveBeenCalled()
    expect(firebase.connectFirestoreEmulator).not.toHaveBeenCalled()
  })

  it('reclama membresía por correo en /api/claim cuando el usuario aún no tiene documento en members', async () => {
    vi.stubEnv('VITE_FIREBASE_API_KEY', 'AIza-prod-key')
    vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'appgheasy')
    vi.stubEnv('VITE_FIREBASE_AUTH_DOMAIN', 'appgheasy.firebaseapp.com')
    vi.stubEnv('VITE_FIREBASE_APP_ID', '1:1079050933472:web:test')

    firebase.signInWithEmailAndPassword.mockResolvedValue({
      user: { uid: 'uid-new', getIdToken: vi.fn(async () => 'id-token-abc') },
    })
    let memberReads = 0
    firebase.getDoc.mockImplementation(async ref => {
      if (ref.path === 'tenants/alpha/members/uid-new') {
        memberReads += 1
        if (memberReads === 1) return { exists: () => false }
        return { exists: () => true, data: () => ({ status: 'active', role: 'Superadministrador', profileName: 'Superadmin' }) }
      }
      return { exists: () => false }
    })
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ claimed: true, role: 'Superadministrador' }) }))
    vi.stubGlobal('fetch', fetchMock)

    const { inspectLocalIdentity } = await import('./localIdentity')
    const session = await inspectLocalIdentity('alpha', 'mekanalisis@gmail.com', 'secret', '')

    expect(fetchMock).toHaveBeenCalledWith('/api/claim', expect.objectContaining({
      method: 'POST',
      headers: expect.objectContaining({ authorization: 'Bearer id-token-abc' }),
    }))
    expect(session.role).toBe('Superadministrador')
  })
})
