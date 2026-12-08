/** Deterministic local projections. Never infer legal approval from these results. */
import { legalRuleAt } from '../../../shared/pilot-recalculation.mjs'
export const ZONE = 'America/Bogota'
export type CompanyId = string
export type MoneyCop = number
export type EventType = 'ARRIVAL' | 'LUNCH_OUT' | 'LUNCH_IN' | 'DEPARTURE'
export type Entity = { id: string; companyId: CompanyId }
export type Person = Entity & { ownerUid: string; label: string }
export type Contract = Entity & { personId: string; validFrom: string; validTo?: string; salaryCop: MoneyCop; mode: 'QUINCENAL' | 'FIN_CONTRATO' }
export type Schedule = Entity & { contractId: string; validFrom: string; dailyMinutes: number; weeklyMinutes: number }
export type Site = Entity & { latitude: number; longitude: number; radiusMeters: number }
export type Project = Entity & { label: string }
export type Consent = Entity & { ownerUid: string; policyVersion: string; acceptedAt: string }
export type Shift = Entity & { ownerUid: string; state: 'OPEN' | 'LUNCH' | 'CLOSED' }
export type Punch = Entity & { ownerUid: string; type: EventType; clientAt: string; receivedAt: string; shiftId: string; locationState: string }
export type Anomaly = Entity & { ownerUid: string; kind: string; state: 'Abierta' | 'En revisión' | 'Resuelta' | 'Descartada'; eventId: string }
export type Correction = Entity & { eventId: string; ownerUid: string; reason: string; actorUid: string }
export type Decision = Entity & { subjectId: string; actorUid: string; reason: string; outcome: string }
export type Rule = Entity & { validFrom: string; divisor: number; restPremiumPercent: number; version: string }
export type CalculationRun = Entity & { inputIds: string[]; ruleVersion: string; registeredMinutes: number; recognizedMinutes: number; proposedExtraMinutes: number }
export type Obligation = Entity & { amountCop: MoneyCop; dueAt: string; mode: Contract['mode'] }
export type Payment = Entity & { obligationId: string; amountCop: MoneyCop; at: string }
export type CostAssignment = Entity & { projectId: string; percent: number }
export type ImportRecord = Entity & { personId: string; amountCop: MoneyCop; source: string }
export type Settlement = Entity & { contractId: string; version: number; previousId?: string; state: 'PROYECCIÓN' | 'APROBADA'; concepts: Record<string, MoneyCop> }

