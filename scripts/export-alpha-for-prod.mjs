import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { mkdirSync, writeFileSync } from 'node:fs'

if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080') {
  throw new Error('Ejecuta con FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 para exportar datos locales')
}

const app = initializeApp({ projectId: 'demo-identity-corte-02' })
const db = getFirestore(app)
const records = []

async function walkDocument(docRef) {
  for (const col of await docRef.listCollections()) {
    const snap = await col.get()
    for (const doc of snap.docs) {
      records.push({ path: doc.ref.path, data: doc.data() })
      await walkDocument(doc.ref)
    }
  }
}

await walkDocument(db.doc('tenants/alpha'))
mkdirSync('private-data', { recursive: true, mode: 0o700 })
writeFileSync('private-data/prod-seed-snapshot.json', JSON.stringify({ exportedAt: new Date().toISOString(), count: records.length, records }, null, 2), { mode: 0o600 })
console.log(`[export] Exportados ${records.length} documentos de tenants/alpha a private-data/prod-seed-snapshot.json`)
