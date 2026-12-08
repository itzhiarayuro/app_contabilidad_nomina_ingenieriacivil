import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

export function parseUpload({ name, base64 }) {
  if (typeof name !== 'string' || typeof base64 !== 'string' || base64.length > 8_000_000) throw new Error('Archivo inválido o mayor a 6 MB')
  const bytes = Buffer.from(base64, 'base64')
  let workbook
  if (/\.xlsx$/i.test(name)) workbook = JSON.parse(execFileSync('python3', [fileURLToPath(new URL('../scripts/read-upload.py', import.meta.url))], { input: bytes, maxBuffer: 15_000_000, timeout: 15000 }).toString())
  else if (/\.csv$/i.test(name)) {
    const text = bytes.toString('utf8').replace(/^\uFEFF/, '')
    const delimiter = text.split('\n')[0].includes(';') ? ';' : ','
    const rows = []; let row = [], field = '', quoted = false
    for (let i = 0; i < text.length; i++) {
      const c = text[i]
      if (c === '"' && quoted && text[i + 1] === '"') { field += '"'; i++ }
      else if (c === '"') quoted = !quoted
      else if (c === delimiter && !quoted) { row.push(field); field = '' }
      else if (c === '\n' && !quoted) { row.push(field.replace(/\r$/, '')); rows.push(row); row = []; field = '' }
      else field += c
    }
    if (quoted) throw new Error('CSV con comillas sin cerrar')
    if (field || row.length) { row.push(field); rows.push(row) }
    const col = index => { let n = index + 1, value = ''; while (n) { n--; value = String.fromCharCode(65 + n % 26) + value; n = Math.floor(n / 26) } return value }
    const cells = {}
    rows.forEach((row, i) => row.forEach((value, j) => { cells[`${col(j)}${i + 1}`] = { value, formula: null, error: false } }))
    workbook = { sheets: [{ name: 'CSV', cells }] }
  } else throw new Error('Selecciona XLSX o CSV')
  return { ...workbook, name, sha256: createHash('sha256').update(bytes).digest('hex') }
}

