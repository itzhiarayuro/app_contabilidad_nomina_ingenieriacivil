import { createServer } from 'node:http'
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'

const roles = {
  consent: ['Empleado'], punch: ['Empleado'], correction: ['Empleado', 'Supervisor', 'GH', 'Gerencia'],
  resolve: ['Supervisor', 'GH', 'Gerencia'], config: ['GH', 'Gerencia'],
  extras: ['Gerencia'], payment: ['GH', 'Gerencia'], draft: ['GH'], approve: ['GH'], reverse: ['GH'],
  import: ['GH'], confirmImport: ['GH'], brand: ['Gerencia'],
}
const idPattern = /^[a-zA-Z0-9-]{1,100}$/
const requireText = (value, label) => {
  if (typeof value !== 'string' || !value.trim() || value.length > 500) throw new Error(`${label} obligatorio`)
}
const cop = amount => {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error('COP entero inválido')
}
const doc = (db, company, area, id) => db.doc(`tenants/${company}/${area}/${id}`)

/** All writes use the Admin SDK and bypass rules: validate actor against server membership. */
export async function runCommand(db, clock, actor, command, payload) {
  if (!roles[command] || !payload || !idPattern.test(payload.companyId ?? '') || !idPattern.test(payload.eventId ?? '') || actor.companyId !== payload.companyId) throw new Error('Empresa/comando/ID inválido')
  const company = payload.companyId
  const membership = (await doc(db, company, 'members', actor.uid).get()).data()
  if (!membership || membership.uid !== actor.uid || membership.companyId !== company || membership.status !== 'active' || membership.role !== actor.role || !roles[command].includes(actor.role)) throw new Error('Rol sin autorización')
  const now = clock()
  if (!Number.isFinite(Date.parse(now))) throw new Error('Reloj explícito inválido')
  const audit = doc(db, company, 'audit', payload.eventId)
  return db.runTransaction(async tx => {
    const previous = await tx.get(audit)
    if (previous.exists) return previous.data().result
    let result
    if (command === 'consent') {
      requireText(payload.policyVersion, 'Política')
      result = { id: payload.eventId, ownerUid: actor.uid, policyVersion: payload.policyVersion, acceptedAt: now }
      tx.create(doc(db, company, 'consents', actor.uid), { ...result, companyId: company })
    } else if (command === 'punch') {
      const consent = await tx.get(doc(db, company, 'consents', actor.uid))
      if (!consent.exists || consent.data().policyVersion !== payload.consentVersion) throw new Error('Consentimiento vigente requerido')
      if (!['ARRIVAL', 'LUNCH_OUT', 'LUNCH_IN', 'DEPARTURE'].includes(payload.type) || !Number.isFinite(Date.parse(payload.clientAt))) throw new Error('Evento inválido')
      const stateRef = doc(db, company, 'shiftStates', actor.uid)
      const state = await tx.get(stateRef)
      const prev = state.exists ? state.data().last : 'DEPARTURE'
      const expected = { DEPARTURE: 'ARRIVAL', ARRIVAL: 'LUNCH_OUT', LUNCH_OUT: 'LUNCH_IN', LUNCH_IN: 'DEPARTURE' }[prev]
      if (payload.type !== expected && !(prev === 'ARRIVAL' && payload.type === 'DEPARTURE')) throw new Error('Secuencia inválida')
      result = { id: payload.eventId, companyId: company, ownerUid: actor.uid, type: payload.type, clientAt: payload.clientAt, receivedAt: now, shiftId: state.exists && prev !== 'DEPARTURE' ? state.data().shiftId : payload.eventId, locationState: payload.locationState ?? 'Ubicación no verificable', offline: Boolean(payload.offline) }
      tx.create(doc(db, company, 'events', result.id), result)
      tx.set(stateRef, { companyId: company, ownerUid: actor.uid, last: payload.type, shiftId: result.shiftId })
      if (result.offline || result.locationState !== 'Dentro de sede') {
        tx.create(doc(db, company, 'anomalies', `${result.id}-evidence`), { companyId: company, ownerUid: actor.uid, eventId: result.id, kind: result.offline ? 'Offline' : result.locationState, state: 'Abierta', actorUid: actor.uid, createdAt: now })
      }
    } else if (command === 'correction') {
      requireText(payload.reason, 'Justificación')
      if (!idPattern.test(payload.targetId ?? '')) throw new Error('Evento de origen inválido')
      const original = await tx.get(doc(db, company, 'events', payload.targetId))
      if (!original.exists) throw new Error('Evento de origen no existe')
      const target = original.data()
      if (actor.role === 'Empleado' && target.ownerUid !== actor.uid) throw new Error('Corrección ajena')
      result = { id: payload.eventId, companyId: company, ownerUid: target.ownerUid, targetId: payload.targetId, reason: payload.reason, actorUid: actor.uid, state: 'Abierta', createdAt: now }
      tx.create(doc(db, company, 'corrections', result.id), result)
      tx.create(doc(db, company, 'anomalies', result.id), { ...result, kind: 'Corrección' })
    } else if (command === 'resolve') {
      requireText(payload.reason, 'Justificación')
      const anomaly = await tx.get(doc(db, company, 'anomalies', payload.targetId))
      if (!anomaly.exists || anomaly.data().actorUid === actor.uid || !['Abierta', 'En revisión'].includes(anomaly.data().state)) throw new Error('No se puede aprobar corrección propia o caso cerrado')
      if (!['En revisión', 'Resuelta', 'Descartada'].includes(payload.outcome)) throw new Error('Estado inválido')
      result = { id: payload.eventId, targetId: payload.targetId, outcome: payload.outcome, reason: payload.reason, actorUid: actor.uid, decidedAt: now }
      tx.create(doc(db, company, 'decisions', result.id), { ...result, companyId: company, ownerUid: anomaly.data().ownerUid })
      tx.update(doc(db, company, 'anomalies', payload.targetId), { state: payload.outcome })
    } else if (command === 'config' || command === 'brand') {
      if (!idPattern.test(payload.key ?? '') || typeof payload.value !== 'object' || !payload.value) throw new Error('Configuración inválida')
      result = { id: payload.eventId, key: payload.key, value: payload.value, validFrom: payload.validFrom ?? now, actorUid: actor.uid }
      tx.create(doc(db, company, 'versions', result.id), { ...result, companyId: company })
      tx.set(doc(db, company, 'settings', payload.key), { companyId: company, versionId: result.id, value: payload.value })
    } else if (command === 'extras') {
      requireText(payload.reason, 'Motivo')
      if (!idPattern.test(payload.targetId ?? '')) throw new Error('Objetivo inválido')
      cop(payload.approvedMinutes)
      result = { id: payload.eventId, targetId: payload.targetId, approvedMinutes: payload.approvedMinutes, reason: payload.reason, actorUid: actor.uid, decidedAt: now }
      tx.create(doc(db, company, 'decisions', result.id), { ...result, companyId: company })
    } else if (command === 'payment') {
      cop(payload.amountCop)
      if (!idPattern.test(payload.obligationId ?? '')) throw new Error('Obligación inválida')
      const obligation = await tx.get(doc(db, company, 'obligations', payload.obligationId))
      if (!obligation.exists) throw new Error('Obligación inexistente')
      const balanceRef = doc(db, company, 'paymentStates', payload.obligationId)
      const paymentState = await tx.get(balanceRef)
      const paidCop = (paymentState.exists ? paymentState.data().paidCop : 0) + payload.amountCop
      if (!Number.isSafeInteger(paidCop) || paidCop > obligation.data().amountCop) throw new Error('Pago supera saldo de obligación')
      result = { id: payload.eventId, obligationId: payload.obligationId, amountCop: payload.amountCop, actorUid: actor.uid, at: now }
      tx.create(doc(db, company, 'payments', result.id), { ...result, companyId: company })
      tx.set(balanceRef, { companyId: company, paidCop })
    } else if (command === 'import') {
      if (!Array.isArray(payload.rows) || payload.rows.length > 1000 || payload.rows.some(row => !/^anon-[a-z0-9-]+$/.test(row.personId) || !Number.isSafeInteger(row.amountCop) || row.amountCop < 0)) throw new Error('Importación anónima inválida')
      result = { id: payload.eventId, rows: payload.rows, state: 'PREVIEW', actorUid: actor.uid }
      tx.create(doc(db, company, 'imports', result.id), { ...result, companyId: company })
    } else if (command === 'confirmImport') {
      const source = await tx.get(doc(db, company, 'imports', payload.targetId))
      if (!source.exists || source.data().state !== 'PREVIEW') throw new Error('Preview inexistente')
      result = { id: payload.eventId, targetId: payload.targetId, rows: source.data().rows, state: 'CONFIRMADO', actorUid: actor.uid }
      tx.create(doc(db, company, 'imports', result.id), { ...result, companyId: company })
    } else {
      if (!idPattern.test(payload.contractId ?? '')) throw new Error('Contrato inválido')
      const approvedRef = doc(db, company, 'settlementLocks', payload.contractId)
      const lock = await tx.get(approvedRef)
      if (command === 'draft' || command === 'reverse') {
        if (command === 'draft' && lock.exists) throw new Error('Liquidación aprobada bloqueada; crear versión de reversión')
        if (command === 'reverse' && !lock.exists) throw new Error('No hay versión aprobada')
        if (command === 'reverse') requireText(payload.reason, 'Justificación')
        result = { id: payload.eventId, companyId: company, contractId: payload.contractId, state: 'PROYECCIÓN', previousId: lock.exists ? lock.data().settlementId : null, concepts: payload.concepts ?? {}, requiresLegalReview: true, actorUid: actor.uid, createdAt: now }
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
export function startLocalServer(port = 8787) {
  if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080' || process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099') throw new Error('Emuladores loopback obligatorios')
  const app = initializeApp({ projectId: 'demo-identity-corte-02' })
  const db = getFirestore(app)
  return createServer(async (request, response) => {
    response.setHeader('Access-Control-Allow-Origin', 'http://localhost:5173')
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
      const result = await runCommand(db, () => new Date().toISOString(), { uid: verified.uid, role: member?.role, companyId: member?.companyId }, command, payload)
      response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(result))
    } catch (error) {
      response.writeHead(400, { 'content-type': 'application/json' }).end(JSON.stringify({ error: error.message }))
    }
  }).listen(port, '127.0.0.1')
}
