import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { claimMembershipByEmail, normalizeEmail } from '../server/claim.mjs'

function makeMemoryDb(seed = {}) {
  const store = new Map(Object.entries(seed))
  const makeDocRef = path => ({
    path,
    async get() {
      const data = store.get(path)
      return { exists: data !== undefined, data: () => (data ? structuredClone(data) : undefined) }
    },
    async set(data, opts) {
      if (opts?.merge && store.has(path)) {
        store.set(path, { ...store.get(path), ...structuredClone(data) })
      } else {
        store.set(path, structuredClone(data))
      }
    },
  })
  return {
    store,
    doc: path => makeDocRef(path),
    collection: colPath => ({
      where(field, _op, value) {
        return {
          async get() {
            const docs = []
            for (const [path, data] of store.entries()) {
              if (path.startsWith(`${colPath}/`) && !path.slice(colPath.length + 1).includes('/') && data[field] === value) {
                docs.push({ id: path.slice(colPath.length + 1), ref: makeDocRef(path), data: () => structuredClone(data) })
              }
            }
            return { empty: docs.length === 0, docs }
          },
        }
      },
    }),
    async runTransaction(fn) {
      const tx = {
        get: async refOrQuery => refOrQuery.get(),
        set: (ref, data, opts) => ref.set(data, opts),
        update: (ref, data) => ref.set(data, { merge: true }),
      }
      return fn(tx)
    },
  }
}

describe('claimMembershipByEmail', () => {
  it('normaliza el correo en minúsculas y sin espacios', () => {
    assert.equal(normalizeEmail('  MekAnalisis@GMAIL.com '), 'mekanalisis@gmail.com')
  })

  it('vincula un usuario nuevo a su membresía pre-registrada por correo', async () => {
    const db = makeMemoryDb({
      'tenants/alpha/emailBindings/mekanalisis@gmail.com': {
        email: 'mekanalisis@gmail.com',
        companyId: 'alpha',
        role: 'Superadministrador',
        label: 'mekanalisis@gmail.com',
        status: 'active',
      },
    })

    const result = await claimMembershipByEmail(
      db,
      'alpha',
      { uid: 'uid-real-123', email: 'MekAnalisis@gmail.com' },
      () => '2026-12-07T18:45:00.000Z',
    )

    assert.equal(result.claimed, true)
    assert.equal(result.role, 'Superadministrador')
    const member = db.store.get('tenants/alpha/members/uid-real-123')
    assert.equal(member.uid, 'uid-real-123')
    assert.equal(member.role, 'Superadministrador')
    assert.equal(member.email, 'mekanalisis@gmail.com')
    assert.equal(db.store.get('tenants/alpha/emailBindings/mekanalisis@gmail.com').claimedByUid, 'uid-real-123')
  })

  it('actualiza ownerUid en registros existentes cuando el vínculo especifica legacyOwnerUid', async () => {
    const db = makeMemoryDb({
      'tenants/alpha/emailBindings/jonathan@empresa.com': {
        email: 'jonathan@empresa.com',
        companyId: 'alpha',
        role: 'Empleado',
        status: 'active',
        personId: 'pilot-source-1',
        legacyOwnerUid: 'old-uid-1',
      },
      'tenants/alpha/people/pilot-source-1': {
        id: 'pilot-source-1',
        companyId: 'alpha',
        ownerUid: 'old-uid-1',
      },
      'tenants/alpha/pilotCases/source-1': {
        id: 'source-1',
        companyId: 'alpha',
        ownerUid: 'old-uid-1',
      },
    })

    const result = await claimMembershipByEmail(
      db,
      'alpha',
      { uid: 'new-uid-999', email: 'jonathan@empresa.com' },
      () => '2026-12-07T18:45:00.000Z',
    )

    assert.equal(result.claimed, true)
    assert.equal(db.store.get('tenants/alpha/people/pilot-source-1').ownerUid, 'new-uid-999')
    assert.equal(db.store.get('tenants/alpha/pilotCases/source-1').ownerUid, 'new-uid-999')
  })

  it('rechaza si otro UID ya reclamó ese correo', async () => {
    const db = makeMemoryDb({
      'tenants/alpha/emailBindings/mekanalisis@gmail.com': {
        email: 'mekanalisis@gmail.com',
        companyId: 'alpha',
        role: 'Superadministrador',
        status: 'active',
        claimedByUid: 'otro-uid',
      },
    })

    await assert.rejects(
      () => claimMembershipByEmail(db, 'alpha', { uid: 'uid-nuevo', email: 'mekanalisis@gmail.com' }, () => '2026-12-07T18:45:00.000Z'),
      /ya fue vinculado/i,
    )
  })
})
