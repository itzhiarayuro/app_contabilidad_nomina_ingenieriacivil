// Pure local projection. Inputs are explicit snapshots; no legal approval is inferred.
const day = iso => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso))
export function projectRun({ events, contract, schedule, rules }) {
  const ordered = [...events].sort((a, b) => a.receivedAt.localeCompare(b.receivedAt))
  let start
  const intervals = []
  for (const event of ordered) {
    if (['ARRIVAL', 'LUNCH_IN'].includes(event.type)) {
      if (start) throw new Error('Secuencia inválida')
      start = event.receivedAt
    } else {
      if (!start) throw new Error('Secuencia inválida')
      const minutes = (Date.parse(event.receivedAt) - Date.parse(start)) / 60000
      if (!Number.isSafeInteger(minutes) || minutes < 0 || minutes > 2880) throw new Error('Intervalo inválido')
      intervals.push({ from: start, to: event.receivedAt, minutes })
      start = undefined
    }
  }
  if (start) return { registeredMinutes: intervals.reduce((n, x) => n + x.minutes, 0), proposedExtraMinutes: 0, amountCop: 0, open: true, segments: [] }
  const segments = []
  for (const interval of intervals) {
    for (let time = Date.parse(interval.from); time < Date.parse(interval.to); time += 60000) {
      const localHour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Bogota', hour: '2-digit', hourCycle: 'h23' }).format(time))
      const date = day(time)
      const rule = rules.filter(item => item.validFrom <= date).sort((a, b) => b.validFrom.localeCompare(a.validFrom))[0]
      if (!rule) throw new Error('Regla histórica faltante')
      segments.push({ date, night: localHour >= 19 || localHour < 6, at: new Date(time).toISOString(), rule: rule.value })
    }
  }
  const registeredMinutes = segments.length
  const weeks = new Map()
  for (const segment of segments) {
    const date = new Date(`${segment.date}T12:00:00Z`)
    const monday = new Date(date.getTime() - ((date.getUTCDay() + 6) % 7) * 86400000).toISOString().slice(0, 10)
    const week = weeks.get(monday) ?? []
    week.push(segment)
    weeks.set(monday, week)
  }
  const extraSegments = []
  for (const week of weeks.values()) {
    const daily = new Map()
    for (const segment of week) daily.set(segment.date, (daily.get(segment.date) ?? 0) + 1)
    const dailyExcess = [...daily.values()].reduce((n, minutes) => n + Math.max(0, minutes - schedule.dailyMinutes), 0)
    extraSegments.push(...week.slice(-Math.max(dailyExcess, Math.max(0, week.length - schedule.weeklyMinutes))))
  }
  const proposedExtraMinutes = extraSegments.length
  const amountCop = Math.round(extraSegments.reduce((n, segment) => n + contract.salaryCop / segment.rule.divisor / 60 * (1 + (segment.night ? segment.rule.extraNightPercent : segment.rule.extraDayPercent) / 100), 0))
  const lastDay = segments.at(-1)?.date
  const [year, month] = lastDay.split('-').map(Number)
  const dueAt = new Date(Date.UTC(year, month + 1, 0)).toISOString().slice(0, 10)
  return { registeredMinutes, proposedExtraMinutes, amountCop, dueAt, open: false, segments: [{ date: lastDay, minutes: registeredMinutes, extraMinutes: proposedExtraMinutes }] }
}

export function projectSettlement({ contract, obligations }) {
  const days = Math.max(1, Math.round((Date.parse(`${contract.validTo}T12:00:00Z`) - Date.parse(`${contract.validFrom}T12:00:00Z`)) / 86400000) + 1)
  const base = contract.salaryCop + (contract.transportCop ?? 0)
  const cesantiasCop = Math.round(base * days / 360)
  return {
    state: 'PROYECCIÓN', requiresLegalReview: true,
    concepts: {
      cesantiasCop,
      interesesCop: Math.round(cesantiasCop * days * 0.12 / 360),
      primaCop: Math.round(base * days / 360),
      vacacionesCop: Math.round(contract.salaryCop * days / 720),
      extrasCop: obligations.reduce((n, item) => n + item.amountCop, 0),
    },
  }
}
