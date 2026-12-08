import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, extname, join, resolve } from 'node:path'
import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { buildReconciledCase } from '../shared/reconciliation.mjs'
import { ensurePrivateCase } from '../server/private-import.mjs'
import { ensureCompanyFixture } from './company-fixture.mjs'

if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080' || process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099') throw new Error('Solo emuladores loopback')
const directory = resolve(process.argv[2] ?? 'docs/documentacion_anexa_2')
const files = readdirSync(directory).map(name => join(directory, name))
const legacy = files.find(path => extname(path).toLowerCase() === '.xls')
const controlPath = files.find(path => extname(path).toLowerCase() === '.xlsx')
if (!legacy || !controlPath) throw new Error('Se requieren el .xls del huellero y el .xlsx de control')
const digest = path => createHash('sha256').update(readFileSync(path)).digest('hex')
const readBook = folder => JSON.parse(execFileSync('python3', ['scripts/read-pilot.py', folder], { encoding: 'utf8', maxBuffer: 40_000_000 }))
const temporary = mkdtempSync(join(tmpdir(), 'reconciliation-'))
let clock, control
try {
  const clockFolder = join(temporary, 'clock'), controlFolder = join(temporary, 'control')
  mkdirSync(clockFolder); mkdirSync(controlFolder)
  execFileSync('libreoffice', ['--headless', '--convert-to', 'xlsx', '--outdir', clockFolder, legacy], { stdio: 'ignore' })
  copyFileSync(controlPath, join(controlFolder, 'control.xlsx'))
  clock = readBook(clockFolder)
  control = readBook(controlFolder)
} finally { rmSync(temporary, { recursive: true, force: true }) }

const clockHash = digest(legacy), controlHash = digest(controlPath)
clock.sources = [{ id: clockHash.slice(0, 20), name: basename(legacy), sha256: clockHash, format: '.xls' }]
for (const sheet of clock.sheets) sheet.sourceId = clock.sources[0].id
control.sources = [{ id: controlHash.slice(0, 20), name: basename(controlPath), sha256: controlHash, format: '.xlsx' }]
for (const sheet of control.sheets) sheet.sourceId = control.sources[0].id

const annualPages = { '2025-10': 1, '2025-11': 2, '2025-12': 3, '2026-01': 4, '2026-02': 5, '2026-03': '6–7', '2026-04': 8, '2026-06': 9, '2026-07': 10, '2026-08': 11, '2026-09': 12 }
const annualMonths = Object.keys(annualPages)
const scans = files.filter(path => extname(path).toLowerCase() === '.pdf').map(path => {
  const hash = digest(path), name = basename(path), annual = /OCTUBRE2025.*SEPTIEMBRE2026/i.test(name)
  const month = /MARZO/i.test(name) ? '2026-03' : /ABRIL/i.test(name) ? '2026-04' : /JUNIO/i.test(name) ? '2026-06' : null
  return { id: hash.slice(0, 20), name, sha256: hash, format: '.pdf', pages: annual ? 12 : 1, months: annual ? annualMonths : month ? [month] : [], pageByMonth: annual ? annualPages : month ? { [month]: 1 } : {} }
})
const data = buildReconciledCase({ control, clock, scans })
const app = initializeApp({ projectId: 'demo-identity-corte-02' }, `reconciliation-${Date.now()}`)
const db = getFirestore(app), companyId = 'alpha', id = `source-${controlHash.slice(0, 20)}`
const fixture = await ensureCompanyFixture(db, companyId)
await ensurePrivateCase(db, companyId, { ...data, id, companyId, ownerUid: 'private-reconciled-source' }, [])
const personId = `pilot-${id}`
const person = db.doc(`tenants/${companyId}/people/${personId}`)
if (!(await person.get()).exists) await person.create({ id: personId, entityId: personId, companyId, label: data.name, employer: fixture.employerLabel, project: fixture.projectLabel, site: fixture.siteLabel, validFrom: data.days[0]?.date ?? data.importedAt.slice(0, 10), sourceCaseId: id, state: 'IMPORTADO' })
const pointer = db.doc(`tenants/${companyId}/peopleCurrent/${personId}`)
if (!(await pointer.get()).exists) await pointer.create({ companyId, versionId: personId })
console.log(`[local] Conciliación privada disponible: ${data.days.length} fechas; ${data.days.filter(day => day.flags.length).length} alertas; ${data.compensatoryEntries.length} marcas compensatorias pendientes. Datos solo en BD local.`)
