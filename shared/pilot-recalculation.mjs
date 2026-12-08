// Independent interpretation of company punch marks. No calculated Excel cell is read.
const DAY = 86400000
const cellSeconds = cell => typeof cell?.value === 'number' && Number.isFinite(cell.value) && cell.value >= 0 && cell.value < 1
  ? Math.round(cell.value * 86400) : null
const clock = second => {
  if (second === null) return null
  const hh = String(Math.floor(second / 3600)).padStart(2, '0')
  const mm = String(Math.floor((second % 3600) / 60)).padStart(2, '0')
  const ss = second % 60
  return ss ? `${hh}:${mm}:${String(ss).padStart(2, '0')}` : `${hh}:${mm}`
}
const overlap = (a, b, c, d) => Math.max(0, Math.min(b, d) - Math.max(a, c))
const isoDate = serial => new Date(Date.UTC(1899, 11, 30) + Math.round(serial) * DAY).toISOString().slice(0, 10)
const dateUtc = date => Date.parse(`${date}T12:00:00Z`)
const plusDays = (date, days) => new Date(dateUtc(date) + days * DAY).toISOString().slice(0, 10)
const mondayOf = date => plusDays(date, -((new Date(dateUtc(date)).getUTCDay() + 6) % 7))
const nextMonday = date => plusDays(date, (8 - new Date(dateUtc(date)).getUTCDay()) % 7)

function easter(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k + 7) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = (h + l - 7 * m + 114) % 31 + 1
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** Ley 51 de 1983: fixed, transferred, Holy Week and transferred Easter holidays. */
export function colombianHolidays(year) {
  const fixed = ['01-01', '05-01', '07-20', '08-07', '12-08', '12-25']
  const transferred = ['01-06', '03-19', '06-29', '08-15', '10-12', '11-01', '11-11']
  const sunday = easter(year)
  return new Set([
    ...fixed.map(date => `${year}-${date}`),
    ...transferred.map(date => nextMonday(`${year}-${date}`)),
    plusDays(sunday, -3), plusDays(sunday, -2),
    nextMonday(plusDays(sunday, 39)),
    nextMonday(plusDays(sunday, 60)),
    nextMonday(plusDays(sunday, 68)),
  ])
}

export function legalRuleAt(date, policies = []) {
  const weeklyLimitMinutes = date >= '2026-07-15' ? 42 * 60 : date >= '2025-07-15' ? 44 * 60 : date >= '2024-07-15' ? 46 * 60 : date >= '2023-07-15' ? 47 * 60 : 48 * 60
  const result = { weeklyLimitMinutes, nightFromMinute: date >= '2025-12-25' ? 19 * 60 : 21 * 60, nightToMinute: 6 * 60, restSurchargePercent: date >= '2027-07-01' ? 100 : date >= '2026-07-01' ? 90 : date >= '2025-07-01' ? 80 : 75, ruleVersionIds: [] }
  for (const policy of policies.filter(p => p.key === 'enginePolicy' && p.state === 'Aprobada' && p.validFrom <= date).sort((a, b) => a.validFrom.localeCompare(b.validFrom) || String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? '')))) {
    for (const [field, target] of [['nightStartHour', 'nightFromMinute'], ['nightEndHour', 'nightToMinute']]) if (Number.isFinite(policy.value?.[field]) && policy.value[field] !== policy.previousValue?.[field]) { result[target] = policy.value[field] * 60; result.ruleVersionIds.push(policy.id) }
  }
  return result
}

const officeBlocks = weekday => weekday >= 1 && weekday <= 5
  ? [[8 * 3600, 12 * 3600], [13 * 3600, 18 * 3600]]
  : weekday === 6 ? [[8 * 3600, 12 * 3600], [13 * 3600, 16 * 3600]] : []

