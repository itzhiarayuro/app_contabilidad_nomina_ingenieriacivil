import { buildRecalculatedCase, colombianHolidays, legalRuleAt } from './pilot-recalculation.mjs'

export const toSeconds = value => {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'number' && value >= 0 && value < 1) return Math.round(value * 86400)
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$|^24:00(?::00)?$/.test(String(value))) throw new Error('Hora inválida; usa HH:MM o HH:MM:SS')
  const [h, m, s = 0] = String(value).split(':').map(Number)
  return h * 3600 + m * 60 + s
}
export const toMinutes = value => {
  const seconds = toSeconds(value)
  return seconds === null ? null : Math.round(seconds / 60)
}
const serial = date => (Date.parse(`${date}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86400000
const overlap = (a, b, c, d) => Math.max(0, Math.min(b, d) - Math.max(a, c))
const addDays = (date, count) => new Date(Date.parse(`${date}T12:00:00Z`) + count * 86400000).toISOString().slice(0, 10)
const mondayOf = date => addDays(date, -((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7))
// Contract corrections replace their entity; separate amendments retain their own effective dates.
const currentVersions = rows => [...Map.groupBy(rows, row => row.entityId ?? row.id ?? row).values()].map(versions => versions.sort((a, b) => (b.revision ?? 0) - (a.revision ?? 0) || String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')))[0])

/** Chronological minute classification shared by live and imported work. */
export function classifyWorkMinutes(segments, schedule = { dailyMinutes: 480 }, weekStartsOn = 1) {
  const weeks = new Map(), days = new Map()
  return segments.map(segment => {
    const epoch = Date.parse(`${segment.date}T12:00:00Z`)
    const start = new Date(epoch - ((new Date(epoch).getUTCDay() - weekStartsOn + 7) % 7) * 86400000).toISOString().slice(0, 10)
    const daily = days.get(segment.date) ?? 0
    const ordinary = weeks.get(start) ?? 0
    const weeklyLimit = Math.min(schedule.weeklyMinutes ?? Infinity, legalRuleAt(segment.date, schedule.policies).weeklyLimitMinutes)
    const dailyLimit = schedule.weeklyOnly ? Infinity : (schedule.dailyMinutesByDate?.[segment.date] ?? schedule.dailyMinutes ?? 480)
    const extra = daily >= dailyLimit || ordinary >= weeklyLimit
    days.set(segment.date, daily + 1)
    if (!extra) weeks.set(start, ordinary + 1)
    return { ...segment, extra }
  })
}

/** One projection for original and corrected imported marks. Never changes source marks. */
export function recalculateDays(input, policy = {}) {
  const punchRows = [], cells = {}
  input.forEach((day, index) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day.date) || !Number.isFinite(serial(day.date)) || new Date(`${day.date}T00:00:00Z`).toISOString().slice(0, 10) !== day.date) throw new Error('Fecha inválida')
    const hasMark = ['arrival', 'lunchOut', 'lunchIn', 'departure'].some(key => toSeconds(day[key]) !== null && toSeconds(day[key]) !== 0)
    if (!hasMark && day.leaveType) return
    const row = punchRows.length + 7
    punchRows.push({ index, row })
    cells[`A${row}`] = { value: serial(day.date) }
    for (const [col, key] of [['E', 'arrival'], ['F', 'lunchOut'], ['H', 'lunchIn'], ['I', 'departure']]) {
      const s = toSeconds(day[key])
      cells[`${col}${row}`] = { value: s === null ? null : Math.min(s, 86399) / 86400 }
    }
  })
  const projected = punchRows.length ? buildRecalculatedCase({ name: '', sources: [{ id: 'projection', format: '.xlsx' }], sheets: [{ name: 'hours', sourceId: 'projection', cells }] }).days : []
  const byIndex = new Map(punchRows.map(item => [item.row, item.index]))
  const holidaysByYear = new Map()
  const holidaySet = year => {
    if (!holidaysByYear.has(year)) holidaysByYear.set(year, colombianHolidays(year))
    return holidaysByYear.get(year)
  }
  const emptyBuckets = () => ({
    ordinaryDaySeconds: null, ordinaryDayMinutes: null,
    ordinaryNightSeconds: null, ordinaryNightMinutes: null,
    extraDaySeconds: null, extraDayMinutes: null,
    extraNightSeconds: null, extraNightMinutes: null,
    restOrdinaryDaySeconds: null, restOrdinaryDayMinutes: null,
    restOrdinaryNightSeconds: null, restOrdinaryNightMinutes: null,
    restExtraDaySeconds: null, restExtraDayMinutes: null,
    restExtraNightSeconds: null, restExtraNightMinutes: null,
    proposedExtraSeconds: null, proposedExtraMinutes: null,
    weeklyExcessSeconds: null, weeklyExcessMinutes: null,
  })
  const projectedByInput = new Map(projected.map(row => [byIndex.get(Number(row.sourceRef.match(/A(\d+)/)[1])), row]))
  const days = input.map((original, index) => {
    const row = projectedByInput.get(index)
    const weekday = new Date(`${original.date}T12:00:00Z`).getUTCDay()
    const holiday = holidaySet(Number(original.date.slice(0, 4))).has(original.date)
    const sunday = weekday === 0
    const legal = { ...(row?.legal ?? {}), ...legalRuleAt(original.date, policy.policies), sunday, holiday }
    if (!row) {
      const leaveMinutes = original.leaveType === 'paid' ? (original.leaveMinutes ?? 480) : 0
      return {
        ...original,
        month: original.month ?? original.date.slice(0, 7),
        week: original.week ?? mondayOf(original.date),
        dayType: original.leaveType === 'paid' ? 'Permiso remunerado' : 'Permiso no remunerado',
        arrival: null, lunchOut: null, lunchIn: null, departure: null,
        blocks: [], markedBlockMinutes: 0, markedBlockSeconds: 0,
        workedMinutes: 0, workedSeconds: 0, pauseMinutes: null, pauseSeconds: null,
        officeOutsideMinutes: 0, officeOutsideSeconds: 0,
        nightMinutes: 0, nightSeconds: 0, restMinutes: 0, restSeconds: 0,
        dailyAboveEightMinutes: 0, leaveMinutes, leaveSeconds: leaveMinutes * 60,
        legal, flags: [],
        ...emptyBuckets(),
      }
    }
    const result = { ...original, ...row, id: original.id, sourceRef: original.sourceRef ?? row.sourceRef, sourceId: original.sourceId ?? null, flags: row.flags.filter(flag => !flag.startsWith('Salida 23:59')) }
    result.legal = legal
    const closes = original.departure === '23:59' || original.departure === '23:59:00' || original.departure === '24:00' || original.departure === '24:00:00'
    result.calculatedDeparture = closes ? '24:00' : original.departure ?? null
    if (closes && result.blocks.length) {
      const block = result.blocks.at(-1)
      const delta = 86400 - block.endSecond
      block.endSecond = 86400; block.endMinute = 1440; block.seconds += delta; block.minutes = Math.round(block.seconds / 60); block.to = '24:00'
      result.markedBlockSeconds += delta
      result.markedBlockMinutes = Math.round(result.markedBlockSeconds / 60)
      for (const [secKey, minKey] of [['workedSeconds', 'workedMinutes'], ['nightSeconds', 'nightMinutes'], ['officeOutsideSeconds', 'officeOutsideMinutes']]) {
        if (result[secKey] !== null) { result[secKey] += delta; result[minKey] = Math.round(result[secKey] / 60) }
      }
      if (result.restSeconds !== null && (sunday || holiday)) { result.restSeconds += delta; result.restMinutes = Math.round(result.restSeconds / 60) }
    }
    if (result.markedBlockSeconds > 360 * 60 && (result.blocks.length < 2 || result.pauseSeconds === 0)) {
      if (!result.flags.includes('Revisar almuerzo')) result.flags.push('Revisar almuerzo')
      for (const key of ['workedMinutes', 'workedSeconds', 'nightMinutes', 'nightSeconds', 'restMinutes', 'restSeconds', 'officeOutsideMinutes', 'officeOutsideSeconds']) result[key] = null
    }
    const nightFrom = result.legal.nightFromMinute * 60, nightTo = result.legal.nightToMinute * 60
    if (result.workedSeconds !== null) {
      result.nightSeconds = result.blocks.reduce((sum, block) => sum + overlap(block.startSecond, block.endSecond, 0, nightTo) + overlap(block.startSecond, block.endSecond, nightFrom, 86400), 0)
      result.nightMinutes = Math.round(result.nightSeconds / 60)
    }
    result.arrival = original.arrival ?? null; result.lunchOut = original.lunchOut ?? null
    result.lunchIn = original.lunchIn ?? null; result.departure = original.departure ?? null
    result.dailyAboveEightMinutes = result.workedSeconds === null ? null : Math.max(0, Math.round((result.workedSeconds - 480 * 60) / 60))
    const leaveMinutes = original.leaveType === 'paid' ? (original.leaveMinutes ?? 480) : 0
    result.leaveMinutes = leaveMinutes; result.leaveSeconds = leaveMinutes * 60
    const configured = policy.windowsByDate?.[result.date]
    if (configured && result.workedSeconds !== null) {
      const windows = configured.blocks.map(([from, to]) => [toSeconds(from), toSeconds(to)])
      const inside = result.blocks.reduce((sum, block) => sum + windows.reduce((s, [from, to]) => s + overlap(block.startSecond, block.endSecond, from, to), 0), 0)
      result.officeOutsideSeconds = result.workedSeconds - inside
      result.officeOutsideMinutes = Math.round(result.officeOutsideSeconds / 60)
      result.scheduleVersionId = configured.versionId
    }
    result.calculationVersion = 'work-seconds-schedule-rest-total-2026-12-07'
    return { ...result, ...emptyBuckets() }
  }).sort((a, b) => a.date.localeCompare(b.date))
  for (let i = 1; i < days.length; i++) {
    const previous = days[i - 1], current = days[i]
    const nextDate = addDays(previous.date, 1)
    if (current.date !== nextDate || !String(previous.departure ?? '').startsWith('23:59') || !String(current.arrival ?? '').startsWith('00:00') || String(current.lunchOut ?? '').startsWith('00:00') || (current.lunchOut && current.lunchIn)) continue
    for (const day of [previous, current]) {
      day.flags.push('Continuidad de turno pendiente')
      for (const key of ['workedMinutes', 'workedSeconds', 'nightMinutes', 'nightSeconds', 'restMinutes', 'restSeconds', 'officeOutsideMinutes', 'officeOutsideSeconds', 'dailyAboveEightMinutes']) day[key] = null
    }
  }
  const weeks = Map.groupBy(days, row => row.week)
  for (const [weekStart, week] of weeks.entries()) {
    if (week.some(row => row.workedSeconds === null)) continue
    let holidayCreditSeconds = 0
    if (policy.weeklyOnly) {
      for (let offset = 0; offset < 5; offset++) {
        const d = addDays(weekStart, offset)
        if (!holidaySet(Number(d.slice(0, 4))).has(d)) continue
        const found = week.find(r => r.date === d)
        holidayCreditSeconds += Math.max(0, 8 * 3600 - (found?.workedSeconds ?? 0) - (found?.leaveSeconds ?? 0))
      }
    }
    const paidLeaveTotal = week.reduce((sum, r) => sum + (r.leaveSeconds ?? 0), 0)
    let ordinaryElapsed = holidayCreditSeconds + paidLeaveTotal
    let allSeconds = holidayCreditSeconds + paidLeaveTotal
    if (policy.weeklyOnly) {
      const weekdayHolidays = new Set()
      for (let offset = 0; offset < 5; offset++) {
        const d = addDays(weekStart, offset)
        if (holidaySet(Number(d.slice(0, 4))).has(d)) weekdayHolidays.add(d)
      }
      let reservedHolidaySeconds = 0
      for (const d of weekdayHolidays) {
        const found = week.find(r => r.date === d)
        const workedOrLeave = (found?.workedSeconds ?? 0) + (found?.leaveSeconds ?? 0)
        reservedHolidaySeconds += 8 * 3600
        holidayCreditSeconds += Math.max(0, 8 * 3600 - workedOrLeave)
      }
      const totalAccountedSeconds = holidayCreditSeconds + paidLeaveTotal + week.reduce((sum, r) => sum + r.workedSeconds, 0)
      const spanFor = row => {
        if (row.legal.sunday || row.legal.holiday) return null
        const configured = policy.windowsByDate?.[row.date]?.blocks
        if (configured?.length) return [toSeconds(configured[0][0]), toSeconds(configured.at(-1)[1])]
        const weekday = new Date(`${row.date}T12:00:00Z`).getUTCDay()
        if (weekday >= 1 && weekday <= 5) return [8 * 3600, 18 * 3600]
        if (weekday === 6) return [8 * 3600, 16 * 3600]
        return null
      }
      const perRow = week.map(row => {
        const limitSec = Math.min((policy.weeklyMinutes ?? Infinity) * 60, row.legal.weeklyLimitMinutes * 60)
        row.weeklyExcessSeconds = Math.max(0, allSeconds + row.workedSeconds - row.legal.weeklyLimitMinutes * 60) - Math.max(0, allSeconds - row.legal.weeklyLimitMinutes * 60)
        row.weeklyExcessMinutes = Math.round(row.weeklyExcessSeconds / 60)
        allSeconds += row.workedSeconds
        const span = spanFor(row)
        const nightFrom = row.legal.nightFromMinute * 60, nightTo = row.legal.nightToMinute * 60
        const splits = [...new Set([0, nightTo, nightFrom, ...(span ?? []), 86400])].sort((a, b) => a - b)
        const parts = []
        for (const block of row.blocks) {
          for (let i = 0; i < splits.length - 1; i++) {
            const a = Math.max(block.startSecond, splits[i]), b = Math.min(block.endSecond, splits[i + 1])
            if (b <= a) continue
            parts.push({ len: b - a, night: a < nightTo || a >= nightFrom, inSchedule: Boolean(span && a >= span[0] && b <= span[1]) })
          }
        }
        return { row, limitSec, rest: row.legal.sunday || row.legal.holiday, parts, buckets: { ordDay: 0, ordNight: 0, extDay: 0, extNight: 0, restOrdDay: 0, restOrdNight: 0, restExtDay: 0, restExtNight: 0 } }
      })
      // Domingos y festivos: hasta 8 h de jornada ordinaria en descanso obligatorio; el excedente es extra dom/fest solo si la semana supera 44 h / 42 h.
      for (const entry of perRow) {
        if (!entry.rest) continue
        const weekMeetsLimit = totalAccountedSeconds > entry.limitSec
        let restOrdRemaining = weekMeetsLimit ? 8 * 3600 : Infinity
        for (const part of entry.parts) {
          const ordLen = Math.min(part.len, restOrdRemaining)
          const extLen = part.len - ordLen
          if (Number.isFinite(restOrdRemaining)) restOrdRemaining -= ordLen
          if (ordLen > 0) { if (part.night) entry.buckets.restOrdNight += ordLen; else entry.buckets.restOrdDay += ordLen }
          if (extLen > 0) { if (part.night) entry.buckets.restExtNight += extLen; else entry.buckets.restExtDay += extLen }
        }
      }
      // Los días hábiles L-S llenan primero el cupo semanal restante (descontando festivos hábiles y permisos remunerados) dentro del horario habitual.
      ordinaryElapsed = reservedHolidaySeconds + paidLeaveTotal
      const allocate = (matchSchedule) => {
        for (const entry of perRow) {
          if (entry.rest) continue
          const weekMeetsLimit = totalAccountedSeconds > entry.limitSec
          for (const part of entry.parts) {
            if (part.inSchedule !== matchSchedule) continue
            const ordLen = weekMeetsLimit ? Math.min(part.len, Math.max(0, entry.limitSec - ordinaryElapsed)) : part.len
            const extLen = part.len - ordLen
            ordinaryElapsed += ordLen
            if (ordLen > 0) { if (part.night) entry.buckets.ordNight += ordLen; else entry.buckets.ordDay += ordLen }
            if (extLen > 0) { if (part.night) entry.buckets.extNight += extLen; else entry.buckets.extDay += extLen }
          }
        }
      }
      allocate(true)
      allocate(false)
      for (const { row, buckets } of perRow) {
        const totalExtraSec = buckets.extDay + buckets.extNight + buckets.restOrdDay + buckets.restOrdNight + buckets.restExtDay + buckets.restExtNight
        Object.assign(row, {
          ordinaryDaySeconds: buckets.ordDay, ordinaryDayMinutes: Math.round(buckets.ordDay / 60),
          ordinaryNightSeconds: buckets.ordNight, ordinaryNightMinutes: Math.round(buckets.ordNight / 60),
          extraDaySeconds: buckets.extDay, extraDayMinutes: Math.round(buckets.extDay / 60),
          extraNightSeconds: buckets.extNight, extraNightMinutes: Math.round(buckets.extNight / 60),
          restOrdinaryDaySeconds: buckets.restOrdDay, restOrdinaryDayMinutes: Math.round(buckets.restOrdDay / 60),
          restOrdinaryNightSeconds: buckets.restOrdNight, restOrdinaryNightMinutes: Math.round(buckets.restOrdNight / 60),
          restExtraDaySeconds: buckets.restExtDay, restExtraDayMinutes: Math.round(buckets.restExtDay / 60),
          restExtraNightSeconds: buckets.restExtNight, restExtraNightMinutes: Math.round(buckets.restExtNight / 60),
          proposedExtraSeconds: totalExtraSec, proposedExtraMinutes: Math.round(totalExtraSec / 60),
          dailyLimitMinutes: null,
        })
      }
      continue
    }
    for (const row of week) {
      const limitSec = row.legal.weeklyLimitMinutes * 60
      row.weeklyExcessSeconds = Math.max(0, allSeconds + row.workedSeconds - limitSec) - Math.max(0, allSeconds - limitSec)
      row.weeklyExcessMinutes = Math.round(row.weeklyExcessSeconds / 60)
      allSeconds += row.workedSeconds
      const weeklyLimit = Math.min((policy.weeklyMinutes ?? Infinity) * 60, limitSec)
      const dailyLimit = (policy.dailyMinutesByDate?.[row.date] ?? policy.dailyMinutes ?? 480) * 60
      const nightFrom = row.legal.nightFromMinute * 60, nightTo = row.legal.nightToMinute * 60
      const rest = row.legal.sunday || row.legal.holiday
      let dayElapsed = 0
      const buckets = { ordDay: 0, ordNight: 0, extDay: 0, extNight: 0, restOrdDay: 0, restOrdNight: 0, restExtDay: 0, restExtNight: 0 }
      const splits = [...new Set([0, nightTo, nightFrom, 86400])].sort((a, b) => a - b)
      for (const block of row.blocks) {
        for (let i = 0; i < splits.length - 1; i++) {
          const a = Math.max(block.startSecond, splits[i]), b = Math.min(block.endSecond, splits[i + 1])
          if (b <= a) continue
          const night = a < nightTo || a >= nightFrom
          const ordLen = Math.min(b - a, Math.max(0, dailyLimit - dayElapsed), Math.max(0, weeklyLimit - ordinaryElapsed))
          const extLen = (b - a) - ordLen
          if (ordLen > 0) {
            dayElapsed += ordLen
            ordinaryElapsed += ordLen
            if (rest) { if (night) buckets.restOrdNight += ordLen; else buckets.restOrdDay += ordLen }
            else { if (night) buckets.ordNight += ordLen; else buckets.ordDay += ordLen }
          }
          if (extLen > 0) {
            dayElapsed += extLen
            if (rest) { if (night) buckets.restExtNight += extLen; else buckets.restExtDay += extLen }
            else { if (night) buckets.extNight += extLen; else buckets.extDay += extLen }
          }
        }
      }
      const totalExtraSec = buckets.extDay + buckets.extNight + buckets.restExtDay + buckets.restExtNight
      Object.assign(row, {
        ordinaryDaySeconds: buckets.ordDay, ordinaryDayMinutes: Math.round(buckets.ordDay / 60),
        ordinaryNightSeconds: buckets.ordNight, ordinaryNightMinutes: Math.round(buckets.ordNight / 60),
        extraDaySeconds: buckets.extDay, extraDayMinutes: Math.round(buckets.extDay / 60),
        extraNightSeconds: buckets.extNight, extraNightMinutes: Math.round(buckets.extNight / 60),
        restOrdinaryDaySeconds: buckets.restOrdDay, restOrdinaryDayMinutes: Math.round(buckets.restOrdDay / 60),
        restOrdinaryNightSeconds: buckets.restOrdNight, restOrdinaryNightMinutes: Math.round(buckets.restOrdNight / 60),
        restExtraDaySeconds: buckets.restExtDay, restExtraDayMinutes: Math.round(buckets.restExtDay / 60),
        restExtraNightSeconds: buckets.restExtNight, restExtraNightMinutes: Math.round(buckets.restExtNight / 60),
        proposedExtraSeconds: totalExtraSec, proposedExtraMinutes: Math.round(totalExtraSec / 60),
        dailyLimitMinutes: Math.round(dailyLimit / 60),
      })
    }
  }
  return days
}

export function settlementComparison(input, rules = {}) {
  const { salaryCop, transportCop = 0, days, previous = {} } = input
  if (![salaryCop, transportCop, days].every(Number.isFinite) || salaryCop < 0 || transportCop < 0 || days <= 0) throw new Error('Completa salario, auxilio y días de liquidación')
  const yearDays = rules.yearDays ?? 360, vacationDivisor = rules.vacationDivisor ?? 720, interest = rules.interestPercent ?? 12
  const base = salaryCop + transportCop
  const severance = Math.round(base * days / yearDays)
  const concepts = [
    ['cesantias', 'Cesantías', severance, `${base} × ${days} / ${yearDays}`],
    ['intereses', 'Intereses de cesantías', Math.round(severance * days * interest / 100 / yearDays), `${severance} × ${days} × ${interest}% / ${yearDays}`],
    ['prima', 'Prima', Math.round(base * days / yearDays), `${base} × ${days} / ${yearDays}`],
    ['vacaciones', 'Vacaciones', Math.round(salaryCop * days / vacationDivisor), `${salaryCop} × ${days} / ${vacationDivisor}`],
  ]
  return concepts.map(([key, label, calculatedCop, formula]) => ({ key, label, previousCop: Number.isFinite(previous[key]) ? previous[key] : null, calculatedCop, differenceCop: Number.isFinite(previous[key]) ? calculatedCop - previous[key] : null, formula, review: 'Revisar' }))
}

/** Explicit inputs keep unknown balances and variable bases distinct from zero. */
export function comprehensiveSettlement(input, rules = {}) {
  const benefits = input.benefits ?? {}, missing = []
  const valid = n => Number.isSafeInteger(n) && n >= 0
  const year = rules.yearDays ?? 360, vacationDivisor = rules.vacationDivisor ?? 720, interest = rules.interestPercent ?? 12
  const names = { cesantias: 'Cesantías', intereses: 'Intereses de cesantías', prima: 'Prima', vacaciones: 'Vacaciones' }
  const concepts = []
  for (const key of Object.keys(names)) {
    const item = benefits[key] ?? {}
    const base = item.baseCop, days = item.days, paid = item.paidCop
    let gross = null, formula = ''
    if (!valid(days) || !valid(paid) || (key !== 'intereses' && !valid(base)) || (key === 'vacaciones' && (!valid(item.takenDays) || item.takenDays * vacationDivisor > days * 30))) missing.push(names[key])
    else if (key === 'cesantias' || key === 'prima') { gross = Math.round(base * days / year); formula = `${base} × ${days} / ${year}` }
    else if (key === 'vacaciones') { gross = Math.round(base * (days / vacationDivisor - item.takenDays / 30)); formula = `${base} × (${days} / ${vacationDivisor} − ${item.takenDays} / 30)` }
    else {
      const principal = item.principalCop === undefined || item.principalCop === null ? days === benefits.cesantias?.days && benefits.cesantias?.paidCop === 0 ? concepts.find(c => c.key === 'cesantias')?.grossCop : null : item.principalCop
      if (!valid(principal)) missing.push(names[key])
      else { gross = Math.round(principal * days * interest / 100 / year); formula = `${principal} × ${days} × ${interest}% / ${year}` }
    }
    let netCop = gross === null ? null : gross - paid
    if (key === 'vacaciones' && item.takenDays > 0 && paid > 0 && gross !== null) {
      if (item.paidPurpose === 'taken') netCop = gross
      else if (item.paidPurpose !== 'remaining') { netCop = null; missing.push('Conciliar pago de vacaciones disfrutadas') }
    }
    concepts.push({ key, label: names[key], grossCop: gross, paidCop: valid(paid) ? paid : null, netCop, calculatedCop: netCop, previousCop: null, differenceCop: null, formula, input: item, review: netCop === null ? 'Falta información' : 'Revisar' })
  }
  const sumLines = (lines, label) => {
    if (!Array.isArray(lines) || lines.some(line => !line?.label?.trim() || !valid(line.amountCop))) { missing.push(label); return null }
    return lines.reduce((sum, line) => sum + line.amountCop, 0)
  }
  const earningsCop = sumLines(input.earnings, 'Otros valores pendientes'), deductionsCop = sumLines(input.deductions, 'Deducciones')
  const benefitsCop = concepts.some(c => c.netCop === null) ? null : concepts.reduce((sum, c) => sum + c.netCop, 0)
  return { concepts, benefitsCop, earningsCop, deductionsCop, netCop: [benefitsCop, earningsCop, deductionsCop].some(v => v === null) ? null : benefitsCop + earningsCop - deductionsCop, missing, version: 'settlement-integral-2026-12' }
}

export function reconcileSettlementReceipts(concepts, receipts) {
  const calculatedCop = concepts.length && concepts.every(c => Number.isFinite(c.calculatedCop)) ? concepts.reduce((sum, c) => sum + c.calculatedCop, 0) : null
  const paidCop = receipts.length && receipts.every(r => Number.isSafeInteger(r.amountCop) && r.amountCop >= 0) ? receipts.reduce((sum, r) => sum + r.amountCop, 0) : null
  const allocated = Object.fromEntries(concepts.map(c => [c.key, 0]))
  let unallocatedCop = 0
  for (const receipt of receipts) {
    if (!receipt.allocations) { unallocatedCop += receipt.amountCop; continue }
    const lines = Object.entries(receipt.allocations)
    if (lines.some(([key, value]) => !(key in allocated) || !Number.isSafeInteger(value) || value < 0) || lines.reduce((sum, [, value]) => sum + value, 0) !== receipt.amountCop) throw new Error('Distribución del comprobante inválida')
    for (const [key, value] of lines) allocated[key] += value
  }
  return { calculatedCop, paidCop, balanceCop: calculatedCop !== null && paidCop !== null ? calculatedCop - paidCop : null, unallocatedCop, receiptIds: receipts.map(r => r.id), concepts: concepts.map(c => ({ key: c.key, label: c.label, calculatedCop: c.calculatedCop, allocatedCop: allocated[c.key], paidCop: paidCop !== null && !unallocatedCop ? allocated[c.key] : null, balanceCop: paidCop !== null && !unallocatedCop && Number.isFinite(c.calculatedCop) ? c.calculatedCop - allocated[c.key] : null })), status: paidCop === null ? 'Sin comprobantes vinculados' : unallocatedCop ? 'Pago pendiente de distribuir por concepto' : 'Pagos distribuidos por concepto' }
}

const dateOnly = value => /^\d{4}-\d{2}-\d{2}$/.test(value ?? '') && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value
const monthEnd = value => new Date(Date.UTC(Number(value.slice(0, 4)), Number(value.slice(5, 7)), 0)).getUTCDate()
const commercialOrdinal = value => Number(value.slice(0, 4)) * 360 + (Number(value.slice(5, 7)) - 1) * 30 + Math.min(Number(value.slice(8, 10)), 30)
const commercialDays = (from, to) => from === to ? 1 : commercialOrdinal(to) - commercialOrdinal(from) + 1 + (Number(to.slice(8, 10)) === monthEnd(to) && Number(to.slice(8, 10)) < 30 ? 30 - Number(to.slice(8, 10)) : 0)
const endOfYear = date => `${date.slice(0, 4)}-01-01`
const semesterStart = date => `${date.slice(0, 4)}-${date.slice(5, 7) <= '06' ? '01' : '07'}-01`
const maxDate = (...dates) => dates.filter(Boolean).sort().at(-1)
const minDate = (...dates) => dates.filter(Boolean).sort()[0]
const trailingYearStart = date => new Date(Date.UTC(Number(date.slice(0, 4)) - 1, Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)) + 1)).toISOString().slice(0, 10)
const threeMonthsBefore = date => {
  const first = new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 4, 1))
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
  first.setUTCDate(Math.min(Number(date.slice(8, 10)), lastDay))
  return first.toISOString().slice(0, 10)
}

/** Derive only from covered ledger ranges; unknown evidence stays null. */
export function deriveSettlementFromLedger({ personId, date, contracts = [], entries = [], novelties = [], coverage = {} }) {
  if (!dateOnly(date)) throw new Error('Fecha de corte inválida')
  const versions = currentVersions(contracts).filter(c => c.personId === personId && dateOnly(c.validFrom) && c.validFrom <= date && (!c.validTo || c.validTo >= c.validFrom))
  const start = minDate(...versions.map(v => v.validFrom))
  const missing = []
  if (!start || !coverage.salary) missing.push('Vigencia y salario contractual')
  if (!coverage.variable) missing.push('Cobertura de devengos variables')
  if (!coverage.novelties) missing.push('Cobertura de novedades')
  if (!coverage.payments) missing.push('Cobertura de pagos por concepto')
  const periods = Object.fromEntries(['cesantias', 'intereses', 'prima', 'vacaciones'].map(key => {
    const from = start ? maxDate(start, key === 'prima' ? semesterStart(date) : key === 'vacaciones' ? start : endOfYear(date)) : null
    return [key, { from, to: date, days: from ? commercialDays(from, date) : null }]
  }))
  const relevant = entries.filter(e => e.personId === personId)
  const confirmed = relevant.filter(e => e.kind === 'salaryEarning' && e.state === 'Confirmada' && e.salaryFactor === true && dateOnly(e.date) && Number.isSafeInteger(e.amountCop) && e.amountCop >= 0)
  const confirmedNovelties = novelties.filter(n => n.personId === personId && n.state === 'Confirmada' && dateOnly(n.from) && dateOnly(n.to) && n.from <= n.to)
  const sources = {}, benefits = {}
  for (const [key, period] of Object.entries(periods)) {
    const from = period.from, days = period.days
    const basisFrom = key === 'prima' ? from : maxDate(start, trailingYearStart(date))
    const basisDays = basisFrom ? commercialDays(basisFrom, date) : null
    const inPeriod = e => basisFrom && e.date >= basisFrom && e.date <= date
    const earnings = confirmed.filter(inPeriod).filter(e => key !== 'vacaciones' || e.vacationFactor === true)
    const basisLeaves = confirmedNovelties.filter(n => n.kind === 'unpaidLeave' && n.to >= basisFrom && n.from <= date)
    const basisLeaveCovered = basisLeaves.every(n => n.from >= basisFrom && n.to <= date && Number.isSafeInteger(n.days) && n.days >= 0)
    if (!basisLeaveCovered) missing.push(`Distribuir licencia en base salarial: ${key}`)
    const basisAccruedDays = basisLeaveCovered && basisDays !== null ? basisDays - basisLeaves.reduce((sum, n) => sum + n.days, 0) : null
    const salaries = []
    if (basisFrom && coverage.salary) {
      let cursor = basisFrom
      while (cursor <= date) {
        const month = cursor.slice(0, 7), end = minDate(date, `${month}-${String(monthEnd(cursor)).padStart(2, '0')}`)
        const monthVersions = versions.filter(v => v.validFrom <= cursor && (!v.validTo || v.validTo >= cursor) && Number.isSafeInteger(v.salaryCop) && v.salaryCop >= 0).sort((a, b) => b.validFrom.localeCompare(a.validFrom))
        const chosen = monthVersions[0]
        if (!chosen) { salaries.length = 0; missing.push(`Salario sin cobertura: ${cursor}`); break }
        const transportCop = Number.isSafeInteger(chosen.transportCop) && chosen.transportCop >= 0 ? chosen.transportCop : null
        if (transportCop === null) missing.push('Auxilio de transporte pendiente')
        const next = versions.filter(v => v.validFrom > cursor && v.validFrom <= end).sort((a, b) => a.validFrom.localeCompare(b.validFrom))[0]?.validFrom
        const segmentEnd = next ? new Date(Date.parse(`${next}T12:00:00Z`) - 86400000).toISOString().slice(0, 10) : end
        const weight = commercialDays(cursor, segmentEnd)
        salaries.push({ id: chosen.id, from: cursor, to: segmentEnd, salaryCop: chosen.salaryCop, transportCop, weight })
        cursor = new Date(Date.parse(`${segmentEnd}T12:00:00Z`) + 86400000).toISOString().slice(0, 10)
      }
    }
    // A 30/360 period is authoritative; its last salary segment absorbs the
    // February/31st boundary adjustment so splitting it never creates days.
    const segmentDays = salaries.reduce((sum, s) => sum + s.weight, 0)
    if (salaries.length && basisDays !== null && salaries.at(-1).weight + basisDays - segmentDays >= 0) salaries.at(-1).weight += basisDays - segmentDays
    const salaryDays = salaries.reduce((sum, s) => sum + s.weight, 0)
    const variableCop = earnings.reduce((sum, e) => sum + e.amountCop, 0)
    const weightedSalary = salaryDays ? salaries.reduce((sum, s) => sum + s.salaryCop * s.weight, 0) / salaryDays : null
    const weightedTransport = salaryDays && salaries.every(s => s.transportCop !== null) ? salaries.reduce((sum, s) => sum + s.transportCop * s.weight, 0) / salaryDays : null
    const quarterStart = threeMonthsBefore(date)
    const stableLastQuarter = salaries.length && salaries.filter(s => s.to >= quarterStart).every(s => s.salaryCop === salaries.at(-1).salaryCop && s.transportCop === salaries.at(-1).transportCop)
    const useLast = key === 'vacaciones' ? !earnings.length : key === 'cesantias' || key === 'intereses' ? stableLastQuarter && !earnings.length : false
    const baseSalary = useLast ? salaries.at(-1)?.salaryCop : weightedSalary
    const baseTransport = useLast ? salaries.at(-1)?.transportCop : weightedTransport
    const baseCop = coverage.salary && coverage.variable && salaryDays === basisDays && basisAccruedDays > 0 && Number.isFinite(baseSalary) && (key === 'vacaciones' || Number.isFinite(baseTransport)) ? Math.round(baseSalary + variableCop * 30 / basisAccruedDays + (key === 'vacaciones' ? 0 : baseTransport)) : null
    const paidRows = relevant.filter(e => e.kind === 'benefitPayment' && e.benefitKey === key && e.periodFrom >= from && e.periodTo <= date && dateOnly(e.periodFrom) && dateOnly(e.periodTo) && Number.isSafeInteger(e.amountCop) && e.amountCop >= 0 && e.reference)
    const paidCop = coverage.payments ? paidRows.reduce((sum, e) => sum + e.amountCop, 0) : null
    const overlappingLeave = confirmedNovelties.filter(n => n.kind === 'unpaidLeave' && n.to >= from && n.from <= date)
    const leaveCovered = overlappingLeave.every(n => n.from >= from && n.to <= date && Number.isSafeInteger(n.days) && n.days >= 0)
    if (!leaveCovered) missing.push(`Distribuir licencia entre períodos: ${key}`)
    const leaveDays = leaveCovered ? overlappingLeave.reduce((sum, n) => sum + n.days, 0) : null
    const accruedDays = coverage.novelties && days !== null && leaveDays !== null && leaveDays <= days ? days - leaveDays : null
    const vacations = confirmedNovelties.filter(n => n.kind === 'vacation' && n.to >= from && n.from <= date)
    const takenDays = coverage.novelties ? vacations.every(n => n.from >= from && n.to <= date && Number.isSafeInteger(n.days) && n.days >= 0) ? vacations.reduce((sum, n) => sum + n.days, 0) : null : null
    benefits[key] = { ...(key === 'intereses' ? {} : { baseCop }), days: accruedDays, paidCop, ...(key === 'vacaciones' ? { takenDays } : {}) }
    if (key === 'intereses') benefits[key].principalCop = null
    sources[key] = { basisFrom, contractIds: [...new Set(salaries.map(s => s.id))], earningIds: earnings.map(e => e.id), paymentIds: paidRows.map(e => e.id), noveltyIds: [...overlappingLeave, ...vacations].map(n => n.id), formula: useLast ? 'Último salario estable; devengos variables confirmados' : 'Promedio ponderado del período; devengos variables confirmados' }
  }
  if (benefits.intereses.days === benefits.cesantias.days && benefits.cesantias.baseCop !== null && benefits.cesantias.paidCop === 0) delete benefits.intereses.principalCop
  const lines = kind => relevant.filter(e => e.kind === kind && e.state === 'Confirmada' && e.date >= start && e.date <= date && Number.isSafeInteger(e.amountCop) && e.amountCop >= 0 && typeof e.reason === 'string' && e.reason.trim()).map(e => ({ label: e.reason, amountCop: e.amountCop }))
  const integral = { benefits, earnings: coverage.earnings ? lines('pendingEarning') : null, deductions: coverage.deductions ? lines('deduction') : null }
  return { integral, periods, sources, missing: [...new Set(missing)], coverage }
}

/** Proposed remuneration only; unresolved marks/salary remain unknown, never zero. */
export function resolveWorkRate(date, policies = [], legacyRule = {}) {
  const legal = legalRuleAt(date, policies)
  const approved = policies.filter(p => p.key === 'laborRule' && p.state === 'Aprobada' && p.validFrom <= date).sort((a, b) => b.validFrom.localeCompare(a.validFrom) || String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')))[0]
  return { legal, rateVersionId: approved?.id ?? null, divisor: approved?.value?.divisor ?? legacyRule.divisor ?? legal.weeklyLimitMinutes / 60 * 5, dayFactor: 1 + (approved?.value?.extraDayPercent ?? legacyRule.extraDayPercent ?? 25) / 100, nightFactor: 1 + (approved?.value?.extraNightPercent ?? legacyRule.extraNightPercent ?? 75) / 100 }
}

export function priceWorkDays(days, salaryVersions, { policies = [] } = {}) {
  salaryVersions = currentVersions(salaryVersions)
  const sec = (day, sKey, mKey) => day[sKey] ?? (day[mKey] ?? 0) * 60
  const rows = days.map(day => {
    const salary = salaryVersions.filter(v => (!v.validFrom || v.validFrom <= day.date) && (!v.validTo || v.validTo >= day.date)).sort((a, b) => String(b.validFrom ?? '').localeCompare(String(a.validFrom ?? '')) || (b.revision ?? 0) - (a.revision ?? 0))[0]
    const { legal, rateVersionId, divisor, dayFactor, nightFactor } = resolveWorkRate(day.date, policies)
    const hourlyCop = Number.isFinite(salary?.salaryCop) && divisor > 0 ? salary.salaryCop / divisor : null
    const pending = !Number.isFinite(day.proposedExtraMinutes) || day.workedMinutes === null || day.workedMinutes === undefined || Boolean(day.flags?.length) || hourlyCop === null
    const coversRestOrdinary = salary?.salaryCoversRestOrdinary ?? true
    const restPct = legal.restSurchargePercent / 100
    const factors = {
      extraDay: { total: dayFactor, additional: dayFactor },
      extraNight: { total: nightFactor, additional: nightFactor },
      restOrdinaryDay: { total: Number((1 + restPct).toFixed(4)), additional: Number(restPct.toFixed(4)) },
      restOrdinaryNight: { total: Number((1 + restPct + .35).toFixed(4)), additional: Number((restPct + .35).toFixed(4)) },
      restExtraDay: { total: Number((dayFactor + restPct).toFixed(4)), additional: Number((dayFactor + restPct).toFixed(4)) },
      restExtraNight: { total: Number((nightFactor + restPct).toFixed(4)), additional: Number((nightFactor + restPct).toFixed(4)) },
      ordinaryNight: { total: 1.35, additional: .35 },
    }
    const restOrdDayFactor = coversRestOrdinary ? factors.restOrdinaryDay.additional : factors.restOrdinaryDay.total
    const restOrdNightFactor = coversRestOrdinary ? factors.restOrdinaryNight.additional : factors.restOrdinaryNight.total
    const extraDayCop = pending ? null : hourlyCop * sec(day, 'extraDaySeconds', 'extraDayMinutes') / 3600 * factors.extraDay.total
    const extraNightCop = pending ? null : hourlyCop * sec(day, 'extraNightSeconds', 'extraNightMinutes') / 3600 * factors.extraNight.total
    const ordinaryNightCop = pending ? null : hourlyCop * sec(day, 'ordinaryNightSeconds', 'ordinaryNightMinutes') / 3600 * factors.ordinaryNight.additional
    const hasSplitRest = day.restOrdinaryDaySeconds !== undefined || day.restOrdinaryNightSeconds !== undefined || day.restExtraDaySeconds !== undefined || day.restExtraNightSeconds !== undefined
    const restOrdinaryDayCop = pending ? null : hasSplitRest ? hourlyCop * sec(day, 'restOrdinaryDaySeconds', 'restOrdinaryDayMinutes') / 3600 * restOrdDayFactor : hourlyCop * sec(day, 'restSeconds', 'restMinutes') / 3600 * restOrdDayFactor
    const restOrdinaryNightCop = pending ? null : hasSplitRest ? hourlyCop * sec(day, 'restOrdinaryNightSeconds', 'restOrdinaryNightMinutes') / 3600 * restOrdNightFactor : 0
    const restExtraDayCop = pending ? null : hasSplitRest ? hourlyCop * sec(day, 'restExtraDaySeconds', 'restExtraDayMinutes') / 3600 * factors.restExtraDay.total : 0
    const restExtraNightCop = pending ? null : hasSplitRest ? hourlyCop * sec(day, 'restExtraNightSeconds', 'restExtraNightMinutes') / 3600 * factors.restExtraNight.total : 0
    const restCop = pending ? null : restOrdinaryDayCop + restOrdinaryNightCop + restExtraDayCop + restExtraNightCop
    const amountCop = pending ? null : Math.round(extraDayCop + extraNightCop + ordinaryNightCop + restCop)
    const restOrdinaryMode = coversRestOrdinary ? 'additional' : 'total'
    return { id: day.id, date: day.date, hourlyCop, extraDayCop, extraNightCop, ordinaryNightCop, restOrdinaryDayCop, restOrdinaryNightCop, restExtraDayCop, restExtraNightCop, restCop, amountCop, salaryVersionId: salary?.id ?? null, rateVersionId, restOrdinaryMode, factors, inputs: { salaryCop: salary?.salaryCop ?? null, salaryCoversRestOrdinary: coversRestOrdinary, extraDayMinutes: day.extraDayMinutes ?? null, extraNightMinutes: day.extraNightMinutes ?? null, ordinaryNightMinutes: day.ordinaryNightMinutes ?? null, restMinutes: day.restMinutes }, rules: { ...legal, divisor, dayFactor, nightFactor }, formula: `Salario / ${divisor}; extra diurna ×${factors.extraDay.total}; extra nocturna ×${factors.extraNight.total}; nocturna ordinaria ×${factors.ordinaryNight.additional}; dom/fest diurna ×${restOrdDayFactor} (${coversRestOrdinary ? 'solo recargo sobre salario mensual' : 'factor total'}); dom/fest nocturna ×${restOrdNightFactor}; extra dom/fest diurna ×${factors.restExtraDay.total}; extra dom/fest nocturna ×${factors.restExtraNight.total}.`, state: pending ? 'Falta información' : 'Propuesta por revisar' }
  })
  return { rows, totalCop: rows.length && rows.every(r => r.amountCop !== null) ? rows.reduce((s, r) => s + r.amountCop, 0) : null, version: 'work-seconds-dual-factor-2026-12-07' }
}

const SURCHARGE_TYPES = [
  { key: 'extraDay', label: () => 'Extra diurna (+25% · factor 1,25)', secKey: 'extraDaySeconds', minKey: 'extraDayMinutes', copKey: 'extraDayCop', isExtra: true },
  { key: 'extraNight', label: () => 'Extra nocturna (+75% · factor 1,75)', secKey: 'extraNightSeconds', minKey: 'extraNightMinutes', copKey: 'extraNightCop', isExtra: true },
  { key: 'restOrdinaryDay', label: mode => mode === 'total' ? 'Dominical / festivo diurna (factor total 1,80 / 1,90)' : 'Dominical / festivo diurna (solo recargo 0,80 / 0,90)', secKey: 'restOrdinaryDaySeconds', minKey: 'restOrdinaryDayMinutes', copKey: 'restOrdinaryDayCop', isExtra: true },
  { key: 'restOrdinaryNight', label: mode => mode === 'total' ? 'Dominical / festivo nocturna (factor total 2,15 / 2,25)' : 'Dominical / festivo nocturna (solo recargo 1,15 / 1,25)', secKey: 'restOrdinaryNightSeconds', minKey: 'restOrdinaryNightMinutes', copKey: 'restOrdinaryNightCop', isExtra: true },
  { key: 'restExtraDay', label: () => 'Extra diurna dom/fest (factor total 2,05 / 2,15)', secKey: 'restExtraDaySeconds', minKey: 'restExtraDayMinutes', copKey: 'restExtraDayCop', isExtra: true },
  { key: 'restExtraNight', label: () => 'Extra nocturna dom/fest (factor total 2,55 / 2,65)', secKey: 'restExtraNightSeconds', minKey: 'restExtraNightMinutes', copKey: 'restExtraNightCop', isExtra: true },
  { key: 'ordinaryNight', label: () => 'Recargo nocturno ordinario (+35% · factor 0,35)', secKey: 'ordinaryNightSeconds', minKey: 'ordinaryNightMinutes', copKey: 'ordinaryNightCop', isExtra: false },
]

/** Aggregates extra/rest hours and COP amounts by week, month and overall person totals. */
export function summarizeExtras(days, valuation = null) {
  const valRows = new Map((valuation?.rows ?? []).map(r => [r.id, r]))
  const mode = valuation?.rows?.find(r => r.restOrdinaryMode)?.restOrdinaryMode ?? 'additional'
  const daySec = (d, sKey, mKey) => d[sKey] !== null && d[sKey] !== undefined ? d[sKey] : d[mKey] !== null && d[mKey] !== undefined ? d[mKey] * 60 : null
  const isDayPending = d => d.workedMinutes === null || d.workedMinutes === undefined || Boolean(d.flags?.length)
  const summarizeGroup = (key, groupRows) => {
    const pending = groupRows.some(isDayPending)
    const missingMoney = pending || groupRows.some(d => valRows.get(d.id)?.amountCop === null || valRows.get(d.id)?.amountCop === undefined)
    const workedSeconds = groupRows.reduce((s, d) => s + (daySec(d, 'workedSeconds', 'workedMinutes') ?? 0), 0)
    const byKey = {}
    let totalExtraSeconds = 0
    let totalCop = 0
    for (const def of SURCHARGE_TYPES) {
      const seconds = groupRows.reduce((s, d) => s + (daySec(d, def.secKey, def.minKey) ?? 0), 0)
      const rawCop = missingMoney ? null : groupRows.reduce((s, d) => s + (valRows.get(d.id)?.[def.copKey] ?? 0), 0)
      const cop = rawCop === null ? null : Math.round(rawCop)
      byKey[def.key] = { key: def.key, label: def.label(mode), seconds, cop, pending: missingMoney }
      if (def.isExtra) totalExtraSeconds += seconds
      if (cop !== null) totalCop += cop
    }
    return { key, daysCount: groupRows.length, pending, workedSeconds, totalExtraSeconds, totalCop: missingMoney ? null : totalCop, byKey }
  }
  const weekGroups = Map.groupBy([...days].sort((a, b) => a.date.localeCompare(b.date)), d => d.week ?? mondayOf(d.date))
  const monthGroups = Map.groupBy([...days].sort((a, b) => a.date.localeCompare(b.date)), d => d.date.slice(0, 7))
  const byWeek = [...weekGroups.entries()].map(([k, rows]) => summarizeGroup(k, rows))
  const byMonth = [...monthGroups.entries()].map(([k, rows]) => summarizeGroup(k, rows))
  const overall = summarizeGroup('total', days)
  const breakdown = SURCHARGE_TYPES
    .filter(def => def.isExtra || overall.byKey[def.key].seconds > 0)
    .map(def => overall.byKey[def.key])
  return { byWeek, byMonth, breakdown, totals: overall, restOrdinaryMode: mode }
}

/** Cost accrual and cash are separate: settlement cash never adds another expense. */
export function payrollForecast({ people, contracts, entries = [], start, months = 12, companyId }) {
  contracts = currentVersions(contracts)
  const rows = []
  for (let m = 0; m < months; m++) {
    const date = new Date(`${start.slice(0, 7)}-01T12:00:00Z`)
    date.setUTCMonth(date.getUTCMonth() + m)
    const month = date.toISOString().slice(0, 7)
    const calendarDays = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()
    for (const person of people) {
      const personId = person.entityId ?? person.id
      const linked = contracts.filter(c => c.personId === personId)
      const missing = new Set()
      const warnings = new Set()
      const quincenas = [1, 2].map(q => ({ q, grossCop: 0, contributionsCop: 0, provisionCop: 0, costCop: 0, cashCop: 0, paidCop: 0, deferredExtrasCop: 0, actualCostCop: null, budgetCop: Number.isFinite(person.budgetCop) ? person.budgetCop / 2 : null }))
      let activeDays = 0
      for (let d = 1; d <= calendarDays; d++) {
        const day = `${month}-${String(d).padStart(2, '0')}`
        if (person.validFrom && person.validFrom > day || person.validTo && person.validTo < day) continue
        const contract = linked.filter(c => c.validFrom <= day && (!c.validTo || c.validTo >= day)).sort((a, b) => b.validFrom.localeCompare(a.validFrom) || (b.revision ?? 0) - (a.revision ?? 0))[0]
        if (linked.some(c => !c.compensationOnly) && !contract) continue
        activeDays++
        const salary = contract?.salaryCop ?? (person.salaryValidFrom && person.salaryValidFrom > day ? undefined : person.salaryCop)
        const rate = contract?.employerRatePercent ?? person.employerRatePercent
        const provision = contract?.provisionPercent ?? person.provisionPercent
        if (!Number.isFinite(salary)) missing.add('Salario')
        if (!Number.isFinite(rate)) missing.add('Aportes patronales')
        if (!Number.isFinite(provision)) missing.add('Provisiones')
        const q = quincenas[d <= 15 ? 0 : 1]
        const divisor = (d <= 15 ? 15 : calendarDays - 15) * 2
        q.grossCop = q.grossCop === null || !Number.isFinite(salary) ? null : q.grossCop + (salary + (contract?.bonusCop ?? person.bonusCop ?? 0) + (contract?.transportCop ?? person.transportCop ?? 0)) / divisor
        q.contributionsCop = q.contributionsCop === null || !Number.isFinite(salary) || !Number.isFinite(rate) ? null : q.contributionsCop + salary * rate / 100 / divisor
        q.provisionCop = q.provisionCop === null || !Number.isFinite(salary) || !Number.isFinite(provision) ? null : q.provisionCop + salary * provision / 100 / divisor
      }
      if (!activeDays) continue
      const payrollEntries = entries.filter(e => e.personId === personId && String(e.date ?? e.period ?? '').startsWith(month))
      const ambiguousEntries = payrollEntries.some(e => !dateOnly(e.date))
      if (ambiguousEntries) missing.add('Fecha exacta de movimiento')
      for (const q of quincenas) {
        const periodEntries = payrollEntries.filter(e => dateOnly(e.date) && (Number(e.date.slice(8, 10)) <= 15 ? 1 : 2) === q.q)
        const sum = kind => periodEntries.filter(e => e.kind === kind).reduce((s, e) => s + e.amountCop, 0)
        const unknownExtras = periodEntries.some(e => e.kind === 'extras' && !Number.isFinite(e.amountCop))
        if (unknownExtras) { missing.add('Horas, salario histórico o expediente duplicado por revisar'); q.grossCop = null }
        for (const key of ['grossCop', 'contributionsCop', 'provisionCop']) if (q[key] !== null) q[key] = Math.round(q[key])
        if (q.grossCop !== null) q.grossCop += sum('extras')
        const payrollContract = linked.filter(c => c.validFrom <= `${month}-${q.q === 1 ? '15' : calendarDays}` && (!c.validTo || c.validTo >= `${month}-${q.q === 1 ? '01' : '16'}`)).sort((a, b) => b.validFrom.localeCompare(a.validFrom) || (b.revision ?? 0) - (a.revision ?? 0))[0]
        const deferred = (payrollContract?.mode ?? 'FIN_CONTRATO') === 'FIN_CONTRATO'
        q.deferredExtrasCop = unknownExtras ? null : deferred ? sum('extras') : 0
        if (deferred && (unknownExtras || q.deferredExtrasCop > 0)) warnings.add('Pago de extras diferido: revisar vencimiento del artículo 134 CST')
        const finishes = payrollContract?.validTo?.startsWith(month) && (Number(payrollContract.validTo.slice(8, 10)) <= 15 ? 1 : 2) === q.q
        const dueExtras = deferred && finishes ? entriesForPerson(entries, personId).filter(e => e.kind === 'extras' && e.date >= payrollContract.validFrom && e.date <= payrollContract.validTo).reduce((s, e) => s + e.amountCop, 0) : 0
        const unknownDue = deferred && finishes && entriesForPerson(entries, personId).some(e => e.kind === 'extras' && e.date >= payrollContract.validFrom && e.date <= payrollContract.validTo && !Number.isFinite(e.amountCop))
        if (unknownDue) missing.add('Extras pendientes al finalizar contrato')
        const unallocatedSettlement = dueExtras > 0 && sum('settlementPayment') > 0
        if (unallocatedSettlement) missing.add('Conciliar pagos de liquidación con extras al finalizar contrato')
        q.paidCop = sum('payment') + sum('settlementPayment') + sum('benefitPayment')
        q.actualCostCop = periodEntries.some(e => e.kind === 'cost') ? sum('cost') : null
        q.costCop = [q.grossCop, q.contributionsCop, q.provisionCop].some(v => v === null) ? null : q.grossCop + q.contributionsCop + q.provisionCop
        q.cashCop = unknownDue || unallocatedSettlement || [q.grossCop, q.contributionsCop].some(v => v === null) ? null : q.grossCop + q.contributionsCop - q.deferredExtrasCop + sum('settlementPayment') + sum('benefitPayment') + dueExtras
        if (ambiguousEntries) { q.costCop = null; q.cashCop = null; q.deferredExtrasCop = null }
      }
      const totals = Object.fromEntries(['grossCop', 'contributionsCop', 'provisionCop', 'costCop', 'cashCop', 'paidCop', 'deferredExtrasCop', 'actualCostCop', 'budgetCop'].map(key => [key, quincenas.some(q => q[key] === null) ? null : quincenas.reduce((s, q) => s + q[key], 0)]))
      rows.push({ id: `${companyId}-${personId}-${month}`, companyId, employer: person.employer ?? companyId, personId, person: person.label, project: person.project ?? 'Sin asignar', month, ...totals, quincenas, missing: [...missing], warnings: [...warnings], coverage: missing.size ? 'Incompleto' : 'Estimado', assumption: 'Estimación por días calendario activos; contrato y tasas documentadas; extras futuras no previstas', legalRule: legalRuleAt(`${month}-01`) })
    }
  }
  return rows
}

const entriesForPerson = (entries, personId) => entries.filter(e => e.personId === personId)
