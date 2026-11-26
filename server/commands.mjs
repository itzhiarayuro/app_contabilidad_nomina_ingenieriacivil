import { createServer } from 'node:http'
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { projectRun, projectSettlement } from '../shared/calculation.mjs'
import { createHash } from 'node:crypto'
import { commandRoles as roles, profileAreas } from '../shared/access.mjs'

const idPattern = /^[a-zA-Z0-9-]{1,100}$/
const requireText = (value, label) => {
  if (typeof value !== 'string' || !value.trim() || value.length > 500) throw new Error(`${label} obligatorio`)
}
const cop = amount => {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error('COP entero inválido')
}
const doc = (db, company, area, id) => db.doc(`tenants/${company}/${area}/${id}`)
const date = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value) throw new Error('Fecha de vigencia inválida')
}
const records = async (tx, db, company, area) => (await tx.get(db.collection(`tenants/${company}/${area}`))).docs.map(s => s.data())
const current = async (tx, db, company, area, id) => {
  const pointer = await tx.get(doc(db, company, `${area}Current`, id))
  return pointer.exists ? (await tx.get(doc(db, company, area, pointer.data().versionId))).data() : null
}
const unlocked = async (tx, db, company, contractId) => {
  if ((await tx.get(doc(db, company, 'settlementLocks', contractId))).exists) throw new Error('Contrato bloqueado por liquidación aprobada')
}
const importable = async (tx, db, company, rows) => {
  const contracts = await records(tx, db, company, 'contracts')
  for (const row of rows) {
    if (!(await current(tx, db, company, 'people', row.personId))) throw new Error('Persona de importación inexistente')
    for (const contract of contracts.filter(x => x.personId === row.personId)) await unlocked(tx, db, company, contract.entityId)
  }
}

