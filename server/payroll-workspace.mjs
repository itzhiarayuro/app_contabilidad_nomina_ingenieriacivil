import { createHash } from 'node:crypto'
import { recalculateDays, payrollForecast, settlementComparison, comprehensiveSettlement, deriveSettlementFromLedger, reconcileSettlementReceipts, priceWorkDays, toMinutes } from '../shared/payroll.mjs'
import { identityKey } from './payroll-import.mjs'
import { emptyCustomFields, sanitizeCustomFieldValues } from '../shared/custom-fields.mjs'

const areas = ['people', 'contracts', 'pilotCases', 'anomalies', 'decisions', 'payments', 'settlements', 'payrollEntries', 'payrollHistory', 'scheduleTemplates', 'projects', 'sites', 'employers', 'documents', 'importBatches', 'settings', 'compensation', 'novelties']
const requireText = (value, name) => { if (typeof value !== 'string' || !value.trim() || value.length > 500) throw new Error(`${name} obligatorio`) }
const clean = value => JSON.parse(JSON.stringify(value))
const ref = (db, company, area, id) => db.doc(`tenants/${company}/${area}/${id}`)
const list = async (tx, db, company, area) => (await tx.get(db.collection(`tenants/${company}/${area}`))).docs.map(s => ({ ...s.data(), id: s.id }))
const checkArea = (member, area) => { if (member.allowedAreas && !member.allowedAreas.includes(area)) throw new Error('Acción fuera del alcance del perfil') }
const numericFields = ['salaryCop', 'bonusCop', 'transportCop', 'employerRatePercent', 'provisionPercent', 'budgetCop']
const latest = rows => [...Map.groupBy(rows, row => row.entityId ?? row.id).values()].map(versions => versions.sort((a, b) => (b.revision ?? 0) - (a.revision ?? 0) || String(b.createdAt ?? b.validFrom).localeCompare(String(a.createdAt ?? a.validFrom)))[0])
const ledgerFingerprint = ({ contracts, compensation, entries, novelties }) => createHash('sha256').update(JSON.stringify([contracts, compensation, entries.filter(e => ['salaryEarning', 'benefitPayment', 'pendingEarning', 'deduction'].includes(e.kind)), novelties].map(rows => rows.map(row => ({ ...row, id: row.id })).sort((a, b) => String(a.id).localeCompare(String(b.id)))))).digest('hex')
const settlementLines = settlement => {
  const concepts = [...(settlement.concepts ?? [])]
  if (settlement.integralResult) {
    const { earningsCop, deductionsCop } = settlement.integralResult
    if (earningsCop !== 0 || deductionsCop !== 0) concepts.push({ key: 'otros', label: 'Otros valores y deducciones', calculatedCop: earningsCop === null || deductionsCop === null ? null : earningsCop - deductionsCop })
  }
  return concepts
}
const forecastEntries = (cases, entries) => {
  const groups = Map.groupBy(cases.flatMap(c => (c.valuation?.rows ?? []).map(row => ({ ...row, personId: c.personId }))), r => `${r.personId}-${r.date}`)
  return [...entries, ...[...groups.values()].map(rows => ({ personId: rows[0].personId, date: rows[0].date, kind: 'extras', amountCop: rows.length > 1 || entries.some(e => e.personId === rows[0].personId && e.kind === 'extras' && String(e.date).slice(0, 7) === rows[0].date.slice(0, 7)) ? null : rows[0].amountCop, source: 'Propuesta de marcaciones; no es pago' }))]
}
const forecastContracts = (contracts, compensation, people) => {
  const changes = compensation.map(v => ({ ...v.fields, id: v.id, personId: v.personId, revision: v.revision, createdAt: v.createdAt, validFrom: v.validFrom ?? v.createdAt?.slice(0, 10) }))
  const current = latest(contracts)
  return [...current.flatMap(contract => {
    const applicable = changes.filter(v => v.personId === contract.personId && v.validFrom >= contract.validFrom && (!contract.validTo || v.validFrom <= contract.validTo) && (!contract.createdAt || !v.createdAt || v.createdAt >= contract.createdAt))
    return [contract, ...applicable.map(v => ({ ...contract, ...v, id: `${contract.id}-${v.id}`, entityId: `${contract.entityId ?? contract.id}-${v.id}`, validTo: contract.validTo ?? null, salarySourceId: v.id, contractVersionId: contract.id }))]
  }), ...changes.filter(v => !current.some(c => c.personId === v.personId)).map(v => ({ ...v, validTo: people.find(p => (p.entityId ?? p.id) === v.personId)?.validTo ?? null, compensationOnly: true }))]
}

export const defaultSchedules = [
  { id: 'gh', label: 'GH', flexible: false, weeklyOnly: true, week: [[], [['08:00', '12:00'], ['13:00', '17:00']], [['08:00', '12:00'], ['13:00', '17:00']], [['08:00', '12:00'], ['13:00', '17:00']], [['08:00', '12:00'], ['13:00', '17:00']], [['08:00', '12:00'], ['13:00', '17:00']], []], exceptions: [], validFrom: '2026-12-04' },
  { id: 'operations', label: 'Operaciones y Gerencia', flexible: false, weeklyOnly: true, week: [[], ...Array.from({ length: 5 }, () => [['08:00', '12:00'], ['13:00', '18:00']]), [['08:00', '12:00'], ['13:00', '16:00']]], exceptions: [], validFrom: '2026-12-04' },
  { id: 'field', label: 'Campo', flexible: true, week: Array.from({ length: 7 }, () => []), exceptions: [], validFrom: '2026-12-04' },
]