export function assertEntity(value: Entity) {
  if (!/^[a-z0-9-]{1,60}$/.test(value.companyId) || !/^[a-zA-Z0-9-]{1,100}$/.test(value.id)) throw new Error('Identificador inválido')
}
export function assertCop(value: number) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error('COP requiere entero seguro no negativo')
}
export function nextAction(events: EventType[]): EventType {
  const last = events.at(-1)
  if (!last || last === 'DEPARTURE') return 'ARRIVAL'
  if (last === 'ARRIVAL') return 'LUNCH_OUT'
  if (last === 'LUNCH_OUT') return 'LUNCH_IN'
  return 'DEPARTURE'
}
export type Position = { latitude: number; longitude: number; accuracyMeters: number }
export function geofence(position: Position | null, sites: Pick<Site, 'latitude' | 'longitude' | 'radiusMeters'>[]): string {
  if (!position || !Number.isFinite(position.accuracyMeters) || position.accuracyMeters < 0 || !sites.length) return 'Ubicación no verificable'
  const rad = Math.PI / 180
  for (const site of sites) {
    const dLat = (site.latitude - position.latitude) * rad
    const dLon = (site.longitude - position.longitude) * rad
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(position.latitude * rad) * Math.cos(site.latitude * rad) * Math.sin(dLon / 2) ** 2
    const meters = 6371000 * 2 * Math.asin(Math.min(1, Math.sqrt(a)))
    if (meters + position.accuracyMeters <= site.radiusMeters) return 'Dentro de sede'
    if (meters - position.accuracyMeters <= site.radiusMeters) return 'Ubicación no verificable'
  }
  return 'Fuera de sede'
}
const local = (epoch: number) => {
  const fields = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(epoch)
  const part = (name: string) => fields.find(p => p.type === name)?.value ?? ''
  return { date: `${part('year')}-${part('month')}-${part('day')}`, hour: Number(part('hour')), weekday: part('weekday') }
}
export type Segment = { from: string; to: string; minutes: number; night: boolean; rest: boolean; ruleDate: string }
export function splitWork(start: string, end: string, ruleDates: string[] = [], holidays: string[] = []): Segment[] {
  const first = Date.parse(start), last = Date.parse(end)
  if (!Number.isFinite(first) || !Number.isFinite(last) || last <= first || first % 60000 || last % 60000 || last - first > 48 * 3600000) throw new Error('Intervalo ISO de minutos inválido')
  const result: Segment[] = []
  for (let cursor = first; cursor < last; cursor += 60000) {
    const info = local(cursor)
    const rule = legalRuleAt(info.date)
    const night = info.hour * 60 >= rule.nightFromMinute || info.hour * 60 < rule.nightToMinute
    const rest = info.weekday === 'Sun' || holidays.includes(info.date)
    const ruleDate = ruleDates.filter(d => d <= info.date).sort().at(-1) ?? info.date
    const previous = result.at(-1)
    if (previous && previous.night === night && previous.rest === rest && previous.ruleDate === ruleDate && local(Date.parse(previous.from)).date === info.date) {
      previous.minutes++
      previous.to = new Date(cursor + 60000).toISOString()
    } else result.push({ from: new Date(cursor).toISOString(), to: new Date(cursor + 60000).toISOString(), minutes: 1, night, rest, ruleDate })
  }
  return result
}
export type DayInput = { date: string; minutes: number; salaryCop: number; dailyLimit: number; weeklyLimit: number }
export function calculate(days: DayInput[]) {
  const weeks = new Map<string, number>()
  const rows = days.map(day => {
    for (const value of [day.minutes, day.salaryCop, day.dailyLimit, day.weeklyLimit]) assertCop(value)
    const epoch = Date.parse(`${day.date}T12:00:00-05:00`)
    if (!Number.isFinite(epoch)) throw new Error('Fecha inválida')
    const date = new Date(epoch)
    const dow = (date.getUTCDay() + 6) % 7
    const week = new Date(epoch - dow * 86400000).toISOString().slice(0, 10)
    const before = weeks.get(week) ?? 0
    const dailyExtra = Math.max(0, day.minutes - day.dailyLimit)
    const weeklyExtra = Math.max(0, before + day.minutes - day.weeklyLimit) - Math.max(0, before - day.weeklyLimit)
    const proposedExtraMinutes = Math.min(day.minutes, Math.max(dailyExtra, weeklyExtra))
    weeks.set(week, before + day.minutes)
    return { date: day.date, divisor: legalRuleAt(day.date).weeklyLimitMinutes / 60 * 5, registeredMinutes: day.minutes, recognizedMinutes: day.minutes, ordinaryMinutes: day.minutes - proposedExtraMinutes, proposedExtraMinutes }
  })
  return { rows, proposedExtraMinutes: rows.reduce((sum, row) => sum + row.proposedExtraMinutes, 0) }
}
export function balance(obligation: Pick<Obligation, 'amountCop' | 'dueAt' | 'mode'>, payments: number[], asOf: string) {
  assertCop(obligation.amountCop)
  const paidCop = payments.reduce((sum, payment) => { assertCop(payment); return sum + payment }, 0)
  if (paidCop > obligation.amountCop) throw new Error('Pago supera obligación')
  return { causedCop: obligation.amountCop, paidCop, outstandingCop: obligation.amountCop - paidCop, overdue: asOf > obligation.dueAt && paidCop < obligation.amountCop }
}
export function allocation(amountCop: number, assignments: Pick<CostAssignment, 'projectId' | 'percent'>[]) {
  assertCop(amountCop)
  if (!assignments.length || assignments.some(a => !Number.isSafeInteger(a.percent) || a.percent < 0) || assignments.reduce((sum, a) => sum + a.percent, 0) !== 100 || new Set(assignments.map(a => a.projectId)).size !== assignments.length) throw new Error('Porcentajes deben sumar 100')
  let allocated = 0
  return assignments.map((a, i) => {
    const amount = i === assignments.length - 1 ? amountCop - allocated : Math.floor(amountCop * a.percent / 100)
    allocated += amount
    return { projectId: a.projectId, amountCop: amount }
  })
}
export function previewImport(csv: string) {
  if (csv.trim().startsWith('[')) {
    const parsed: unknown = JSON.parse(csv)
    if (!Array.isArray(parsed)) throw new Error('JSON requiere lista')
    return previewImport(`personId,amountCop\n${parsed.map(row => {
      if (typeof row !== 'object' || row === null) return ','
      const value = row as Record<string, unknown>
      return `${String(value.personId ?? '')},${String(value.amountCop ?? '')}`
    }).join('\n')}`)
  }
  const lines = csv.trim().split(/\r?\n/)
  if (lines.shift() !== 'personId,amountCop') throw new Error('CSV anónimo requiere personId,amountCop')
  const rows: { personId: string; amountCop: number }[] = [], errors: { row: number; reason: string }[] = []
  lines.forEach((line, index) => {
    const [personId, raw, extra] = line.split(',')
    const amountCop = Number(raw)
    if (!/^anon-[a-z0-9-]+$/.test(personId) || !/^\d+$/.test(raw ?? '') || !Number.isSafeInteger(amountCop) || extra !== undefined) errors.push({ row: index + 2, reason: 'ID anónimo o COP inválido' })
    else rows.push({ personId, amountCop })
  })
  return { rows, errors }
}
export function liquidation(input: { salaryCop: number; days: number; transportCop: number }) {
  for (const v of Object.values(input)) assertCop(v)
  const base = input.salaryCop + input.transportCop
  const concepts = {
    cesantiasCop: Math.round(base * input.days / 360),
    interesesCop: Math.round(base * input.days / 360 * input.days * 12 / 36000),
    primaCop: Math.round(base * input.days / 360),
    vacacionesCop: Math.round(input.salaryCop * input.days / 720),
  }
  return { state: 'PROYECCIÓN' as const, requiresLegalReview: true, concepts }
}

export function reconstruct(events: { type: EventType; receivedAt: string }[]) {
  const intervals: { from: string; to: string; minutes: number }[] = []
  let start: string | null = null
  for (const event of events) {
    if (!Number.isFinite(Date.parse(event.receivedAt))) throw new Error('Hora oficial inválida')
    if (event.type === 'ARRIVAL' || event.type === 'LUNCH_IN') {
      if (start) throw new Error('Secuencia inválida')
      start = event.receivedAt
    } else {
      if (!start) throw new Error('Secuencia inválida')
      const minutes = (Date.parse(event.receivedAt) - Date.parse(start)) / 60000
      if (!Number.isSafeInteger(minutes) || minutes < 0) throw new Error('Intervalo inválido')
      intervals.push({ from: start, to: event.receivedAt, minutes })
      start = null
    }
  }
  return intervals
}

export async function exportEvidence(value: unknown) {
  const json = JSON.stringify(value)
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(json))
  const sha256 = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('')
  return { json, sha256 }
}