/** All writes use the Admin SDK and bypass rules: validate actor against server membership. */
export async function runCommand(db, clock, actor, command, payload) {
  if (!roles[command] || !payload || !idPattern.test(payload.companyId ?? '') || !idPattern.test(payload.eventId ?? '') || actor.companyId !== payload.companyId) throw new Error('Empresa/comando/ID inválido')
  const company = payload.companyId
  const membership = (await doc(db, company, 'members', actor.uid).get()).data()
  if (!membership || membership.uid !== actor.uid || membership.companyId !== company || membership.status !== 'active' || membership.role !== actor.role || !roles[command].includes(actor.role)) throw new Error('Rol sin autorización')
  if (membership.allowedCommands && !membership.allowedCommands.includes(command)) throw new Error('Comando fuera del alcance del perfil')
  if (membership.allowedAreas && command === 'report') {
    const required = { attendance: ['events'], extras: ['obligations', 'payments'], projectCosts: ['projectAssignments', 'calculationRuns'], evidence: profileAreas }
    if (!required[payload.type]?.every(area => membership.allowedAreas.includes(area))) throw new Error('Reporte fuera del alcance del perfil')
  }
  const now = clock()
  if (!Number.isFinite(Date.parse(now))) throw new Error('Reloj explícito inválido')
  const audit = doc(db, company, 'audit', payload.eventId)
  return db.runTransaction(async tx => {
    const previous = await tx.get(audit)
    if (previous.exists) {
      if (previous.data().actorUid !== actor.uid || previous.data().command !== command) throw new Error('Identificador utilizado por otro actor u otro comando')
      return previous.data().result
    }
    let result
    if (command === 'absence') {
      if (!['Incapacidad', 'Permiso', 'Vacaciones'].includes(payload.kind)) throw new Error('Tipo de novedad inválido')
      date(payload.validFrom); date(payload.validTo); requireText(payload.reason, 'Referencia del soporte')
      if (payload.validTo < payload.validFrom) throw new Error('Fechas inválidas')
      if (actor.role === 'Empleado' && payload.ownerUid && payload.ownerUid !== actor.uid) throw new Error('Solo puedes declarar una novedad propia')
      const ownerUid = actor.role === 'Empleado' ? actor.uid : payload.ownerUid
      if (!idPattern.test(ownerUid ?? '') || !(await tx.get(doc(db, company, 'members', ownerUid))).exists) throw new Error('Cuenta inválida')
      result = { id: payload.eventId, companyId: company, ownerUid, kind: payload.kind, validFrom: payload.validFrom, validTo: payload.validTo, reason: payload.reason, state: 'Pendiente de revisión', actorUid: actor.uid, createdAt: now }
      tx.create(doc(db, company, 'medical', payload.eventId), result)
    } else if (command === 'reviewAbsence') {
      requireText(payload.reason, 'Justificación')
      if (!idPattern.test(payload.targetId ?? '') || !['Confirmada', 'Requiere soporte'].includes(payload.outcome)) throw new Error('Revisión inválida')
      const target = await tx.get(doc(db, company, 'medical', payload.targetId))
      if (!target.exists || target.data().actorUid === actor.uid) throw new Error('Novedad inexistente o revisión propia')
      result = { id: payload.eventId, targetId: payload.targetId, companyId: company, ownerUid: target.data().ownerUid, outcome: payload.outcome, reason: payload.reason, actorUid: actor.uid, at: now }
      tx.create(doc(db, company, 'medicalReviews', result.id), result)
      tx.update(target.ref, { state: payload.outcome, decisionId: result.id })
    } else if (command === 'saveProfile') {
      if (!idPattern.test(payload.id ?? '') || !['Empleado', 'GH', 'Gerencia'].includes(payload.baseRole)) throw new Error('Perfil inválido')
      requireText(payload.label, 'Nombre del perfil')
      if (!Array.isArray(payload.commands) || !Array.isArray(payload.areas) || payload.commands.some(name => !roles[name]?.includes(payload.baseRole)) || payload.areas.some(area => !profileAreas.includes(area))) throw new Error('Alcances inválidos')
      result = { id: payload.id, companyId: company, label: payload.label.trim(), baseRole: payload.baseRole, commands: [...new Set(payload.commands)], areas: [...new Set(payload.areas)], actorUid: actor.uid, updatedAt: now }
      tx.set(doc(db, company, 'roleProfiles', payload.id), result)
    } else if (command === 'assignProfile') {
      if (payload.targetUid === actor.uid) throw new Error('No puedes cambiar tu propio perfil')
      if (!idPattern.test(payload.targetUid ?? '') || !idPattern.test(payload.profileId ?? '')) throw new Error('Asignación inválida')
      const profile = await tx.get(doc(db, company, 'roleProfiles', payload.profileId))
      const target = await tx.get(doc(db, company, 'members', payload.targetUid))
      if (!profile.exists || !target.exists || target.data().companyId !== company) throw new Error('Cuenta o perfil inexistente')
      const definition = profile.data()
      tx.update(target.ref, { role: definition.baseRole, profileId: definition.id, profileName: definition.label, allowedCommands: definition.commands, allowedAreas: definition.areas })
      result = { assigned: true, targetUid: payload.targetUid, profileId: definition.id }
    } else if (command === 'listAccounts') {
      result = (await records(tx, db, company, 'members')).filter(member => member.role !== 'Supervisor').map(member => ({ id: member.uid, role: member.role, label: member.label ?? member.role, profileName: member.profileName ?? null }))
    } else if (command === 'pilotPayroll') {
      cop(payload.salaryCop); requireText(payload.source, 'Fuente salarial')
      if (!payload.salaryCop || !idPattern.test(payload.caseId ?? '')) throw new Error('Base salarial inválida')
      const target = await tx.get(doc(db, company, 'pilotCases', payload.caseId))
      if (!target.exists) throw new Error('Caso inexistente')
      date(payload.validFrom)
      result = { salaryCop: payload.salaryCop, source: payload.source, validFrom: payload.validFrom, actorUid: actor.uid, at: now, paidCop: target.data().payroll.paidCop ?? null }
      tx.update(target.ref, { payroll: result })
    } else if (command === 'archiveEntity') {
      if (!['people', 'contracts', 'schedules', 'sites', 'projects'].includes(payload.area) || !idPattern.test(payload.id ?? '')) throw new Error('Entidad inválida')
      if (['people', 'contracts', 'schedules'].includes(payload.area) && actor.role !== 'GH') throw new Error('Rol sin autorización')
      date(payload.validFrom); requireText(payload.reason, 'Justificación')
      const previous = await current(tx, db, company, payload.area, payload.id)
      if (!previous || previous.state === 'ARCHIVADO' || payload.validFrom <= previous.validFrom) throw new Error('Versión vigente requerida')
      if (payload.area === 'contracts' || payload.area === 'schedules') await unlocked(tx, db, company, previous.contractId ?? previous.entityId)
      if (payload.area === 'people') {
        const linked = (await records(tx, db, company, 'contracts')).filter(x => x.personId === payload.id)
        for (const contract of linked) await unlocked(tx, db, company, contract.entityId)
      }
      result = { ...previous, id: payload.eventId, previousId: previous.id, validFrom: payload.validFrom, state: 'ARCHIVADO', reason: payload.reason, actorUid: actor.uid, createdAt: now }
      tx.create(doc(db, company, payload.area, payload.eventId), result)
      tx.set(doc(db, company, `${payload.area}Current`, payload.id), { companyId: company, versionId: payload.eventId })
    } else if (command === 'assignProject') {
      if (!idPattern.test(payload.personId ?? '') || !idPattern.test(payload.projectId ?? '')) throw new Error('Persona/proyecto inválido')
      date(payload.validFrom)
      if (!Number.isSafeInteger(payload.percent) || payload.percent < 0 || payload.percent > 100) throw new Error('Porcentaje inválido')
      const person = await current(tx, db, company, 'people', payload.personId)
      const project = await current(tx, db, company, 'projects', payload.projectId)
      if (!person || !project) throw new Error('Persona/proyecto inexistente')
      const linked = (await records(tx, db, company, 'contracts')).filter(x => x.personId === payload.personId)
      for (const contract of linked) await unlocked(tx, db, company, contract.entityId)
      const earlier = (await records(tx, db, company, 'projectAssignments')).filter(x => x.personId === payload.personId && x.projectId === payload.projectId).sort((a, b) => b.validFrom.localeCompare(a.validFrom))[0]
      if (earlier && payload.validFrom <= earlier.validFrom) throw new Error('Vigencia posterior requerida')
      result = { ...payload, id: payload.eventId, companyId: company, ownerUid: person.ownerUid, previousId: earlier?.id ?? null, actorUid: actor.uid, createdAt: now }
      tx.create(doc(db, company, 'projectAssignments', result.id), result)
    } else if (command.startsWith('upsert')) {
      const area = { upsertPerson: 'people', upsertContract: 'contracts', upsertSchedule: 'schedules', upsertSite: 'sites', upsertProject: 'projects' }[command]
      if (!idPattern.test(payload.id ?? '')) throw new Error('ID inválido')
      date(payload.validFrom)
      if (payload.validTo) { date(payload.validTo); if (payload.validTo < payload.validFrom) throw new Error('Vigencia inválida') }
      if (area === 'people') { requireText(payload.label, 'Nombre'); if (!idPattern.test(payload.ownerUid ?? '')) throw new Error('Propietario inválido') }
      if (area === 'contracts') {
        if (!idPattern.test(payload.personId ?? '') || !(await current(tx, db, company, 'people', payload.personId))) throw new Error('Persona inválida')
        cop(payload.salaryCop); cop(payload.transportCop ?? 0)
        if (!['QUINCENAL', 'MENSUAL', 'FIN_CONTRATO'].includes(payload.mode)) throw new Error('Modo inválido')
        await unlocked(tx, db, company, payload.id)
      }
      if (area === 'schedules') {
        if (!idPattern.test(payload.contractId ?? '') || !(await current(tx, db, company, 'contracts', payload.contractId))) throw new Error('Contrato inválido')
        await unlocked(tx, db, company, payload.contractId)
        for (const n of [payload.dailyMinutes, payload.weeklyMinutes]) if (!Number.isSafeInteger(n) || n < 1 || n > 10080) throw new Error('Horario inválido')
      }
      if (area === 'sites' && (![payload.latitude, payload.longitude, payload.radiusMeters].every(Number.isFinite) || Math.abs(payload.latitude) > 90 || Math.abs(payload.longitude) > 180 || payload.radiusMeters <= 0)) throw new Error('Sede inválida')
      if (area === 'projects') {
        requireText(payload.label, 'Proyecto')
        if (!Number.isSafeInteger(payload.percent) || payload.percent < 0 || payload.percent > 100) throw new Error('Porcentaje inválido')
      }
      const previous = await current(tx, db, company, area, payload.id)
      if (previous && payload.validFrom <= previous.validFrom) throw new Error('Nueva versión requiere vigencia posterior')
      if (area === 'people') {
        const linked = (await records(tx, db, company, 'contracts')).filter(x => x.personId === payload.id)
        for (const contract of linked) await unlocked(tx, db, company, contract.entityId)
      }
      if (previous?.contractId) await unlocked(tx, db, company, previous.contractId)
      const ownerUid = area === 'contracts' ? (await current(tx, db, company, 'people', payload.personId)).ownerUid : area === 'schedules' ? (await current(tx, db, company, 'contracts', payload.contractId)).ownerUid : payload.ownerUid
      result = { ...payload, companyId: company, id: payload.eventId, entityId: payload.id, previousId: previous?.id ?? null, actorUid: actor.uid, createdAt: now, ...(ownerUid ? { ownerUid } : {}) }
      tx.create(doc(db, company, area, payload.eventId), result)
      tx.set(doc(db, company, `${area}Current`, payload.id), { companyId: company, versionId: payload.eventId })
    } else if (command === 'consent') {
      requireText(payload.policyVersion, 'Política')
      result = { id: payload.eventId, ownerUid: actor.uid, policyVersion: payload.policyVersion, acceptedAt: now }
      tx.create(doc(db, company, 'consents', actor.uid), { ...result, companyId: company })
    } else if (command === 'punch') {
      const consent = await tx.get(doc(db, company, 'consents', actor.uid))
      if (!consent.exists || consent.data().policyVersion !== payload.consentVersion) throw new Error('Consentimiento vigente requerido')
      if (!['ARRIVAL', 'LUNCH_OUT', 'LUNCH_IN', 'DEPARTURE'].includes(payload.type) || !Number.isFinite(Date.parse(payload.clientAt))) throw new Error('Evento inválido')
      const activeContracts = (await records(tx, db, company, 'contracts')).filter(x => x.ownerUid === actor.uid && x.validFrom <= now.slice(0, 10) && (!x.validTo || x.validTo >= now.slice(0, 10)))
      for (const contract of activeContracts) await unlocked(tx, db, company, contract.entityId)
      const workDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now))
      const rules = (await records(tx, db, company, 'versions')).filter(x => x.key === 'laborRule' && x.validFrom <= workDate).sort((a, b) => b.validFrom.localeCompare(a.validFrom))
      const restDay = new Date(`${workDate}T12:00:00Z`).getUTCDay() === 0 || (rules[0]?.value.holidays ?? []).includes(workDate)
      const authorizations = (await records(tx, db, company, 'holidayAuthorizations')).filter(x => x.ownerUid === actor.uid && x.date === workDate)
      const incapacity = (await records(tx, db, company, 'medical')).some(x => x.ownerUid === actor.uid && x.kind === 'Incapacidad' && x.validFrom <= workDate && x.validTo >= workDate)
      const stateRef = doc(db, company, 'shiftStates', actor.uid)
      const state = await tx.get(stateRef)
      const prev = state.exists ? state.data().last : 'DEPARTURE'
      const expected = { DEPARTURE: 'ARRIVAL', ARRIVAL: 'LUNCH_OUT', LUNCH_OUT: 'LUNCH_IN', LUNCH_IN: 'DEPARTURE' }[prev]
      const invalidSequence = payload.type !== expected && !(prev === 'ARRIVAL' && payload.type === 'DEPARTURE') && !(prev === 'LUNCH_OUT' && payload.type === 'DEPARTURE')
      if (invalidSequence && payload.type !== 'ARRIVAL') {
        result = { id: payload.eventId, companyId: company, ownerUid: actor.uid, type: payload.type, clientAt: payload.clientAt, receivedAt: now, shiftId: state.data()?.shiftId ?? payload.eventId, exceptional: true }
        tx.create(doc(db, company, 'events', result.id), result)
        tx.create(doc(db, company, 'anomalies', `${result.id}-sequence`), { companyId: company, ownerUid: actor.uid, eventId: result.id, kind: 'Secuencia inválida', state: 'Abierta', actorUid: actor.uid, createdAt: now })
      } else {
        result = { id: payload.eventId, companyId: company, ownerUid: actor.uid, contractId: activeContracts.at(-1)?.entityId ?? null, type: payload.type, clientAt: payload.clientAt, receivedAt: now, shiftId: payload.type === 'ARRIVAL' ? payload.eventId : state.data().shiftId, locationState: payload.locationState ?? 'Ubicación no verificable', offline: Boolean(payload.offline) }
        tx.create(doc(db, company, 'events', result.id), result)
        tx.set(stateRef, { companyId: company, ownerUid: actor.uid, last: payload.type, shiftId: result.shiftId })
        for (const kind of [result.offline && 'Offline', result.locationState !== 'Dentro de sede' && result.locationState, prev === 'ARRIVAL' && payload.type === 'DEPARTURE' && 'Jornada sin almuerzo registrado', prev === 'LUNCH_OUT' && payload.type === 'DEPARTURE' && 'Salida definitiva desde almuerzo', prev !== 'DEPARTURE' && payload.type === 'ARRIVAL' && 'Jornada sin cerrar', restDay && !authorizations.length && 'Festivo sin autorización', incapacity && 'Conflicto incapacidad/trabajo'].filter(Boolean)) {
          tx.create(doc(db, company, 'anomalies', `${result.id}-${String(kind).normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^a-zA-Z0-9-]/g, '-')}`), { companyId: company, ownerUid: actor.uid, eventId: result.id, kind, state: 'Abierta', actorUid: actor.uid, createdAt: now })
        }
      }
    } else if (command === 'correction') {
      requireText(payload.reason, 'Justificación')
      if (!idPattern.test(payload.targetId ?? '')) throw new Error('Evento de origen inválido')
      const original = await tx.get(doc(db, company, 'events', payload.targetId))
      if (!original.exists) throw new Error('Evento de origen no existe')
      const target = original.data()
      if (target.contractId) await unlocked(tx, db, company, target.contractId)
      else {
        const contracts = await records(tx, db, company, 'contracts')
        for (const contract of contracts.filter(c => c.ownerUid === target.ownerUid)) await unlocked(tx, db, company, contract.entityId)
      }
      if (actor.role === 'Empleado' && target.ownerUid !== actor.uid) throw new Error('Corrección ajena')
      result = { id: payload.eventId, companyId: company, ownerUid: target.ownerUid, targetId: payload.targetId, reason: payload.reason, actorUid: actor.uid, state: 'Abierta', createdAt: now }
      tx.create(doc(db, company, 'corrections', result.id), result)
      tx.create(doc(db, company, 'anomalies', result.id), { ...result, kind: 'Corrección' })
    } else if (command === 'resolve') {
      requireText(payload.reason, 'Justificación')
      const anomaly = await tx.get(doc(db, company, 'anomalies', payload.targetId))
      if (!anomaly.exists || anomaly.data().actorUid === actor.uid || !['Abierta', 'En revisión'].includes(anomaly.data().state)) throw new Error('No se puede aprobar corrección propia o caso cerrado')
      const sourceId = anomaly.data().targetId ?? anomaly.data().eventId
      if (sourceId) {
        const source = await tx.get(doc(db, company, 'events', sourceId))
        if (source.exists && source.data().contractId) await unlocked(tx, db, company, source.data().contractId)
      }
      if (!['En revisión', 'Resuelta', 'Descartada'].includes(payload.outcome)) throw new Error('Estado inválido')
      result = { id: payload.eventId, targetId: payload.targetId, outcome: payload.outcome, reason: payload.reason, actorUid: actor.uid, decidedAt: now }
      tx.create(doc(db, company, 'decisions', result.id), { ...result, companyId: company, ownerUid: anomaly.data().ownerUid })
      tx.update(doc(db, company, 'anomalies', payload.targetId), { state: payload.outcome })
    } else if (command === 'config' || command === 'brand') {
      if (!idPattern.test(payload.key ?? '') || typeof payload.value !== 'object' || !payload.value) throw new Error('Configuración inválida')
      if (command === 'brand') {
        if (payload.key !== 'brand') throw new Error('Clave de marca inválida')
        requireText(payload.value.name, 'Nombre de marca')
        for (const key of ['primary', 'accent']) if (payload.value[key] && !/^#[0-9a-f]{6}$/i.test(payload.value[key])) throw new Error('Color inválido')
      }
      if (command === 'config' && payload.key === 'laborRule') {
        date(payload.validFrom)
        if (![payload.value.divisor, payload.value.extraDayPercent, payload.value.extraNightPercent].every(n => Number.isSafeInteger(n) && n >= 0 && n <= 1000) || payload.value.divisor < 1) throw new Error('Regla y porcentajes inválidos')
      }
      result = { id: payload.eventId, key: payload.key, value: payload.value, validFrom: payload.validFrom ?? now, actorUid: actor.uid }
      tx.create(doc(db, company, 'versions', result.id), { ...result, companyId: company })
      tx.set(doc(db, company, 'settings', payload.key), { companyId: company, versionId: result.id, value: payload.value })
    } else if (command === 'calculateRun') {
      if (!idPattern.test(payload.contractId ?? '')) throw new Error('Contrato inválido')
      await unlocked(tx, db, company, payload.contractId)
      const contract = await current(tx, db, company, 'contracts', payload.contractId)
      if (!contract || contract.state === 'ARCHIVADO') throw new Error('Contrato inexistente o archivado')
      const schedule = (await records(tx, db, company, 'schedules')).filter(x => x.contractId === payload.contractId && x.validFrom <= now.slice(0, 10)).sort((a, b) => b.validFrom.localeCompare(a.validFrom))[0]
      const versions = (await records(tx, db, company, 'versions')).filter(x => x.key === 'laborRule').sort((a, b) => b.validFrom.localeCompare(a.validFrom))
      if (!schedule || !versions.length) throw new Error('Horario o regla versionada faltante')
      const person = await current(tx, db, company, 'people', contract.personId)
      const events = (await records(tx, db, company, 'events')).filter(x => x.ownerUid === person.ownerUid && !x.exceptional && x.receivedAt.slice(0, 10) >= contract.validFrom && (!contract.validTo || x.receivedAt.slice(0, 10) <= contract.validTo))
      const fingerprint = createHash('sha256').update(JSON.stringify([events.map(x => x.id).sort(), contract.id, schedule.id, versions.map(x => x.id).sort()])).digest('hex')
      const earlier = (await records(tx, db, company, 'calculationRuns')).filter(x => x.contractId === payload.contractId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      if (earlier[0]?.fingerprint === fingerprint) {
        tx.create(audit, { id: payload.eventId, companyId: company, actorUid: actor.uid, command, at: now, result: earlier[0] })
        return earlier[0]
      }
      const projection = projectRun({ events, contract, schedule, rules: versions })
      result = { ...projection, id: payload.eventId, companyId: company, contractId: payload.contractId, ownerUid: person.ownerUid, inputIds: events.map(x => x.id), contractVersion: contract.id, scheduleVersion: schedule.id, ruleVersion: versions[0].id, previousId: earlier[0]?.id ?? null, fingerprint, createdAt: now }
      tx.create(doc(db, company, 'calculationRuns', result.id), result)
      if (result.open) tx.create(doc(db, company, 'anomalies', `${result.id}-unclosed`), { companyId: company, ownerUid: person.ownerUid, eventId: events.at(-1)?.id ?? result.id, kind: 'Jornada sin cerrar', state: 'Abierta', actorUid: actor.uid, createdAt: now })
      if (!result.open) tx.create(doc(db, company, 'obligations', result.id), { id: result.id, companyId: company, contractId: payload.contractId, ownerUid: person.ownerUid, amountCop: result.amountCop - (earlier[0]?.amountCop ?? 0), dueAt: result.dueAt, mode: contract.mode, runId: result.id })
    } else if (command === 'extras') {
      requireText(payload.reason, 'Motivo')
      if (!idPattern.test(payload.targetId ?? '')) throw new Error('Objetivo inválido')
      cop(payload.approvedMinutes)
      const target = await tx.get(doc(db, company, 'calculationRuns', payload.targetId))
      if (!target.exists) throw new Error('Corrida inexistente')
      await unlocked(tx, db, company, target.data().contractId)
      if (payload.approvedMinutes > target.data().proposedExtraMinutes) throw new Error('Minutos exceden propuesta')
      result = { id: payload.eventId, targetId: payload.targetId, approvedMinutes: payload.approvedMinutes, reason: payload.reason, actorUid: actor.uid, decidedAt: now }
      tx.create(doc(db, company, 'decisions', result.id), { ...result, companyId: company })
    } else if (command === 'payment') {
      cop(payload.amountCop)
      if (!idPattern.test(payload.obligationId ?? '')) throw new Error('Obligación inválida')
      const obligation = await tx.get(doc(db, company, 'obligations', payload.obligationId))
      if (!obligation.exists) throw new Error('Obligación inexistente')
      if (obligation.data().contractId) await unlocked(tx, db, company, obligation.data().contractId)
      const balanceRef = doc(db, company, 'paymentStates', payload.obligationId)
      const paymentState = await tx.get(balanceRef)
      const paidCop = (paymentState.exists ? paymentState.data().paidCop : 0) + payload.amountCop
      if (!Number.isSafeInteger(paidCop) || paidCop > obligation.data().amountCop) throw new Error('Pago supera saldo de obligación')
      result = { id: payload.eventId, obligationId: payload.obligationId, amountCop: payload.amountCop, ownerUid: obligation.data().ownerUid ?? null, actorUid: actor.uid, at: now }
      tx.create(doc(db, company, 'payments', result.id), { ...result, companyId: company })
      tx.set(balanceRef, { companyId: company, paidCop })
    } else if (command === 'import') {
      if (!Array.isArray(payload.rows) || payload.rows.length > 1000 || payload.rows.some(row => !/^anon-[a-z0-9-]+$/.test(row.personId) || !Number.isSafeInteger(row.amountCop) || row.amountCop < 0)) throw new Error('Importación anónima inválida')
      await importable(tx, db, company, payload.rows)
      result = { id: payload.eventId, rows: payload.rows, state: 'PREVIEW', actorUid: actor.uid }
      tx.create(doc(db, company, 'imports', result.id), { ...result, companyId: company })
    } else if (command === 'confirmImport') {
      const source = await tx.get(doc(db, company, 'imports', payload.targetId))
      if (!source.exists || source.data().state !== 'PREVIEW') throw new Error('Preview inexistente')
      await importable(tx, db, company, source.data().rows)
      const marker = doc(db, company, 'importConfirmations', payload.targetId)
      const confirmation = await tx.get(marker)
      if (confirmation.exists) {
        tx.create(audit, { id: payload.eventId, companyId: company, actorUid: actor.uid, command, at: now, result: confirmation.data().result })
        return confirmation.data().result
      }
      result = { id: payload.eventId, targetId: payload.targetId, rows: source.data().rows, state: 'CONFIRMADO', actorUid: actor.uid }
      tx.create(doc(db, company, 'imports', result.id), { ...result, companyId: company })
      for (const [index, row] of result.rows.entries()) tx.create(doc(db, company, 'openingBalances', `${payload.targetId}-${index}`), { ...row, companyId: company, sourceId: payload.targetId, confirmedAt: now })
      tx.create(marker, { companyId: company, result })
    } else if (command === 'report') {
      if (!['attendance', 'extras', 'projectCosts', 'evidence'].includes(payload.type)) throw new Error('Reporte inválido')
      const source = payload.type === 'attendance' ? 'events' : payload.type === 'extras' ? 'obligations' : payload.type === 'projectCosts' ? 'calculationRuns' : 'audit'
      const list = await records(tx, db, company, source)
      let entries = list
      if (payload.type === 'extras') {
        const payments = await records(tx, db, company, 'payments')
        entries = list.map(obligation => {
          const paidCop = payments.filter(payment => payment.obligationId === obligation.id).reduce((total, payment) => total + payment.amountCop, 0)
          const outstandingCop = obligation.amountCop - paidCop
          return { ...obligation, paidCop, outstandingCop, overdue: obligation.dueAt < now.slice(0, 10) && outstandingCop > 0 }
        })
      }
      if (payload.type === 'projectCosts') {
        const assignments = await records(tx, db, company, 'projectAssignments')
        const contracts = await records(tx, db, company, 'contracts')
        entries = list.flatMap(run => {
          const contract = contracts.find(x => x.id === run.contractVersion)
          const byProject = new Map()
          for (const assignment of assignments.filter(x => x.personId === contract?.personId && x.validFrom <= run.createdAt.slice(0, 10)).sort((a, b) => a.validFrom.localeCompare(b.validFrom))) byProject.set(assignment.projectId, assignment)
          const projects = [...byProject.values()].filter(x => x.percent > 0)
          if (!projects.length) return [{ id: run.id, contractId: run.contractId, projectId: 'SIN_ASIGNAR', amountCop: run.amountCop }]
          if (projects.reduce((n, x) => n + x.percent, 0) !== 100) throw new Error('Asignación por persona debe sumar 100')
          let used = 0
          return projects.map((project, index) => {
            const amountCop = index === projects.length - 1 ? run.amountCop - used : Math.floor(run.amountCop * project.percent / 100)
            used += amountCop
            return { id: run.id, contractId: run.contractId, projectId: project.projectId, amountCop }
          })
        })
      }
      const fields = payload.type === 'attendance' ? ['id', 'ownerUid', 'type', 'receivedAt'] : payload.type === 'extras' ? ['id', 'ownerUid', 'amountCop', 'paidCop', 'outstandingCop', 'dueAt', 'overdue', 'mode'] : payload.type === 'projectCosts' ? ['id', 'contractId', 'projectId', 'amountCop'] : ['id', 'actorUid', 'command', 'at']
      const csv = [fields.join(','), ...entries.map(item => fields.map(field => `"${String(item[field] ?? '').replaceAll('"', '""')}"`).join(','))].join('\n') + '\n'
      result = { type: payload.type, csv, sha256: createHash('sha256').update(csv).digest('hex') }
    } else {
      if (!idPattern.test(payload.contractId ?? '')) throw new Error('Contrato inválido')
      const approvedRef = doc(db, company, 'settlementLocks', payload.contractId)
      const lock = await tx.get(approvedRef)
      if (command === 'draft' || command === 'reverse') {
        if (command === 'draft' && lock.exists) throw new Error('Liquidación aprobada bloqueada; crear versión de reversión')
        if (command === 'reverse' && !lock.exists) throw new Error('No hay versión aprobada')
        if (command === 'reverse') requireText(payload.reason, 'Justificación')
        const contract = await current(tx, db, company, 'contracts', payload.contractId)
        if (!contract?.validTo) throw new Error('Contrato y fecha de fin requeridos')
        const obligations = (await records(tx, db, company, 'obligations')).filter(item => item.contractId === payload.contractId)
        result = { ...projectSettlement({ contract, obligations }), id: payload.eventId, companyId: company, contractId: payload.contractId, previousId: lock.exists ? lock.data().settlementId : null, reason: command === 'reverse' ? payload.reason : null, actorUid: actor.uid, createdAt: now }
        tx.create(doc(db, company, 'settlements', result.id), result)
      } else {
        if (!idPattern.test(payload.targetId ?? '')) throw new Error('Borrador inválido')
        const draft = await tx.get(doc(db, company, 'settlements', payload.targetId))
        if (!draft.exists || draft.data().state !== 'PROYECCIÓN' || draft.data().contractId !== payload.contractId || draft.data().actorUid === actor.uid) throw new Error('Borrador inválido o aprobación propia')
        result = { id: payload.eventId, contractId: payload.contractId, targetId: payload.targetId, state: 'APROBADA', actorUid: actor.uid, at: now }
        tx.create(doc(db, company, 'settlements', result.id), { ...draft.data(), ...result, companyId: company })
        tx.set(approvedRef, { companyId: company, settlementId: result.id })
      }
    }
    tx.create(audit, { id: payload.eventId, companyId: company, actorUid: actor.uid, command, at: now, result })
    return result
  })
}