const schedulePolicyForCase = (days, person, peopleVersions, templateVersions, policies, { weeklyOnlyDefault = false } = {}) => {
  const windowsByDate = {}, dailyMinutesByDate = {}
  let hasTemplate = false, weeklyOnly = weeklyOnlyDefault
  if (person) for (const day of days) {
    const assignment = peopleVersions.filter(p => (p.entityId ?? p.id) === (person.entityId ?? person.id) && p.scheduleTemplateId && p.scheduleValidFrom && p.scheduleValidFrom <= day.date).sort((a, b) => (b.revision ?? 0) - (a.revision ?? 0))[0]
    if (!assignment) continue
    const version = templateVersions.filter(t => t.entityId === assignment.scheduleTemplateId && t.validFrom <= day.date).sort((a, b) => b.validFrom.localeCompare(a.validFrom) || b.revision - a.revision)[0]
    const template = version ? { ...version, week: JSON.parse(version.weekJson), exceptions: JSON.parse(version.exceptionsJson) } : defaultSchedules.find(t => t.id === assignment.scheduleTemplateId && t.validFrom <= day.date)
    if (!template) continue
    hasTemplate = true
    if (template.flexible && Number.isSafeInteger(template.dailyOrdinaryMinutes) && template.dailyOrdinaryMinutes >= 240 && template.dailyOrdinaryMinutes <= 540) {
      dailyMinutesByDate[day.date] = template.dailyOrdinaryMinutes
      weeklyOnly = false
    }
    if (template.flexible) continue
    const weekday = new Date(`${day.date}T12:00:00Z`).getUTCDay()
    windowsByDate[day.date] = { blocks: template.exceptions.find(e => e.date === day.date)?.blocks ?? template.week[weekday], versionId: template.id }
    weeklyOnly = template.weeklyOnly ?? (template.id === 'operations' || template.id === 'gh')
  }
  return { windowsByDate, dailyMinutesByDate, policies, weeklyOnly: hasTemplate ? weeklyOnly : weeklyOnlyDefault }
}

