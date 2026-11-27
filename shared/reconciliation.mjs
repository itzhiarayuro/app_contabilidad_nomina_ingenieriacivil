const MONTHS = { ENERO: 1, FEBRERO: 2, MARZO: 3, ABRIL: 4, MAYO: 5, JUNIO: 6, JULIO: 7, AGOSTO: 8, SEPTIEMBRE: 9, OCTUBRE: 10, NOVIEMBRE: 11, DICIEMBRE: 12 }
const value = cell => cell?.value
const minutes = cell => typeof value(cell) === 'number' && Number.isFinite(value(cell)) ? Math.round(value(cell) * 1440) : null
const clockTime = total => total === null ? null : `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
const iso = (year, month, day) => `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
const formulasFor = (cells, row) => Object.fromEntries(Object.entries(cells).filter(([address, cell]) => address.match(/\d+$/)?.[0] === String(row) && cell.formula).map(([address, cell]) => [address, cell.formula]))

function controlDays(control) {
  const result = []
  for (const sheet of control.sheets ?? []) {
    const year = Number(value(sheet.cells.B7))
    const monthName = String(value(sheet.cells.C9) ?? sheet.name).trim().toUpperCase()
    const month = MONTHS[monthName]
    if (!Number.isInteger(year) || !month) continue
    const rows = [...new Set(Object.keys(sheet.cells).map(address => Number(address.match(/\d+$/)?.[0])).filter(Number.isInteger))]
    for (const row of rows) {
      const day = Number(value(sheet.cells[`B${row}`]))
      if (!Number.isInteger(day) || day < 1 || day > 31) continue
      const get = column => sheet.cells[`${column}${row}`]
      const punches = ['D', 'E', 'G', 'H'].map(column => minutes(get(column)))
      const hasPunch = punches.some(item => item !== null && item !== 0)
      const type = String(value(get('C')) ?? '').trim().toUpperCase()
      if (!hasPunch && !type) continue
      const workedMinutes = minutes(get('J'))
      const components = ['L', 'M', 'N', 'O'].map(column => minutes(get(column))).filter(item => item !== null)
      const excelExtraMinutes = components.length ? components.reduce((sum, item) => sum + Math.max(0, item), 0) : null
      const flags = []
      if (hasPunch && punches.filter(item => item !== null && item !== 0).length < 2) flags.push('Control con marcación incompleta')
      if (type === 'C') flags.push('Día marcado como compensatorio en el control')
      result.push({
        id: `${sheet.sourceId}-${sheet.name}-${row}`, date: iso(year, month, day), month: iso(year, month, 1).slice(0, 7), hasPunch,
        sourceId: sheet.sourceId, sourceRef: `${sheet.name}!B${row}:O${row}`, dayType: type || 'Sin clasificar',
        arrival: clockTime(punches[0]), lunchOut: clockTime(punches[1]), lunchIn: clockTime(punches[2]), departure: clockTime(punches[3]),
        workedMinutes, allowanceMinutes: null, excelExtraMinutes, referenceExtraMinutes: null, differenceMinutes: null,
        flags, formulas: formulasFor(sheet.cells, row), clockPunches: [], evidence: [], classification: type === 'C' ? 'Compensatorio' : 'Control',
      })
    }
  }
  return result
}

function clockByDate(clock) {
  const result = new Map()
  for (const sheet of clock.sheets ?? []) for (const [address, cell] of Object.entries(sheet.cells)) {
    if (!/^C\d+$/.test(address) || typeof value(cell) !== 'string') continue
    const match = value(cell).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2}):(\d{2})/)
    if (!match) continue
    const row = address.slice(1), date = iso(Number(match[3]), Number(match[2]), Number(match[1]))
    const item = { time: `${String(match[4]).padStart(2, '0')}:${match[5]}:${match[6]}`, state: String(value(sheet.cells[`D${row}`]) ?? 'Sin estado'), sourceId: sheet.sourceId, sourceRef: `${sheet.name}!C${row}:D${row}` }
    result.set(date, [...(result.get(date) ?? []), item].sort((a, b) => a.time.localeCompare(b.time)))
  }
  return result
}

