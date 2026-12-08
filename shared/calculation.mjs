// Pure local projection. Inputs are explicit snapshots; no legal approval is inferred.
import { baselinePolicy, policyAt } from './rules.mjs'
import { classifyWorkMinutes, settlementComparison, resolveWorkRate } from './payroll.mjs'
import { legalRuleAt } from './pilot-recalculation.mjs'
// Compatibility for pure callers; persisted calculations always pass database versions.
const legacyPolicies = [{ key: 'enginePolicy', validFrom: '0001-01-01', value: baselinePolicy }]
const day = iso => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso))
export function projectRun({ events, contract, schedule, rules, policies = legacyPolicies }) {
  policies = [...legacyPolicies, ...policies]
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
      if (!Number.isSafeInteger(minutes) || minutes < 0 || minutes > policyAt(policies, day(start)).maxIntervalMinutes) throw new Error('Intervalo inválido')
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
      const policy = policyAt(policies, date)
      const historical = legalRuleAt(date, policies)
      const configured = policies.some(p => p.key === 'enginePolicy' && p.validFrom <= date && p.validFrom !== '0001-01-01' && !p.state)
      const nightStart = configured ? policy.nightStartHour : historical.nightFromMinute / 60
      const nightEnd = configured ? policy.nightEndHour : historical.nightToMinute / 60
      segments.push({ date, night: localHour >= nightStart || localHour < nightEnd, at: new Date(time).toISOString(), rule: rule.value })
    }
  }
  const registeredMinutes = segments.length
  if (!segments.length) return { registeredMinutes: 0, proposedExtraMinutes: 0, amountCop: 0, dueAt: null, open: false, segments: [] }
  const extraSegments = classifyWorkMinutes(segments, { ...schedule, policies }, policyAt(policies, segments[0]?.date ?? contract.validFrom).weekStartsOn).filter(segment => segment.extra)
  const proposedExtraMinutes = extraSegments.length
  const amountCop = Math.round(extraSegments.reduce((n, segment) => { const rate = resolveWorkRate(segment.date, policies, segment.rule); return n + contract.salaryCop / rate.divisor / 60 * (segment.night ? rate.nightFactor : rate.dayFactor) }, 0))
  const lastDay = segments.at(-1)?.date
  const [year, month] = lastDay.split('-').map(Number)
  const dueAt = new Date(Date.UTC(year, month - 1 + policyAt(policies, lastDay).dueMonthOffset, 0)).toISOString().slice(0, 10)
  return { registeredMinutes, proposedExtraMinutes, amountCop, dueAt, open: false, segments: [{ date: lastDay, minutes: registeredMinutes, extraMinutes: proposedExtraMinutes }] }
}

export function projectSettlement({ contract, obligations, policies = legacyPolicies }) {
  const policy = policyAt(policies, contract.validTo)
  const days = Math.max(policy.minimumSettlementDays, Math.round((Date.parse(`${contract.validTo}T12:00:00Z`) - Date.parse(`${contract.validFrom}T12:00:00Z`)) / 86400000) + 1)
  const calculated = Object.fromEntries(settlementComparison({ salaryCop: contract.salaryCop, transportCop: contract.transportCop ?? 0, days }, policy).map(row => [row.key, row.calculatedCop]))
  return {
    state: 'PROYECCIÓN', requiresLegalReview: true,
    concepts: {
      cesantiasCop: calculated.cesantias,
      interesesCop: calculated.intereses,
      primaCop: calculated.prima,
      vacacionesCop: calculated.vacaciones,
      extrasCop: obligations.reduce((n, item) => n + item.amountCop, 0),
    },
  }
}