/** Called only after runCommand validates the membership; all writes share its audit transaction. */
export async function payrollCommand({ tx, db, actor, membership, payload, command, now }) {
  const company = payload.companyId
  if (command === 'payrollImport') return commitImport({ tx, db, actor, membership, payload, now })
  if (command === 'payrollRead') {
    const data = {}
    const moneyAllowed = !membership.allowedAreas || membership.allowedAreas.includes('compensation')
    const policies = await list(tx, db, company, 'versions')
    for (const area of areas) {
      if (membership.allowedAreas && !membership.allowedAreas.includes(area === 'payrollHistory' ? 'compensation' : area === 'payrollEntries' ? 'payments' : area === 'novelties' ? 'settlements' : area === 'documents' ? 'contracts' : area === 'employers' ? 'people' : area === 'scheduleTemplates' ? 'schedules' : area === 'importBatches' ? 'imports' : area)) { data[area] = []; continue }
      data[area] = await list(tx, db, company, area)
    }
    if (!moneyAllowed) {
      data.contracts = data.contracts.map(c => Object.fromEntries(Object.entries(c).filter(([k]) => !numericFields.includes(k))))
      data.pilotCases = data.pilotCases.map(c => ({ ...c, payroll: { salaryCop: null, paidCop: null } }))
      data.settlements = []
    }
    const people = latest(data.people).map(person => {
      const compensation = data.compensation.filter(c => c.personId === (person.entityId ?? person.id)).sort((a, b) => (b.revision ?? 0) - (a.revision ?? 0))[0]
      const effective = forecastContracts(data.contracts, data.compensation, [person]).filter(v => v.personId === (person.entityId ?? person.id) && v.validFrom <= now.slice(0, 10) && (!v.validTo || v.validTo >= now.slice(0, 10))).sort((a, b) => b.validFrom.localeCompare(a.validFrom) || String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')))[0]
      const base = { ...person, ...(compensation?.fields ?? {}) }
      if (effective && !effective.compensationOnly) for (const key of numericFields) delete base[key]
      const merged = { ...base, ...Object.fromEntries(numericFields.filter(key => effective?.[key] !== undefined).map(key => [key, effective[key]])), salaryValidFrom: effective?.validFrom ?? compensation?.validFrom ?? compensation?.createdAt?.slice(0, 10) ?? null }
      return moneyAllowed ? merged : Object.fromEntries(Object.entries(merged).filter(([key]) => !numericFields.includes(key)))
    })
    const cases = data.pilotCases.map(c => {
      if (c.method !== 'punch-recalculation-v2') return moneyAllowed ? c : { ...c, valuation: null }
      const person = people.find(p => c.personId === (p.entityId ?? p.id) || p.sourceCaseId && (p.sourceCaseId === c.sourceCaseId || p.sourceCaseId === c.id))
      const sourceCase = data.pilotCases.find(source => source.id === c.sourceCaseId)
      const isJonathanCase = sourceCase && /\b(?:jonathan|jhonatan)\b/i.test(`${sourceCase.name ?? ''} ${c.name ?? ''}`) && sourceCase.argumentsFromSource?.length
      const jonathanComparison = isJonathanCase ? { subject: 'Jonathan', days: sourceCase.days.map(day => ({ id: day.id, date: day.date, excelExtraMinutes: day.excelExtraMinutes, sourceRef: day.sourceRef, formulas: day.formulas ?? {} })), arguments: sourceCase.argumentsFromSource.map(argument => ({ paragraph: argument.paragraph, text: argument.text })) } : undefined
      const days = recalculateDays(c.days, schedulePolicyForCase(c.days, person, data.people, data.scheduleTemplates, policies, { weeklyOnlyDefault: Boolean(isJonathanCase || /\b(?:jonathan|jhonatan)\b/i.test(c.name ?? '')) }))
      const personId = person?.entityId ?? person?.id
      const salaries = forecastContracts(data.contracts, data.compensation, people).filter(v => v.personId === personId)
      return { ...c, personId: personId ?? c.personId ?? null, days, valuation: moneyAllowed ? priceWorkDays(days, salaries, { policies }) : null, revision: c.revision ?? 0, ...(jonathanComparison ? { jonathanComparison } : {}) }
    })
    const settings = data.settings.find(row => row.id === 'normativeMonitor') ?? null
    const customFields = data.settings.find(row => row.id === 'customFields')?.value ?? emptyCustomFields()
    data.settlements = data.settlements.map(s => {
      const receipts = data.payrollEntries.filter(e => e.kind === 'settlementPayment' && e.settlementId === s.id && e.personId === s.personId)
      return { ...s, reconciliation: reconcileSettlementReceipts(settlementLines(s), receipts) }
    })
    const forecast = moneyAllowed ? payrollForecast({ people, contracts: forecastContracts(data.contracts, data.compensation, people), entries: forecastEntries(cases, data.payrollEntries), start: payload.start ?? now.slice(0, 10), companyId: company }) : []
    const authorizedCompanies = [company]
    if (payload.consolidate && moneyAllowed) for (const tenant of await db.collection('tenants').listDocuments()) {
      if (tenant.id === company) continue
      const other = (await tx.get(tenant.collection('members').doc(actor.uid))).data()
      if (!other || other.status !== 'active' || other.uid !== actor.uid || !['GH', 'Gerencia', 'Superadministrador'].includes(other.role) || other.allowedCommands && !other.allowedCommands.includes('payrollRead') || other.allowedAreas && !['people', 'contracts', 'compensation', 'payments'].every(a => other.allowedAreas.includes(a))) continue
      const foreignPeople = latest(await list(tx, db, tenant.id, 'people'))
      const comp = await list(tx, db, tenant.id, 'compensation')
      for (const p of foreignPeople) Object.assign(p, comp.filter(c => c.personId === (p.entityId ?? p.id)).sort((a, b) => (b.revision ?? 0) - (a.revision ?? 0))[0]?.fields ?? {})
      forecast.push(...payrollForecast({ people: foreignPeople, contracts: forecastContracts(await list(tx, db, tenant.id, 'contracts'), comp, foreignPeople), entries: await list(tx, db, tenant.id, 'payrollEntries'), start: payload.start ?? now.slice(0, 10), companyId: tenant.id }))
      authorizedCompanies.push(tenant.id)
    }
    return { ...data, people, contracts: latest(data.contracts), cases, history: data.payrollHistory, templates: defaultSchedules.map(template => { const saved = latest(data.scheduleTemplates).find(row => row.entityId === template.id); return saved ? { ...saved, week: JSON.parse(saved.weekJson), exceptions: JSON.parse(saved.exceptionsJson) } : template }), forecast, authorizedCompanies, monitor: settings, customFields, companyId: company }
  }
  const action = payload.action
  const allowedArea = { person: 'people', contract: 'contracts', correctHours: 'pilotCases', template: 'schedules', settlement: 'settlements', review: 'settlements', closeSettlement: 'settlements', entry: 'payments', novelty: 'settlements', document: 'contracts', resolve: 'anomalies', catalog: payload.area === 'employers' ? 'people' : payload.area }[action]
  if (!allowedArea) throw new Error('Acción inválida')
  checkArea(membership, allowedArea)
  const history = changes => tx.create(ref(db, company, 'payrollHistory', payload.eventId), clean({ id: payload.eventId, companyId: company, actorUid: actor.uid, actorLabel: membership.label ?? actor.role, at: now, action, ...changes }))
  if (action === 'catalog') {
    if (!['employers', 'projects', 'sites'].includes(payload.area)) throw new Error('Catálogo inválido')
    requireText(payload.record?.label, 'Nombre')
    const id = payload.record.id ?? payload.eventId
    if (!/^[a-zA-Z0-9-]{1,100}$/.test(id)) throw new Error('Referencia inválida')
    const target = ref(db, company, payload.area, id)
    const previous = await tx.get(target)
    if ((previous.data()?.revision ?? 0) !== (payload.expectedRevision ?? 0)) throw new Error('El registro cambió')
    const siblings = await list(tx, db, company, payload.area)
    if (siblings.some(row => row.id !== id && identityKey(row.label) === identityKey(payload.record.label))) throw new Error('Ya existe un registro con ese nombre')
    const cfSnap = await tx.get(ref(db, company, 'settings', 'customFields'))
    const cfDefs = cfSnap.exists ? cfSnap.data().value?.[payload.area] ?? [] : []
    const customFields = sanitizeCustomFieldValues(cfDefs, payload.record.customFields)
    const result = { id, companyId: company, label: payload.record.label, description: String(payload.record.description ?? '').slice(0, 500), ...(Object.keys(customFields).length ? { customFields } : {}), revision: (previous.data()?.revision ?? 0) + 1, createdAt: now }
    tx.set(target, result)
    history({ before: previous.data() ?? null, after: result })
    return result
  }
  if (action === 'person' || action === 'contract') {
    const input = payload.record ?? {}
    requireText(input.label, 'Nombre')
    const area = action === 'person' ? 'people' : 'contracts'
    const entityId = input.entityId ?? input.id ?? payload.eventId
    if (!/^[a-zA-Z0-9-]{1,100}$/.test(entityId)) throw new Error('Referencia inválida')
    const pointer = await tx.get(ref(db, company, `${area}Current`, entityId))
    const previous = pointer.exists ? (await tx.get(ref(db, company, area, pointer.data().versionId))).data() : null
    if ((payload.expectedRevision ?? 0) !== (previous?.revision ?? 0)) throw new Error('La ficha cambió; actualiza la versión antes de guardar')
    for (const key of numericFields) if (input[key] !== undefined && input[key] !== null && (!Number.isFinite(input[key]) || input[key] < 0)) throw new Error(`Valor inválido: ${key}`)
    if (action === 'contract' && numericFields.some(k => input[k] !== undefined)) checkArea(membership, 'compensation')
    if (input.validFrom && !/^\d{4}-\d{2}-\d{2}$/.test(input.validFrom)) throw new Error('Fecha inválida')
    if (action === 'contract' && !input.personId) throw new Error('Selecciona la persona')
    if (action === 'contract') {
      const pointer = await tx.get(ref(db, company, 'peopleCurrent', input.personId))
      if (!pointer.exists) throw new Error('Persona inexistente en esta empresa')
    }
    if (action === 'person') {
      const catalogs = {
        Empresa: latest(await list(tx, db, company, 'employers')),
        Proyecto: latest(await list(tx, db, company, 'projects')),
        Sede: latest(await list(tx, db, company, 'sites'))
      }
      for (const [key, label] of [['employer', 'Empresa'], ['project', 'Proyecto'], ['site', 'Sede']]) {
        if (!previous && !input[key]) throw new Error(`${label} obligatorio: créalo primero en Configuración`)
        if (input[key] !== undefined && !catalogs[label].some(row => identityKey(row.label) === identityKey(input[key]))) throw new Error(`${label} no existe en Configuración`)
      }
    }
    if (input.ownerUid) {
      const account = await tx.get(ref(db, company, 'members', input.ownerUid))
      if (!account.exists || account.data().status !== 'active') throw new Error('Selecciona una cuenta activa de esta empresa')
    }
    if (action === 'person' && input.document) {
      const existing = latest(await list(tx, db, company, 'people'))
      if (existing.some(p => (p.entityId ?? p.id) !== entityId && identityKey(p.document) === identityKey(input.document) && identityKey(p.employer) === identityKey(input.employer))) throw new Error('Ya existe este documento en esa empresa')
    }
    if (input.salaryCoversRestOrdinary !== undefined && typeof input.salaryCoversRestOrdinary !== 'boolean') throw new Error('Indicador de salario dominical inválido')
    const cfSnap = await tx.get(ref(db, company, 'settings', 'customFields'))
    const cfDefs = cfSnap.exists ? cfSnap.data().value?.[area] ?? [] : []
    const customFields = sanitizeCustomFieldValues(cfDefs, input.customFields ?? previous?.customFields)
    const result = clean({ ...previous, ...Object.fromEntries(['label', 'document', 'employer', 'validFrom', 'validTo', 'ownerUid', 'project', 'site', 'scheduleTemplateId', 'scheduleValidFrom', 'personId', 'mode', 'salaryCoversRestOrdinary', ...(action === 'contract' ? numericFields : [])].filter(k => input[k] !== undefined).map(k => [k, input[k]])), ...(Object.keys(customFields).length ? { customFields } : {}), id: payload.eventId, entityId, ownerUid: input.ownerUid ?? previous?.ownerUid ?? '', revision: (previous?.revision ?? 0) + 1, companyId: company, actorUid: actor.uid, createdAt: now })
    if (action === 'person' && numericFields.some(k => input[k] !== undefined)) {
      checkArea(membership, 'compensation')
      const previousComp = (await list(tx, db, company, 'compensation')).filter(c => c.personId === entityId).sort((a, b) => (b.revision ?? 0) - (a.revision ?? 0))[0]
      if (input.salaryValidFrom && !/^\d{4}-\d{2}-\d{2}$/.test(input.salaryValidFrom)) throw new Error('Vigencia salarial inválida')
      tx.create(ref(db, company, 'compensation', payload.eventId), clean({ id: payload.eventId, companyId: company, ownerUid: result.ownerUid, personId: entityId, revision: result.revision, validFrom: input.salaryValidFrom || now.slice(0, 10), fields: { ...(previousComp?.fields ?? {}), ...Object.fromEntries(numericFields.filter(k => input[k] !== undefined).map(k => [k, input[k]])) }, createdAt: now }))
    }
    tx.create(ref(db, company, area, payload.eventId), result)
    tx.set(ref(db, company, `${area}Current`, entityId), { companyId: company, versionId: payload.eventId })
    history({ personId: action === 'person' ? entityId : input.personId, before: previous ?? null, after: result })
    return result
  }
  if (action === 'correctHours') {
    requireText(payload.reason, 'Motivo')
    const target = await tx.get(ref(db, company, 'pilotCases', payload.caseId))
    if (!target.exists) throw new Error('Expediente inexistente')
    const original = target.data()
    if (original.method !== 'punch-recalculation-v2') throw new Error('Edita la revisión de marcaciones')
    if ((original.revision ?? 0) !== payload.expectedRevision) throw new Error('Las horas cambiaron; actualiza antes de guardar')
    if (!Array.isArray(payload.changes) || !payload.changes.length || payload.changes.length > 200) throw new Error('Selecciona entre 1 y 200 fechas')
    const ids = new Set(original.days.map(d => d.id))
    const leaveChanges = new Map()
    const punchChanges = new Map()
    for (const change of payload.changes) {
      if (change.leaveType !== undefined) {
        if (change.leaveType !== null && !['paid', 'unpaid'].includes(change.leaveType)) throw new Error('Tipo de permiso inválido')
        if (!/^\d{4}-\d{2}-\d{2}$/.test(change.date ?? '') && !ids.has(change.id)) throw new Error('Fecha de permiso inválida')
        if (change.leaveMinutes !== undefined && (!Number.isSafeInteger(change.leaveMinutes) || change.leaveMinutes < 0 || change.leaveMinutes > 1440)) throw new Error('Minutos de permiso inválidos')
        leaveChanges.set(change.id ?? `leave-${change.date}`, change)
      } else {
        if (!ids.has(change.id)) throw new Error('Fecha ajena al expediente')
        punchChanges.set(change.id, Object.fromEntries(['arrival', 'lunchOut', 'lunchIn', 'departure'].map(k => [k, change[k] || null])))
      }
    }
    const merged = original.days.map(day => {
      const leave = leaveChanges.get(day.id) ?? [...leaveChanges.values()].find(c => c.date === day.date)
      if (leave) {
        if (leave.leaveType === null && !day.hasPunch) return null
        return { ...day, leaveType: leave.leaveType, leaveMinutes: leave.leaveType === 'paid' ? (leave.leaveMinutes ?? 480) : 0 }
      }
      return { ...day, ...(punchChanges.get(day.id) ?? {}) }
    }).filter(Boolean)
    for (const leave of leaveChanges.values()) {
      if (leave.leaveType === null || merged.some(d => d.id === leave.id || d.date === leave.date)) continue
      merged.push({ id: leave.id || `leave-${leave.date}`, date: leave.date, hasPunch: false, sourceRef: 'Permiso registrado en plataforma', leaveType: leave.leaveType, leaveMinutes: leave.leaveType === 'paid' ? (leave.leaveMinutes ?? 480) : 0 })
    }
    const peopleVersions = await list(tx, db, company, 'people')
    const person = latest(peopleVersions).find(p => (p.entityId ?? p.id) === original.personId)
    const schedulePolicy = schedulePolicyForCase(merged, person, peopleVersions, await list(tx, db, company, 'scheduleTemplates'), await list(tx, db, company, 'versions'), { weeklyOnlyDefault: /\b(?:jonathan|jhonatan)\b/i.test(original.name ?? '') })
    const updated = recalculateDays(merged, schedulePolicy)
    if (updated.some(day => punchChanges.has(day.id) && day.flags.some(f => /incompleta|Orden/.test(f)))) throw new Error('Revisa el orden y completa los pares de horas')
    tx.update(target.ref, clean({ days: updated, revision: (original.revision ?? 0) + 1, updatedAt: now }))
    const touchedIds = new Set([...punchChanges.keys(), ...leaveChanges.keys()])
    const affectedWeeks = new Set(updated.filter(d => touchedIds.has(d.id) || [...leaveChanges.values()].some(l => l.date === d.date)).map(d => d.week))
    history({ personId: original.personId ?? null, caseId: payload.caseId, reason: payload.reason, before: original.days.filter(d => affectedWeeks.has(d.week ?? updated.find(row => row.id === d.id)?.week)), after: updated.filter(d => affectedWeeks.has(d.week)) })
    return { revision: (original.revision ?? 0) + 1, days: updated }
  }
  if (action === 'template') {
    const input = payload.record
    requireText(input?.label, 'Nombre del horario')
    if (!Array.isArray(input.week) || input.week.length !== 7 || !/^\d{4}-\d{2}-\d{2}$/.test(input.validFrom)) throw new Error('Completa semana y vigencia')
    if (input.dailyOrdinaryMinutes !== undefined && (!input.flexible || !Number.isSafeInteger(input.dailyOrdinaryMinutes) || input.dailyOrdinaryMinutes < 240 || input.dailyOrdinaryMinutes > 540)) throw new Error('La jornada flexible diaria debe estar entre 4 y 9 horas')
    for (const blocks of [...input.week, ...(input.exceptions ?? []).map(e => e.blocks)]) {
      let end = -1
      for (const block of blocks) {
        if (!Array.isArray(block) || block.length !== 2 || toMinutes(block[0]) === null || toMinutes(block[1]) === null || toMinutes(block[0]) >= toMinutes(block[1]) || toMinutes(block[0]) < end) throw new Error('Bloques horarios inválidos')
        end = toMinutes(block[1])
      }
    }
    const id = input.entityId ?? input.id
    const versions = await list(tx, db, company, 'scheduleTemplates')
    const previous = latest(versions).find(row => row.entityId === id)
    if ((payload.expectedRevision ?? 0) !== (previous?.revision ?? 0)) throw new Error('El horario cambió; actualiza')
    const { week, exceptions = [], ...fields } = input
    const result = clean({ ...fields, weekJson: JSON.stringify(week), exceptionsJson: JSON.stringify(exceptions), id: payload.eventId, entityId: id, companyId: company, revision: (previous?.revision ?? 0) + 1, createdAt: now, actorUid: actor.uid })
    tx.create(ref(db, company, 'scheduleTemplates', payload.eventId), result)
    history({ before: previous ?? null, after: result })
    return result
  }
  if (action === 'settlement') {
    const input = payload.record
    requireText(input?.personId, 'Persona')
    if ((input.integral || input.deriveFromLedger) && input.caseId) throw new Error('Registra las horas como otro valor documentado para evitar sumarlas dos veces')
    const person = latest(await list(tx, db, company, 'people')).find(p => (p.entityId ?? p.id) === input.personId)
    if (!person) throw new Error('Persona inexistente')
    let previous = null
    if (input.adjustmentOf) {
      previous = (await tx.get(ref(db, company, 'settlements', input.adjustmentOf))).data()
      if (!previous || previous.personId !== input.personId) throw new Error('La comparación anterior no corresponde a la persona')
    }
    const policies = await list(tx, db, company, 'versions')
    const policyVersion = policies.filter(v => v.key === 'enginePolicy' && v.state === 'Aprobada' && v.validFrom <= (input.date ?? now.slice(0, 10))).sort((a, b) => b.validFrom.localeCompare(a.validFrom) || String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')))[0]
    const rules = policyVersion?.value ?? {}
    let derived = null, sourceFingerprint = null
    if (input.deriveFromLedger) {
      for (const area of ['contracts', 'compensation', 'payments']) checkArea(membership, area)
      if (!input.date) throw new Error('Indica la fecha de corte')
      if (!input.coverage || typeof input.coverage !== 'object' || ['salary', 'variable', 'novelties', 'payments', 'earnings', 'deductions'].some(key => input.coverage[key] !== undefined && typeof input.coverage[key] !== 'boolean')) throw new Error('Cobertura de expediente inválida')
      const contracts = await list(tx, db, company, 'contracts'), compensation = await list(tx, db, company, 'compensation')
      const entries = await list(tx, db, company, 'payrollEntries'), novelties = await list(tx, db, company, 'novelties')
      const own = { contracts: contracts.filter(v => v.personId === input.personId), compensation: compensation.filter(v => v.personId === input.personId), entries: entries.filter(v => v.personId === input.personId), novelties: novelties.filter(v => v.personId === input.personId) }
      sourceFingerprint = ledgerFingerprint(own)
      derived = deriveSettlementFromLedger({ personId: input.personId, date: input.date, contracts: forecastContracts(own.contracts, own.compensation, [person]), entries: own.entries, novelties: own.novelties, coverage: input.coverage ?? {} })
    }
    const integralInput = derived?.integral ?? input.integral
    const integralResult = integralInput ? comprehensiveSettlement(integralInput, rules) : null
    const concepts = integralResult ? integralResult.concepts : settlementComparison(input, rules)
    if (integralResult && previous) for (const concept of concepts) {
      const prior = previous.concepts?.find(c => c.key === concept.key)?.calculatedCop
      concept.previousCop = Number.isFinite(prior) ? prior : null
      concept.differenceCop = Number.isFinite(prior) && Number.isFinite(concept.calculatedCop) ? concept.calculatedCop - prior : null
    }
    let workSnapshot = null
    if (input.caseId) {
      if (!input.periodFrom || !input.date || input.periodFrom > input.date) throw new Error('Completa el período de horas')
      const source = await tx.get(ref(db, company, 'pilotCases', input.caseId))
      const c = source.data()
      if (!c || c.method !== 'punch-recalculation-v2' || !(c.personId === input.personId || person.sourceCaseId && person.sourceCaseId === c.sourceCaseId)) throw new Error('Las horas no corresponden a esta persona')
      const days = recalculateDays(c.days, schedulePolicyForCase(c.days, person, await list(tx, db, company, 'people'), await list(tx, db, company, 'scheduleTemplates'), policies)).filter(d => d.date >= input.periodFrom && d.date <= input.date)
      const salaries = forecastContracts(await list(tx, db, company, 'contracts'), await list(tx, db, company, 'compensation'), [person]).filter(c => c.personId === input.personId)
      workSnapshot = { ...priceWorkDays(days, salaries, { policies }), caseId: c.id, revision: c.revision ?? 0 }
      const previousCop = Number.isFinite(input.previous?.extras) ? input.previous.extras : null
      concepts.push({ key: 'extras', label: 'Extras y recargos de marcaciones', calculatedCop: workSnapshot.totalCop, previousCop, differenceCop: previousCop !== null && workSnapshot.totalCop !== null ? workSnapshot.totalCop - previousCop : null, review: workSnapshot.totalCop === null ? 'Falta información' : 'Revisar', formula: 'Detalle diario de marcaciones y salarios vigentes. Es una propuesta, no un pago ni una obligación duplicada.' })
    }
    const result = clean({ ...input, integral: integralInput, derived, sourceFingerprint, concepts, integralResult, workSnapshot, ruleVersions: policies.filter(v => v.state === 'Aprobada' && v.validFrom <= (input.date ?? now.slice(0, 10))).map(v => v.id).sort(), policyVersionId: policyVersion?.id ?? null, calculationVersion: integralResult?.version ?? 'work-minutes-2026-12-04', id: payload.eventId, companyId: company, state: 'Revisar', historical: Boolean(input.historical), paidCop: null, actorUid: actor.uid, createdAt: now })
    tx.create(ref(db, company, 'settlements', payload.eventId), result)
    history({ personId: input.personId, after: result })
    return result
  }
  if (action === 'review') {
    requireText(payload.note, 'Observación')
    if (!['Conforme', 'Revisar', 'Falta información'].includes(payload.state)) throw new Error('Estado inválido')
    const target = await tx.get(ref(db, company, 'settlements', payload.targetId))
    if (!target.exists) throw new Error('Liquidación inexistente')
    const original = target.data()
    if ((original.revision ?? 0) !== (payload.expectedRevision ?? 0)) throw new Error('La revisión cambió')
    const concepts = (original.concepts ?? []).map(c => c.key === payload.key ? { ...c, review: payload.state, note: payload.note } : c)
    const closed = ['APROBADA', 'Cerrada'].includes(original.state)
    if (closed) tx.create(ref(db, company, 'settlements', payload.eventId), clean({ ...original, id: payload.eventId, concepts, state: 'Revisar', revision: 1, adjustmentOf: original.id, createdAt: now, actorUid: actor.uid }))
    else tx.update(target.ref, { concepts, revision: (original.revision ?? 0) + 1 })
    history({ personId: original.personId, before: original.concepts, after: concepts })
    return { concepts }
  }
  if (action === 'closeSettlement') {
    const target = await tx.get(ref(db, company, 'settlements', payload.targetId))
    const original = target.data()
    if (!original || (original.revision ?? 0) !== (payload.expectedRevision ?? 0)) throw new Error('La revisión cambió')
    if (['APROBADA', 'Cerrada'].includes(original.state)) throw new Error('La liquidación ya está cerrada')
    if (!original.concepts?.length || original.concepts.some(c => c.review !== 'Conforme' || !Number.isFinite(c.calculatedCop)) || original.integralResult && !Number.isFinite(original.integralResult.netCop)) throw new Error('Revisa los conceptos y completa la información antes del cierre')
    if (original.ruleVersions) {
      const rules = (await list(tx, db, company, 'versions')).filter(v => v.state === 'Aprobada' && v.validFrom <= (original.date ?? original.createdAt.slice(0, 10))).map(v => v.id).sort()
      if (JSON.stringify(rules) !== JSON.stringify(original.ruleVersions)) throw new Error('Las reglas cambiaron; recalcula la liquidación antes del cierre')
    }
    if (original.workSnapshot) {
      const hours = await tx.get(ref(db, company, 'pilotCases', original.workSnapshot.caseId))
      if ((hours.data()?.revision ?? 0) !== original.workSnapshot.revision) throw new Error('Las horas cambiaron; recalcula la comparación antes de cerrar')
    }
    if (original.sourceFingerprint) {
      const own = Object.fromEntries(await Promise.all(['contracts', 'compensation', 'payrollEntries', 'novelties'].map(async area => [area === 'payrollEntries' ? 'entries' : area, (await list(tx, db, company, area)).filter(v => v.personId === original.personId)])))
      if (ledgerFingerprint(own) !== original.sourceFingerprint) throw new Error('El expediente cambió; recalcula la liquidación antes del cierre')
    }
    const result = { state: 'Cerrada', closedAt: now, closedBy: actor.uid, revision: (original.revision ?? 0) + 1 }
    tx.update(target.ref, result)
    history({ personId: original.personId, before: original, after: { ...original, ...result } })
    return result
  }
  if (action === 'resolve') {
    requireText(payload.reason, 'Motivo')
    const target = await tx.get(ref(db, company, 'anomalies', payload.targetId))
    if (!target.exists) throw new Error('Pendiente inexistente')
    if (!['Abierta', 'En revisión'].includes(target.data().state)) throw new Error('La anomalía ya se resolvió')
    tx.update(target.ref, { state: 'Resuelta' })
    const result = { id: payload.eventId, companyId: company, targetId: payload.targetId, ownerUid: target.data().ownerUid ?? '', outcome: 'Resuelta', reason: payload.reason, actorUid: actor.uid, decidedAt: now }
    tx.create(ref(db, company, 'decisions', payload.eventId), result)
    history({ before: target.data(), after: result })
    return result
  }
  if (action === 'entry' || action === 'document' || action === 'novelty') {
    const input = payload.record
    requireText(input?.personId, 'Persona')
    const people = latest(await list(tx, db, company, 'people'))
    if (!people.some(p => (p.entityId ?? p.id) === input.personId)) throw new Error('Persona inexistente')
    const result = clean({ ...input, id: payload.eventId, companyId: company, actorUid: actor.uid, createdAt: now })
    if (action === 'entry' && (!Number.isSafeInteger(input.amountCop) || input.amountCop < 0)) throw new Error('Importe inválido')
    if (action === 'entry') {
      if (!['payment', 'settlementPayment', 'extras', 'cost', 'salaryEarning', 'benefitPayment', 'pendingEarning', 'deduction'].includes(input.kind) || !/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new Error('Completa fecha y concepto')
      requireText(input.reason, 'Comprobante o motivo')
      if (input.kind === 'salaryEarning' && (input.salaryFactor !== true || input.state !== 'Confirmada')) throw new Error('Confirma el devengo y su factor salarial')
      if (['pendingEarning', 'deduction'].includes(input.kind) && input.state !== 'Confirmada') throw new Error('Confirma el valor pendiente o la deducción')
      if (input.kind === 'benefitPayment' && (!['cesantias', 'intereses', 'prima', 'vacaciones'].includes(input.benefitKey) || !/^\d{4}-\d{2}-\d{2}$/.test(input.periodFrom) || !/^\d{4}-\d{2}-\d{2}$/.test(input.periodTo) || input.periodFrom > input.periodTo)) throw new Error('Completa concepto y período del pago')
      if (input.settlementId) {
        checkArea(membership, 'settlements')
        if (input.kind !== 'settlementPayment' || !/^[a-zA-Z0-9-]{1,150}$/.test(input.settlementId)) throw new Error('Referencia de liquidación inválida')
        const settlement = (await tx.get(ref(db, company, 'settlements', input.settlementId))).data()
        if (!settlement || settlement.personId !== input.personId) throw new Error('La liquidación no corresponde a esta persona')
      }
      if (input.allocations) {
        if (input.kind !== 'settlementPayment' || !input.settlementId || typeof input.allocations !== 'object' || Array.isArray(input.allocations)) throw new Error('Distribución de pago inválida')
        const settlement = (await tx.get(ref(db, company, 'settlements', input.settlementId))).data()
        const keys = new Set(settlementLines(settlement).map(c => c.key))
        const lines = Object.entries(input.allocations)
        if (!lines.length || lines.some(([key, value]) => !keys.has(key) || !Number.isSafeInteger(value) || value < 0) || lines.reduce((sum, [, value]) => sum + value, 0) !== input.amountCop) throw new Error('Distribución de pago inválida')
      }
      if (['payment', 'settlementPayment', 'benefitPayment'].includes(input.kind)) {
        requireText(input.reference, 'Referencia única del comprobante')
        result.reference = input.reference.trim()
        const receiptKey = createHash('sha256').update(result.reference.normalize('NFKC').toUpperCase()).digest('hex')
        const pointer = ref(db, company, 'paymentReferences', receiptKey)
        if ((await tx.get(pointer)).exists) throw new Error('Esta referencia ya está registrada; revisa el comprobante existente')
        tx.create(pointer, { entryId: payload.eventId, createdAt: now })
      }
    }
    if (action === 'novelty' && (!['vacation', 'unpaidLeave'].includes(input.kind) || !/^\d{4}-\d{2}-\d{2}$/.test(input.from) || !/^\d{4}-\d{2}-\d{2}$/.test(input.to) || input.from > input.to || input.state !== 'Confirmada' || !Number.isSafeInteger(input.days) || input.days < 0 || input.days > (Date.parse(`${input.to}T12:00:00Z`) - Date.parse(`${input.from}T12:00:00Z`)) / 86400000 + 1)) throw new Error('Completa novedad confirmada, fechas y días')
    if (action === 'document') {
      if (!input.name || typeof input.base64 !== 'string' || input.base64.length > 600000 || !['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'].includes(input.mime)) throw new Error('Adjunta PDF/DOCX de hasta 450 KB')
      result.sha256 = createHash('sha256').update(Buffer.from(input.base64, 'base64')).digest('hex')
    }
    tx.create(ref(db, company, action === 'entry' ? 'payrollEntries' : action === 'novelty' ? 'novelties' : 'documents', payload.eventId), result)
    history({ personId: input.personId, after: action === 'document' ? { name: input.name, sha256: result.sha256 } : result })
    return result
  }
  throw new Error('Acción no implementada')
}

async function commitImport({ tx, db, actor, membership, payload, now }) {
  checkArea(membership, 'imports')
  const company = payload.companyId
  if (!Array.isArray(payload.rowIds) || !payload.rowIds.length || payload.rowIds.length > 100 || new Set(payload.rowIds).size !== payload.rowIds.length) throw new Error('Selecciona hasta 100 filas diferentes por carga')
  const batch = await tx.get(ref(db, company, 'importBatches', payload.batchId))
  if (!batch.exists) throw new Error('Previsualización inexistente')
  const previews = []
  for (const id of payload.rowIds) {
    if (!/^[a-zA-Z0-9-]{1,100}$/.test(id)) throw new Error('Fila inválida')
    const snap = await tx.get(db.doc(`tenants/${company}/importBatches/${payload.batchId}/rows/${id}`))
    if (!snap.exists || snap.data().errors.length) throw new Error('La fila requiere corrección antes de importar')
    previews.push(snap.data())
  }
  const peopleVersions = await list(tx, db, company, 'people')
  const existingPeople = latest(peopleVersions)
  const existingEntries = await list(tx, db, company, 'payrollEntries')
  const existingCases = await list(tx, db, company, 'pilotCases')
  const existingSettlements = await list(tx, db, company, 'settlements')
  const existingComp = await list(tx, db, company, 'compensation')
  const done = new Set([...existingEntries, ...peopleVersions, ...existingSettlements].map(r => r.importRowId))
  for (const row of previews) if ((await tx.get(ref(db, company, 'importedRows', row.id))).exists) done.add(row.id)
  for (const c of existingCases) for (const d of c.days ?? []) if (d.importRowId) done.add(d.importRowId)
  if (batch.data().kind === 'hours') {
    const dates = new Set()
    for (const row of previews.filter(row => !done.has(row.id))) {
      const key = `${row.personId}:${row.record.date}`
      if (dates.has(key)) throw new Error('El lote contiene dos filas de horas para la misma fecha y persona')
      dates.add(key)
    }
  }
  let added = 0
  const cases = new Map()
  for (const row of previews) {
    if (done.has(row.id)) continue
    const record = row.record
    const kind = batch.data().kind
    checkArea(membership, kind === 'people' ? 'people' : kind === 'hours' ? 'pilotCases' : kind === 'settlements' ? 'settlements' : 'payments')
    if (kind === 'people') {
      const matched = record.document ? existingPeople.find(p => identityKey(p.document) === identityKey(record.document) && identityKey(p.employer) === identityKey(record.employer)) : null
      if ((matched?.revision ?? 0) !== (row.expectedPersonRevision ?? 0)) throw new Error('La ficha cambió; actualiza la revisión del archivo antes de importar')
      const id = matched?.entityId ?? `person-${row.id.slice(0, 65)}`
    const basic = Object.fromEntries(Object.entries(record).filter(([key]) => !numericFields.includes(key)))
    const { cellsJson: _privateCells, ...sourceReference } = row.source
      const result = clean({ ...matched, ...basic, label: record.label, ownerUid: matched?.ownerUid ?? '', companyId: company, id: row.id, entityId: id, revision: (matched?.revision ?? 0) + 1, source: sourceReference, importRowId: row.id, createdAt: now })
      if (numericFields.some(key => Number.isFinite(record[key]))) {
        checkArea(membership, 'compensation')
        const prior = existingComp.filter(c => c.personId === id).sort((a, b) => (b.revision ?? 0) - (a.revision ?? 0))[0]
        tx.create(ref(db, company, 'compensation', row.id), clean({ id: row.id, companyId: company, ownerUid: result.ownerUid, personId: id, revision: result.revision, fields: { ...(prior?.fields ?? {}), ...Object.fromEntries(numericFields.filter(key => Number.isFinite(record[key])).map(key => [key, record[key]])) }, createdAt: now }))
      }
      tx.create(ref(db, company, 'people', row.id), result)
      tx.set(ref(db, company, 'peopleCurrent', id), { companyId: company, versionId: row.id })
      const currentIndex = existingPeople.findIndex(p => (p.entityId ?? p.id) === id)
      if (currentIndex === -1) existingPeople.push(result)
      else existingPeople[currentIndex] = result
    } else {
      const person = existingPeople.find(p => (p.entityId ?? p.id) === row.personId)
      if (!person) throw new Error('Empleado inexistente')
      if (kind === 'hours') {
        const caseId = `imported-${row.personId}`
        const current = existingCases.find(c => c.id === caseId)
        if ((current?.revision ?? 0) !== (row.expectedCaseRevision ?? 0)) throw new Error('Las horas cambiaron; actualiza la revisión del archivo antes de importar')
        const previous = cases.get(caseId) ?? (current ? structuredClone(current) : { id: caseId, name: `${person.label} · horas importadas`, method: 'punch-recalculation-v2', personId: row.personId, companyId: company, ownerUid: person.ownerUid ?? '', sources: [], days: [], payroll: { salaryCop: null, paidCop: null }, revision: 0 })
        const day = { ...record, id: row.id, importRowId: row.id, sourceRef: `${row.source.sheet}!fila ${row.row}`, sourceId: row.source.sha256.slice(0, 20) }
        previous.days = [...previous.days.filter(d => d.date !== record.date), day]
        if (!previous.sources.some(s => s.sha256 === row.source.sha256)) previous.sources.push({ id: day.sourceId, sha256: row.source.sha256, name: row.source.name, format: '.xlsx' })
        cases.set(caseId, previous)
      } else if (kind === 'settlements') {
        const previous = Object.fromEntries(['cesantias', 'intereses', 'prima', 'vacaciones'].filter(k => Number.isFinite(record[k])).map(k => [k, record[k]]))
        tx.create(ref(db, company, 'settlements', row.id), clean({ ...record, id: row.id, personId: row.personId, companyId: company, historical: true, state: 'Revisar', source: row.source, importRowId: row.id, concepts: settlementComparison({ ...record, previous }), paidCop: null, createdAt: now }))
      } else tx.create(ref(db, company, 'payrollEntries', row.id), clean({ ...record, id: row.id, personId: row.personId, companyId: company, kind: 'historicalPayroll', source: row.source, importRowId: row.id, paidCop: null, createdAt: now }))
    }
    tx.create(ref(db, company, 'importedRows', row.id), { companyId: company, batchId: payload.batchId, rowId: row.id, personId: row.personId ?? null, importedAt: now })
    done.add(row.id)
    added++
  }
  const after = [...cases.values()].map(c => clean({ ...c, days: recalculateDays(c.days), revision: c.revision + 1, importedAt: now }))
  for (const c of after) tx.set(ref(db, company, 'pilotCases', c.id), c)
  tx.update(batch.ref, { lastImportedAt: now, importedRows: (batch.data().importedRows ?? 0) + added })
  tx.create(ref(db, company, 'payrollHistory', payload.eventId), { id: payload.eventId, companyId: company, action: 'import', actorUid: actor.uid, at: now, batchId: payload.batchId, rowIds: payload.rowIds, added, before: existingCases.filter(c => cases.has(c.id)), after })
  return { added, skipped: previews.length - added }
}
