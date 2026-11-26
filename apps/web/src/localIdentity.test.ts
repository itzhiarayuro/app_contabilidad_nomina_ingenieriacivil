import { beforeEach, describe, expect, it, vi } from 'vitest'

const firebase = vi.hoisted(() => ({
  app: {},
  auth: {},
  db: {},
  initializeAuth: vi.fn(),
}))

vi.mock('firebase/app', () => ({
  getApps: vi.fn(() => []),
  initializeApp: vi.fn(() => firebase.app),
}))

vi.mock('firebase/auth', () => ({
  connectAuthEmulator: vi.fn(),
  inMemoryPersistence: { kind: 'memory' },
  initializeAuth: firebase.initializeAuth,
  signInWithEmailAndPassword: vi.fn(),
  signOut: vi.fn(),
}))

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  connectFirestoreEmulator: vi.fn(),
  doc: vi.fn(),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  getFirestore: vi.fn(() => firebase.db),
  query: vi.fn(),
  where: vi.fn(),
}))

describe('identidad local efímera', () => {
  beforeEach(() => {
    vi.resetModules()
    firebase.initializeAuth.mockReset().mockReturnValue(firebase.auth)
  })

  it('inicializa Auth en memoria para no restaurar una sesión de otro emulador', async () => {
    await import('./localIdentity')

    expect(firebase.initializeAuth).toHaveBeenCalledWith(firebase.app, {
      persistence: { kind: 'memory' },
    })
  })
})