const normalize = text => String(text ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '')
export const identityKey = value => String(value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleUpperCase('es')
const monthNames = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const aliases = {
  label: ['nombre', 'nombreempleado', 'empleado'], document: ['documento', 'idpersona', 'documentooriginal', 'cedula'], employer: ['empresa', 'empresacontratante', 'empresacontatante'],
  date: ['fecha', 'date'], arrival: ['horaentrada', 'entrada'], lunchOut: ['salidaalmuerzo', 'salidaaalmuerzo'], lunchIn: ['regresoalmuerzo', 'regreso'], departure: ['horasalida', 'salida'],
  salaryCop: ['salario', 'salariocop', 'salariobase', 'salariobaserealparaliquidacion'], bonusCop: ['bono', 'bonocop', 'bmbonomensualempleado'], transportCop: ['auxtr', 'auxtransporte', 'transportecop', 'auxilio'],
  validFrom: ['fechaingreso', 'fechadeingreso', 'vigentedesde', 'fechainicio'], validTo: ['fecharetiro', 'fechafin'], amountCop: ['valor', 'amountcop', 'importe'], days: ['dias', 'diastrabajados'],
  cesantias: ['cesantias'], intereses: ['intcesantias', 'intereses', 'interesescesantias'], prima: ['prima'], vacaciones: ['vacaciones'],
}

export function suggestMapping(sheet, kind) {
  if (kind === 'hours' && Number(sheet.cells.B7?.value) >= 2000 && monthNames.includes(normalize(sheet.cells.C9?.value))) return { row: 13, mapping: { date: 'B', arrival: 'D', lunchOut: 'E', lunchIn: 'G', departure: 'H' } }
  let best = { row: 1, mapping: {}, score: -1 }
  for (let row = 1; row <= 12; row++) {
    const mapping = {}
    for (const [address, cell] of Object.entries(sheet.cells)) if (Number(address.replace(/[A-Z]/g, '')) === row) {
      for (const [key, values] of Object.entries(aliases)) if (values.includes(normalize(cell.value))) mapping[key] = address.replace(/\d/g, '')
    }
    const score = Object.keys(mapping).length
    if (score > best.score) best = { row, mapping, score }
  }
  if (kind === 'hours' && ['Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto'].includes(sheet.name) && sheet.cells.A7) return { row: 6, mapping: { date: 'A', arrival: 'E', lunchOut: 'F', lunchIn: 'H', departure: 'I' } }
  return best
}

export function previewRows({ workbook, sheetName, kind, mapping, headerRow, people = [], personId, rowOverrides = {} }) {
  const sheet = workbook.sheets.find(s => s.name === sheetName)
  if (!sheet) throw new Error('Selecciona una hoja')
  const suggestion = suggestMapping(sheet, kind)
  mapping = mapping ?? suggestion.mapping
  headerRow = Number(headerRow ?? suggestion.row)
  const indexes = [...new Set(Object.keys(sheet.cells).map(a => Number(a.replace(/[A-Z]/g, ''))))].filter(row => row > headerRow).sort((a, b) => a - b)
  const date = v => typeof v === 'number' && v > 30000 ? new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000).toISOString().slice(0, 10) : /^\d{2}\/\d{2}\/\d{4}$/.test(String(v)) ? String(v).split('/').reverse().join('-') : v || null
  const time = v => {
    if (typeof v !== 'number') return v || null
    const sec = Math.round(v * 86400)
    const hh = String(Math.floor(sec / 3600)).padStart(2, '0')
    const mm = String(Math.floor((sec % 3600) / 60)).padStart(2, '0')
    const ss = sec % 60
    return ss ? `${hh}:${mm}:${String(ss).padStart(2, '0')}` : `${hh}:${mm}`
  }
  if (kind === 'settlements' && sheet.name === 'LIQUIDACION_EMPLEADO' && !mapping?.salaryCop) {
    const refs = { label: 'B4', salaryCop: 'B6', transportCop: 'B7', validFrom: 'B8', date: 'B9', days: 'B10', cesantias: 'H5', intereses: 'H6', prima: 'H7', vacaciones: 'H8' }
    const record = Object.fromEntries(Object.entries(refs).map(([k, a]) => [k, sheet.cells[a]?.value ?? null]))
    const id = `${workbook.sha256.slice(0, 20)}-liquidacion-1-${kind}`
    const correction = rowOverrides[id]
    if (correction) {
      if (typeof correction.reason !== 'string' || !correction.reason.trim()) throw new Error('Explica la corrección de la fila')
      for (const [k, v] of Object.entries(correction.record ?? {})) if (k in refs) record[k] = ['salaryCop', 'transportCop', 'days', 'cesantias', 'intereses', 'prima', 'vacaciones'].includes(k) ? v === '' ? null : Number(v) : v
      personId = correction.personId || personId
    }
    record.validFrom = date(record.validFrom); record.date = date(record.date)
    const errors = []
    if (!personId) errors.push('Selecciona empleado')
    if (!Number.isFinite(record.transportCop) || record.transportCop < 0) errors.push('Completa auxilio; usa 0 solo si está comprobado que no aplica')
    if (!record.salaryCop || !record.days) errors.push('Falta salario o días para comparar')
    if (Object.values(sheet.cells).some(c => c.error) && !correction?.sourceReviewed) errors.push('Fórmula del archivo con error')
    if (sheet.cells.B5?.value && normalize(sheet.cells.B5.value) !== 'planta') errors.push('El tipo de contrato requiere revisión de sus conceptos')
    return { kind, mapping: {}, headerRow: 4, columns: ['B', 'H'], sheetName, rows: [{ id, row: 1, personId: personId ?? null, record, errors, correction: correction ?? null, source: { name: workbook.name, sha256: workbook.sha256, sheet: sheet.name, row: 1, cellsJson: JSON.stringify(sheet.cells) } }] }
  }
  const rows = []
  const legacySheetKey = name => name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20)
  const sheetKey = workbook.sheets.filter(s => legacySheetKey(s.name) === legacySheetKey(sheet.name)).length > 1 ? createHash('sha256').update(sheet.name).digest('hex').slice(0, 32) : legacySheetKey(sheet.name)
  for (const index of indexes.slice(0, 2000)) {
    const id = `${workbook.sha256.slice(0, 20)}-${sheetKey}-${index}-${kind}`
    const record = Object.fromEntries(Object.entries(mapping).map(([key, col]) => [key, sheet.cells[`${col}${index}`]?.value ?? null]))
    if (kind === 'hours' && mapping.date === 'B' && Number(sheet.cells.B7?.value) >= 2000 && monthNames.includes(normalize(sheet.cells.C9?.value))) {
      if (!Number.isInteger(record.date) || record.date < 1 || record.date > 31) continue
      record.date = `${sheet.cells.B7.value}-${String(monthNames.indexOf(normalize(sheet.cells.C9.value)) + 1).padStart(2, '0')}-${String(record.date).padStart(2, '0')}`
    }
    const correction = rowOverrides[id]
    if (correction) {
      if (typeof correction.reason !== 'string' || !correction.reason.trim() || correction.reason.length > 500) throw new Error('Explica la corrección de la fila')
      for (const [key, value] of Object.entries(correction.record ?? {})) if (key in aliases) record[key] = value
    }
    if (Object.values(record).every(v => v === null || v === '')) continue
    if (kind === 'hours' && !['arrival', 'lunchOut', 'lunchIn', 'departure'].some(key => record[key] && record[key] !== 0)) continue
    const errors = []
    for (const key of ['date', 'validFrom', 'validTo']) if (key in record) record[key] = date(record[key])
    for (const key of ['arrival', 'lunchOut', 'lunchIn', 'departure']) if (key in record) record[key] = time(record[key])
    if (kind === 'hours' && ['arrival', 'lunchOut', 'lunchIn', 'departure'].every(key => !record[key] || record[key] === '00:00')) continue
    for (const key of ['salaryCop', 'bonusCop', 'transportCop', 'amountCop', 'days', 'cesantias', 'intereses', 'prima', 'vacaciones']) if (record[key] !== null && record[key] !== undefined && record[key] !== '') {
      record[key] = Number(String(record[key]).replace(/\$/g, '').trim()); if (!Number.isFinite(record[key]) || record[key] < 0) errors.push(`Revisa ${key}`)
    }
    if (kind === 'people' && !record.label) errors.push('Falta nombre')
    if (kind === 'people' && !record.employer) errors.push('Falta empresa contratante')
    if (kind === 'settlements' && (!Number.isFinite(record.transportCop) || record.transportCop < 0)) errors.push('Completa auxilio; usa 0 solo si está comprobado que no aplica')
    if (kind === 'hours' && !/^\d{4}-\d{2}-\d{2}$/.test(record.date ?? '')) errors.push('Falta fecha')
    let matched = correction?.personId || personId
    if (!matched && record.document) {
      const candidates = people.filter(p => identityKey(p.document) === identityKey(record.document) && (!record.employer || identityKey(p.employer) === identityKey(record.employer)))
      if (candidates.length === 1) matched = candidates[0].entityId ?? candidates[0].id
    }
    if (kind !== 'people' && !matched) errors.push('Selecciona empleado')
    if (matched && !people.some(p => (p.entityId ?? p.id) === matched)) errors.push('Empleado ajeno a esta empresa')
    for (const key of ['arrival', 'lunchOut', 'lunchIn', 'departure']) if (record[key] && !/^(?:[01]\d|2[0-3]):[0-5]\d$|^24:00$/.test(record[key])) errors.push('Revisa las horas; usa HH:MM')
    if (kind === 'settlements' && (!record.salaryCop || !record.days)) errors.push('Falta salario o días para comparar')
    if (kind === 'payroll' && !Number.isFinite(record.amountCop)) errors.push('Falta importe')
    if (kind === 'payroll' && !/^\d{4}-\d{2}-\d{2}$/.test(record.date ?? '')) errors.push('Falta fecha de la nómina')
    const sourceCells = Object.fromEntries(Object.entries(sheet.cells).filter(([a]) => Number(a.replace(/[A-Z]/g, '')) === index))
    const sourceErrors = Object.values(sourceCells).some(c => c.error || String(c.formula ?? '').includes('#REF!'))
    if (sourceErrors && !correction?.sourceReviewed) errors.push('Fórmula del archivo con error')
    rows.push({ id, row: index, personId: matched ?? null, record, errors, correction: correction ?? null, sourceErrors, source: { name: workbook.name, sha256: workbook.sha256, sheet: sheet.name, row: index, cellsJson: JSON.stringify(sourceCells) } })
  }
  return { kind, mapping, headerRow, rows, columns: [...new Set(Object.keys(sheet.cells).map(a => a.replace(/\d/g, '')))], sheetName }
}
