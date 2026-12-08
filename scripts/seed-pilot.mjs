import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { buildPilotCase } from '../shared/pilot.mjs'
import { buildRecalculatedCase } from '../shared/pilot-recalculation.mjs'
import { ensurePrivateCase } from '../server/private-import.mjs'
import { ensureCompanyFixture } from './company-fixture.mjs'

if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080' || process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099') throw new Error('Solo emuladores loopback')
const directory = resolve(process.argv[2] ?? 'docs/documentacion_anexa')
const raw = JSON.parse(execFileSync('python3', ['scripts/read-pilot.py', directory], { encoding: 'utf8', maxBuffer: 20_000_000 }))
const app = initializeApp({ projectId: 'demo-identity-corte-02' })
const db = getFirestore(app)
const owner = await getAuth(app).getUserByEmail('empleado-alpha@example.invalid')
const data = buildPilotCase(raw)
const companyId = 'alpha'
const fixture = await ensureCompanyFixture(db, companyId)
const id = `source-${raw.sources.find(source => source.format === '.xlsx').id}`
await ensurePrivateCase(db, companyId, { ...data, id, companyId, ownerUid: owner.uid }, raw.documents)
const recalculated = buildRecalculatedCase(raw)
const recalculatedId = `recalculated-${raw.sources.find(source => source.format === '.xlsx').id}`
await ensurePrivateCase(db, companyId, { ...recalculated, id: recalculatedId, companyId, ownerUid: owner.uid, sourceCaseId: id }, [])
const personId = `pilot-${id}`
const person = db.doc(`tenants/${companyId}/people/${personId}`)
if (!(await person.get()).exists) {
  await person.create({ id: personId, entityId: personId, companyId, ownerUid: owner.uid, label: data.name, employer: fixture.employerLabel, project: fixture.projectLabel, site: fixture.siteLabel, validFrom: data.importedAt.slice(0, 10), sourceCaseId: id, state: 'IMPORTADO' })
  await db.doc(`tenants/${companyId}/peopleCurrent/${personId}`).set({ companyId, versionId: personId })
}
console.log(`[local] Expediente histórico y recálculo independiente disponibles: ${recalculated.days.length} días marcados; ${recalculated.days.filter(day => day.flags.includes('Revisar almuerzo')).length} almuerzos por revisar. Datos solo en BD local.`)
