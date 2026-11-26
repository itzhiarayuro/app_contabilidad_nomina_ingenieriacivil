import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { buildPilotCase } from '../shared/pilot.mjs'

if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080' || process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099') throw new Error('Solo emuladores loopback')
const directory = resolve(process.argv[2] ?? 'docs/documentacion_anexa')
const raw = JSON.parse(execFileSync('python3', ['scripts/read-pilot.py', directory], { encoding: 'utf8', maxBuffer: 20_000_000 }))
const app = initializeApp({ projectId: 'demo-identity-corte-02' })
const db = getFirestore(app)
const owner = await getAuth(app).getUserByEmail('empleado-alpha@example.invalid')
const data = buildPilotCase(raw)
const companyId = 'alpha'
const id = `source-${raw.sources.find(source => source.format === '.xlsx').id}`
const ref = db.doc(`tenants/${companyId}/pilotCases/${id}`)
if (!(await ref.get()).exists) {
  // Financial inputs and previous imports are preserved across repeated startup.
  await ref.create({ ...data, id, companyId, ownerUid: owner.uid })
  for (const document of raw.documents) await db.doc(`tenants/${companyId}/pilotDocuments/${document.sourceId}`).set({ ...document, companyId, ownerUid: owner.uid, caseId: id })
}
// Re-extraction refreshes source excerpts only; financial input remains untouched.
await ref.update({ argumentsFromSource: data.argumentsFromSource })
const personId = `pilot-${id}`
const person = db.doc(`tenants/${companyId}/people/${personId}`)
if (!(await person.get()).exists) {
  await person.create({ id: personId, entityId: personId, companyId, ownerUid: owner.uid, label: data.name, validFrom: data.importedAt.slice(0, 10), sourceCaseId: id, state: 'IMPORTADO' })
  await db.doc(`tenants/${companyId}/peopleCurrent/${personId}`).set({ companyId, versionId: personId })
}
console.log(`[local] Caso privado disponible: ${data.days.filter(day => day.hasPunch).length} días con marcaciones; ${data.days.filter(day => day.differenceMinutes).length} diferencias matemáticas. Datos solo en BD local.`)