export function buildRecalculatedCase(input) {
  const source = input.sources.find(item => item.format === '.xlsx')
  if (!source) throw new Error('Falta el Excel de marcaciones')
  const holidaysByYear = new Map()
  const days = []
  for (const sheet of input.sheets.filter(item => item.sourceId === source.id)) {
    for (const [address, dateCell] of Object.entries(sheet.cells)) {
      if (!/^A\d+$/.test(address) || typeof dateCell.value !== 'number' || dateCell.value < 40000 || dateCell.value > 60000) continue
      const row = address.slice(1)
      const value = col => cellSeconds(sheet.cells[`${col}${row}`])
      const raw = { E: value('E'), F: value('F'), H: value('H'), I: value('I') }
      if (Object.values(raw).every(second => second === null || second === 0)) continue
      const date = isoDate(dateCell.value)
      const weekday = new Date(dateUtc(date)).getUTCDay()
      const legal = legalRuleAt(date)
      const year = Number(date.slice(0, 4))
      if (!holidaysByYear.has(year)) holidaysByYear.set(year, colombianHolidays(year))
      const holiday = holidaysByYear.get(year).has(date)
      const sunday = weekday === 0
      const flags = []
      const firstIsPlaceholder = raw.E === 0 && raw.F === 0 && (raw.H !== null || raw.I !== null)
      const firstIsAbsent = raw.E === null && raw.F === null || firstIsPlaceholder
      const secondIsAbsent = raw.H === 0 && raw.I === 0 || raw.H === null && raw.I === null
      const singleDirect = raw.E !== null && raw.F === null && raw.H === null && raw.I !== null
      const pairs = singleDirect ? [['E', 'I']] : firstIsAbsent ? [['H', 'I']] : [['E', 'F'], ['H', 'I']]
      const blocks = []
      let incomplete = false
      for (const [startKey, endKey] of pairs) {
        const start = raw[startKey], end = raw[endKey]
        if (start === null && end === null) continue
        if (start === null || end === null || end < start) { incomplete = true; continue }
        if (end > start) blocks.push({ from: clock(start), to: clock(end), startMinute: Math.floor(start / 60), endMinute: Math.ceil(end / 60), minutes: Math.round((end - start) / 60), startSecond: start, endSecond: end, seconds: end - start })
      }
      if (incomplete) flags.push('Marcación incompleta')
      const markedBlockSeconds = blocks.reduce((sum, block) => sum + block.seconds, 0)
      const markedBlockMinutes = Math.round(markedBlockSeconds / 60)
      let pauseSeconds = null
      if (!firstIsAbsent && !secondIsAbsent && raw.F !== null && raw.H !== null && raw.H >= raw.F) pauseSeconds = raw.H - raw.F
      if (!firstIsAbsent && !secondIsAbsent && raw.F !== null && raw.H !== null && raw.H < raw.F) flags.push('Orden de almuerzo por revisar')
      const pauseMinutes = pauseSeconds === null ? null : Math.round(pauseSeconds / 60)
      const missingPause = markedBlockSeconds > 360 * 60 && (blocks.length < 2 || pauseSeconds === 0)
      if (missingPause) flags.push('Revisar almuerzo')
      if (raw.I !== null && raw.I >= 86340) flags.push('Salida 23:59: continuidad por verificar')
      const workedSeconds = incomplete || missingPause || flags.includes('Orden de almuerzo por revisar') ? null : markedBlockSeconds
      const workedMinutes = workedSeconds === null ? null : Math.round(workedSeconds / 60)
      let nightSeconds = 0, restSeconds = 0, officeOutsideSeconds = 0
      const nightFrom = legal.nightFromMinute * 60, nightTo = legal.nightToMinute * 60
      const windows = officeBlocks(weekday)
      for (const block of blocks) {
        nightSeconds += overlap(block.startSecond, block.endSecond, 0, nightTo) + overlap(block.startSecond, block.endSecond, nightFrom, 86400)
        if (sunday || holiday) restSeconds += block.seconds
        const inside = windows.reduce((sum, [from, to]) => sum + overlap(block.startSecond, block.endSecond, from, to), 0)
        officeOutsideSeconds += block.seconds - inside
      }
      const nightMinutes = Math.round(nightSeconds / 60), restMinutes = Math.round(restSeconds / 60), officeOutsideMinutes = Math.round(officeOutsideSeconds / 60)
      days.push({
        id: `${source.id}-${sheet.name}-${row}-recalculated`, date, month: date.slice(0, 7), week: mondayOf(date),
        dayType: holiday ? 'Festivo' : sunday ? 'Dominical' : weekday === 6 ? 'Sábado' : 'Ordinario',
        sheet: sheet.name, sourceId: source.id, sourceRef: `${sheet.name}!A${row}:I${row}`,
        hasPunch: true, arrival: clock(raw.E), lunchOut: clock(raw.F), lunchIn: clock(raw.H), departure: clock(raw.I),
        blocks, markedBlockMinutes, markedBlockSeconds, workedMinutes, workedSeconds, pauseMinutes, pauseSeconds,
        officeOutsideMinutes: workedMinutes === null ? null : officeOutsideMinutes,
        officeOutsideSeconds: workedSeconds === null ? null : officeOutsideSeconds,
        nightMinutes: workedMinutes === null ? null : nightMinutes,
        nightSeconds: workedSeconds === null ? null : nightSeconds,
        restMinutes: workedMinutes === null ? null : restMinutes,
        restSeconds: workedSeconds === null ? null : restSeconds,
        dailyAboveEightMinutes: workedMinutes === null ? null : Math.max(0, workedMinutes - 8 * 60),
        weeklyExcessMinutes: null,
        weeklyExcessSeconds: null,
        legal: { ...legal, sunday, holiday }, flags,
      })
    }
  }
  days.sort((a, b) => a.date.localeCompare(b.date) || a.sourceRef.localeCompare(b.sourceRef))
  const weeks = new Map()
  for (const day of days) weeks.set(day.week, [...(weeks.get(day.week) ?? []), day])
  for (const weekDays of weeks.values()) {
    if (weekDays.some(day => day.workedMinutes === null)) continue
    let elapsed = 0
    for (const day of weekDays) {
      const limit = day.legal.weeklyLimitMinutes * 60
      day.weeklyExcessSeconds = Math.max(0, elapsed + day.workedSeconds - limit) - Math.max(0, elapsed - limit)
      day.weeklyExcessMinutes = Math.round(day.weeklyExcessSeconds / 60)
      elapsed += day.workedSeconds
    }
  }
  return {
    name: `${input.name ?? 'Persona del control'} · recálculo de marcaciones`,
    sources: [source], days, argumentsFromSource: [],
    payroll: { salaryCop: null, paidCop: null }, importedAt: new Date().toISOString(),
    method: 'punch-recalculation-v2',
  }
}
