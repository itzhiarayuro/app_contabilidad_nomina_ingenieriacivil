import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { getAuth } from 'firebase-admin/auth'
import { mkdirSync, writeFileSync } from 'node:fs'

if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080' || process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099') throw new Error('Solo emuladores locales')
const app = initializeApp({ projectId: 'demo-identity-corte-02' })
const db = getFirestore(app)
const inventory = []
const pending = [db]
// Read-only traversal includes non-existent parents with live subcollections.
while (pending.length) {
  const parents = pending.splice(0, 8)
  await Promise.all(parents.map(async parent => {
    for (const collection of await parent.listCollections()) {
      const snapshot = await collection.get()
      inventory.push({ path: collection.path, count: snapshot.size })
      pending.push(...await collection.listDocuments())
    }
  }))
}
inventory.sort((a, b) => a.path.localeCompare(b.path))
const cases = await db.collection('tenants/alpha/pilotCases').get()
const embedded = cases.docs.map(doc => ({ id: doc.id, days: doc.data().days?.length ?? 0, punches: (doc.data().days ?? []).reduce((n, day) => n + (day.clockPunches?.length ?? 0), 0), compensatoryEntries: doc.data().compensatoryEntries?.length ?? 0 }))
const userIds = new Set()
let pageToken
do {
  const page = await getAuth(app).listUsers(1000, pageToken)
  for (const user of page.users) userIds.add(user.uid)
  pageToken = page.pageToken
} while (pageToken)
const membershipChecks = []
for (const tenant of await db.collection('tenants').listDocuments()) {
  const members = await tenant.collection('members').get()
  membershipChecks.push({ company: tenant.id, members: members.size, withoutAuthAccount: members.docs.filter(doc => !userIds.has(doc.id)).length })
}
mkdirSync('private-data', { recursive: true, mode: 0o700 })
writeFileSync('private-data/inventario-local.json', JSON.stringify({ at: new Date().toISOString(), project: 'demo-identity-corte-02', authUsers: userIds.size, inventory, embedded, membershipChecks }, null, 2), { mode: 0o600 })
for (const row of inventory) console.log(`${row.path}: ${row.count}`)
console.log('Detalle sin nombres ni contenidos privados: private-data/inventario-local.json')