/** Explicitly loopback-only; missing emulator endpoints is a hard error, not cloud fallback. */
export function startLocalServer(port = 8787, clock = () => new Date().toISOString()) {
  if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080' || process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099') throw new Error('Emuladores loopback obligatorios')
  const app = initializeApp({ projectId: 'demo-identity-corte-02' })
  const db = getFirestore(app)
  return createServer(async (request, response) => {
    const origin = request.headers.origin
    response.setHeader('Access-Control-Allow-Origin', ['http://localhost:5173', 'http://127.0.0.1:5173'].includes(origin) ? origin : 'http://localhost:5173')
    response.setHeader('Access-Control-Allow-Headers', 'authorization,content-type')
    response.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
    if (request.method === 'OPTIONS') { response.writeHead(204).end(); return }
    try {
      if (request.method !== 'POST' || request.url !== '/command') throw new Error('Ruta inválida')
      const chunks = []
      for await (const chunk of request) {
        chunks.push(chunk)
        if (Buffer.concat(chunks).length > 1_000_000) throw new Error('Solicitud demasiado grande')
      }
      const token = request.headers.authorization?.match(/^Bearer (.+)$/)?.[1]
      if (!token) throw new Error('Auth requerida')
      const verified = await getAuth(app).verifyIdToken(token)
      const { command, payload } = JSON.parse(Buffer.concat(chunks).toString())
      const member = (await doc(db, payload.companyId, 'members', verified.uid).get()).data()
      const result = await runCommand(db, clock, { uid: verified.uid, role: member?.role, companyId: member?.companyId }, command, payload)
      response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(result))
    } catch (error) {
      response.writeHead(400, { 'content-type': 'application/json' }).end(JSON.stringify({ error: error.message }))
    }
  }).listen(port, '127.0.0.1')
}