const timeMinutes = text => text ? Number(text.slice(0, 2)) * 60 + Number(text.slice(3, 5)) : null

/** Reconciles evidence. It does not recognize overtime or offset compensation automatically. */
export function buildReconciledCase({ control, clock, scans = [] }) {
  const controlRows = controlDays(control)
  const clockRows = clockByDate(clock)
  const byDate = new Map(controlRows.map(day => [day.date, day]))
  for (const [date, punches] of clockRows) {
    const day = byDate.get(date) ?? {
      id: `${punches[0].sourceId}-${date}`, date, month: date.slice(0, 7), hasPunch: false, sourceId: punches[0].sourceId, sourceRef: punches.map(item => item.sourceRef).join(', '), dayType: 'Sin fila de control',
      arrival: null, lunchOut: null, lunchIn: null, departure: null, workedMinutes: null, allowanceMinutes: null, excelExtraMinutes: null, referenceExtraMinutes: null, differenceMinutes: null, flags: ['Huellero sin fila equivalente en el control'], formulas: {}, clockPunches: [], evidence: [], classification: 'Pendiente',
    }
    day.clockPunches = punches
    if (day.hasPunch) {
      const first = timeMinutes(punches[0]?.time), last = timeMinutes(punches.at(-1)?.time), arrival = timeMinutes(day.arrival), departure = timeMinutes(day.departure)
      if (first !== null && arrival !== null && Math.abs(first - arrival) > 15) day.flags.push('Entrada difiere más de 15 min entre huellero y control')
      if (last !== null && departure !== null && Math.abs(last - departure) > 15) day.flags.push('Salida difiere más de 15 min entre huellero y control')
    }
    byDate.set(date, day)
  }
  for (const day of byDate.values()) {
    if (day.hasPunch && !day.clockPunches.length) day.flags.push('Control sin marcación del huellero para la fecha')
    const scanSources = scans.filter(source => source.months?.includes(day.month))
    day.evidence = [
      ...(controlRows.some(row => row.id === day.id) ? [{ kind: 'CONTROL_EXCEL', sourceId: day.sourceId, reference: day.sourceRef, certainty: 'Observada' }] : []),
      ...day.clockPunches.map(item => ({ kind: 'HUELLERO', sourceId: item.sourceId, reference: item.sourceRef, certainty: 'Observada' })),
      ...scanSources.map(source => ({ kind: 'PLANILLA_ESCANEADA', sourceId: source.id, reference: source.pageByMonth?.[day.month] ? `página ${source.pageByMonth[day.month]}` : 'mes incluido; fila pendiente de transcripción validada', certainty: 'Pendiente' })),
    ]
    day.flags = [...new Set(day.flags)]
  }
  const sources = [...(control.sources ?? []), ...(clock.sources ?? []), ...scans]
  const firstSheet = control.sheets?.[0]?.cells ?? {}
  const name = [value(firstSheet.C3), value(firstSheet.D3)].find(item => typeof item === 'string' && item.trim()) ?? value(clock.sheets?.[0]?.cells?.B2) ?? 'Persona por identificar'
  const compensatoryEntries = [...byDate.values()].filter(day => day.dayType === 'C').map(day => ({ id: `comp-${day.id}`, date: day.date, minutes: null, movement: 'Por determinar', reason: 'Marcado C en el control de horas', sourceId: day.sourceId, sourceRef: day.sourceRef, state: 'Pendiente de cuantificar' }))
  return { id: '', name, sources, days: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)), compensatoryEntries, payroll: { salaryCop: null, paidCop: null }, importedAt: new Date().toISOString(), method: 'multi-source-reconciliation-v1' }
}
