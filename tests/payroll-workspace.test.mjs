import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { runCommand } from '../server/commands.mjs'

test('GH agrega una persona sin cuenta y conserva historial al modificarla; otro tenant no accede', async () => {
  process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'
  const db = getFirestore(initializeApp({ projectId: 'demo-identity-corte-02' }, `workspace-${crypto.randomUUID()}`))
  const companyId = `workspace-${crypto.randomUUID()}`
  const actor = { uid: 'staff', role: 'GH', companyId }
  await db.doc(`tenants/${companyId}/members/staff`).set({ ...actor, status: 'active' })
  for (const [area, id, label] of [['employers', 'employer-a', 'Empresa de prueba'], ['projects', 'project-a', 'Proyecto de prueba'], ['sites', 'site-a', 'Sede de prueba']]) {
    await db.doc(`tenants/${companyId}/${area}/${id}`).set({ id, companyId, label, revision: 0, createdAt: '2026-01-01T00:00:00Z' })
  }
  const call = (action, data) => runCommand(db, () => '2026-12-04T15:00:00Z', actor, 'payrollSave', { companyId, eventId: crypto.randomUUID(), action, ...data })
  const person = await call('person', { record: { label: 'Persona sintética', document: '100', employer: 'Empresa de prueba', project: 'Proyecto de prueba', site: 'Sede de prueba', validFrom: '2026-01-01' } })
  assert.equal(person.ownerUid, '')
  const changed = await call('person', { record: { ...person, label: 'Persona actualizada' }, expectedRevision: person.revision })
  assert.equal(changed.revision, 2)
  await assert.rejects(call('person', { record: person, expectedRevision: 1 }), /cambió|versión/i)
  const loaded = await runCommand(db, () => '2026-12-04T15:00:00Z', actor, 'payrollRead', { companyId, eventId: crypto.randomUUID() })
  assert.equal(loaded.people[0].label, 'Persona actualizada')
  assert.equal(loaded.history.length, 2)
  const file = { name: 'hours.csv', base64: Buffer.from('Fecha;Entrada;Salida almuerzo;Regreso;Salida\n11/05/2026;06:00;12:00;13:00;20:00\n12/05/2026;08:00;12:00;13:00;17:00').toString('base64') }
  const preview = await runCommand(db, () => '2026-12-04T15:00:00Z', actor, 'payrollPreview', { companyId, eventId: crypto.randomUUID(), kind: 'hours', personId: person.entityId, file })
  assert.deepEqual(preview.rows[0].errors, [])
  const imported = await runCommand(db, () => '2026-12-04T15:00:00Z', actor, 'payrollImport', { companyId, eventId: crypto.randomUUID(), batchId: preview.batchId, rowIds: preview.rows.map(r => r.id) })
  assert.equal(imported.added, 2)
  const repeated = await runCommand(db, () => '2026-12-04T15:00:00Z', actor, 'payrollImport', { companyId, eventId: crypto.randomUUID(), batchId: preview.batchId, rowIds: preview.rows.map(r => r.id) })
  assert.equal(repeated.added, 0)
  const withHours = await runCommand(db, () => '2026-12-04T15:00:00Z', actor, 'payrollRead', { companyId, eventId: crypto.randomUUID() })
  assert.equal(withHours.cases[0].days[0].workedMinutes, 780)
  const corrected = await call('correctHours', { caseId: withHours.cases[0].id, expectedRevision: 1, reason: 'Corrección de prueba', changes: [{ ...withHours.cases[0].days[0], departure: '18:00' }, { ...withHours.cases[0].days[1], departure: '16:00' }] })
  assert.equal(corrected.days[0].workedMinutes, 660)
  assert.equal(corrected.days[1].workedMinutes, 420)
  await call('contract', { record: { personId: person.entityId, label: 'Contrato de prueba', validFrom: '2026-01-01', salaryCop: 2200000, employerRatePercent: 0, provisionPercent: 0, mode: 'FIN_CONTRATO' } })
  const projection = await runCommand(db, () => '2026-12-04T15:00:00Z', actor, 'payrollRead', { companyId, eventId: crypto.randomUUID(), start: '2026-05-01' })
  assert.equal(projection.forecast[0].costCop, 2237500)
  assert.equal(projection.forecast[0].cashCop, 2200000)
  assert.equal(projection.cases[0].days[1].departure, '16:00')
  assert.equal(projection.history.find(h => h.action === 'correctHours').before.length, 2)
  await call('person', { record: { ...changed, salaryCop: 4400000, salaryValidFrom: '2026-05-12' }, expectedRevision: changed.revision })
  const salaryUpdate = await runCommand(db, () => '2026-12-04T15:00:00Z', actor, 'payrollRead', { companyId, eventId: crypto.randomUUID(), start: '2026-05-01' })
  assert.equal(salaryUpdate.cases[0].valuation.rows[0].hourlyCop, 10000)
  assert.equal(salaryUpdate.cases[0].valuation.rows[1].hourlyCop, 20000)
  assert.equal(salaryUpdate.forecast[0].grossCop, 3630833)
  await db.doc(`tenants/${companyId}/versions/approved-night`).set({ id: 'approved-night', key: 'enginePolicy', state: 'Aprobada', validFrom: '2026-05-11', value: { nightStartHour: 17 }, previousValue: { nightStartHour: 19 } })
  const withRule = await runCommand(db, () => '2026-12-04T15:00:00Z', actor, 'payrollRead', { companyId, eventId: crypto.randomUUID(), start: '2026-05-01' })
  assert.equal(withRule.cases[0].days[0].nightMinutes, 60)
  assert.ok(withRule.cases[0].days[0].legal.ruleVersionIds.includes('approved-night'))
  const replacement = await runCommand(db, () => '2026-12-04T15:00:00Z', actor, 'payrollPreview', { companyId, eventId: crypto.randomUUID(), kind: 'hours', personId: person.entityId, file: { name: 'replacement.csv', base64: Buffer.from('Fecha;Entrada;Salida almuerzo;Regreso;Salida\n12/05/2026;08:00;12:00;13:00;18:00').toString('base64') } })
  await call('correctHours', { caseId: withHours.cases[0].id, expectedRevision: 2, reason: 'Corrección posterior a previsualizar', changes: [{ ...corrected.days[1], departure: '15:00' }] })
  await assert.rejects(runCommand(db, () => '2026-12-04T15:00:00Z', actor, 'payrollImport', { companyId, eventId: crypto.randomUUID(), batchId: replacement.batchId, rowIds: replacement.rows.map(r => r.id) }), /cambiaron.*revisión/i)
  const fresh = await runCommand(db, () => '2026-12-04T15:00:00Z', actor, 'payrollPreview', { companyId, eventId: crypto.randomUUID(), kind: 'hours', personId: person.entityId, file: { name: 'replacement.csv', base64: Buffer.from('Fecha;Entrada;Salida almuerzo;Regreso;Salida\n12/05/2026;08:00;12:00;13:00;18:00').toString('base64') } })
  await runCommand(db, () => '2026-12-04T15:00:00Z', actor, 'payrollImport', { companyId, eventId: crypto.randomUUID(), batchId: fresh.batchId, rowIds: fresh.rows.map(r => r.id) })
  const afterImport = await runCommand(db, () => '2026-12-04T15:00:00Z', actor, 'payrollRead', { companyId, eventId: crypto.randomUUID() })
  const importHistory = afterImport.history.find(h => h.batchId === fresh.batchId)
  assert.equal(importHistory.before[0].days.find(d => d.date === '2026-05-12').departure, '15:00')
  assert.equal(importHistory.after[0].days.find(d => d.date === '2026-05-12').departure, '18:00')
  const oldPreview = await runCommand(db, () => '2026-12-04T15:00:00Z', actor, 'payrollPreview', { companyId, eventId: crypto.randomUUID(), kind: 'hours', personId: person.entityId, file })
  assert.ok(oldPreview.rows.every(r => r.operation === 'Ya importada: no se duplicará'))
  await assert.rejects(call('correctHours', { caseId: withHours.cases[0].id, expectedRevision: 1, reason: 'Versión antigua', changes: [{ ...withHours.cases[0].days[0], departure: '17:00' }] }), /cambiaron/i)
  const integral = await call('settlement', { record: { personId: person.entityId, date: '2026-12-04', integral: { benefits: { cesantias: { baseCop: 2400000, days: 180, paidCop: 200000 }, intereses: { principalCop: 1200000, days: 180, paidCop: 0 }, prima: { baseCop: 2400000, days: 90, paidCop: 100000 }, vacaciones: { baseCop: 2200000, days: 360, paidCop: 0, takenDays: 5 } }, earnings: [{ label: 'Salario pendiente', amountCop: 300000 }], deductions: [{ label: 'Préstamo autorizado', amountCop: 50000 }] } } })
  assert.equal(integral.integralResult.netCop, 2555333)
  const incomplete = await call('settlement', { record: { personId: person.entityId, integral: { benefits: {}, earnings: null, deductions: null } } })
  assert.equal(incomplete.integralResult.netCop, null)
  await assert.rejects(call('closeSettlement', { targetId: incomplete.id, expectedRevision: 0 }), /conceptos|información/i)
  for (let i = 0; i < integral.concepts.length; i++) await call('review', { targetId: integral.id, key: integral.concepts[i].key, state: 'Conforme', note: 'Comprobado', expectedRevision: i })
  await db.doc(`tenants/${companyId}/versions/changed-policy`).set({ id: 'changed-policy', key: 'enginePolicy', state: 'Aprobada', validFrom: '2026-12-01', value: { yearDays: 360 }, previousValue: { yearDays: 365 } })
  await assert.rejects(call('closeSettlement', { targetId: integral.id, expectedRevision: integral.concepts.length }), /reglas cambiaron/i)
  const adjusted = await call('settlement', { record: { personId: person.entityId, date: '2026-12-04', adjustmentOf: integral.id, integral: { ...integral.integral, benefits: { ...integral.integral.benefits, prima: { baseCop: 2400000, days: 120, paidCop: 100000 } } } } })
  assert.equal(adjusted.concepts.find(c => c.key === 'prima').previousCop, 500000)
  assert.equal(adjusted.concepts.find(c => c.key === 'prima').differenceCop, 200000)
  const comparison = await call('settlement', { record: { personId: person.entityId, salaryCop: 2200000, transportCop: 0, days: 30 } })
  assert.equal(comparison.paidCop, null)
  await assert.rejects(call('closeSettlement', { targetId: comparison.id, expectedRevision: 0 }), /conceptos|información/i)
  for (let i = 0; i < comparison.concepts.length; i++) await call('review', { targetId: comparison.id, key: comparison.concepts[i].key, state: 'Conforme', note: 'Valores comprobados', expectedRevision: i })
  await call('closeSettlement', { targetId: comparison.id, expectedRevision: comparison.concepts.length })
  assert.equal((await db.doc(`tenants/${companyId}/settlements/${comparison.id}`).get()).data().state, 'Cerrada')
  await db.doc(`tenants/${companyId}/settlements/${comparison.id}`).update({ state: 'Cerrada' })
  await call('review', { targetId: comparison.id, key: 'cesantias', state: 'Conforme', note: 'Revisión posterior al cierre', expectedRevision: 5 })
  assert.equal((await db.doc(`tenants/${companyId}/settlements/${comparison.id}`).get()).data().state, 'Cerrada')
  const adjustments = (await db.collection(`tenants/${companyId}/settlements`).where('adjustmentOf', '==', comparison.id).get()).docs
  assert.equal(adjustments.length, 1)
  const receipt = { personId: person.entityId, date: '2026-12-04', kind: 'settlementPayment', amountCop: 100000, reason: 'Transferencia comprobada', reference: 'BANCO-001', settlementId: comparison.id }
  await call('entry', { record: receipt })
  await assert.rejects(call('entry', { record: receipt }), /referencia.*registrada/i)
  await assert.rejects(call('entry', { record: { ...receipt, reference: 'BANCO-002', settlementId: 'missing' } }), /liquidación/i)
  const reconciled = await runCommand(db, () => '2026-12-04T15:00:00Z', actor, 'payrollRead', { companyId, eventId: crypto.randomUUID() })
  assert.equal(reconciled.settlements.find(s => s.id === integral.id).reconciliation.calculatedCop, 2555333)
  const balance = reconciled.settlements.find(s => s.id === comparison.id).reconciliation
  assert.equal(balance.paidCop, 100000)
  assert.equal(balance.calculatedCop, 460166)
  assert.equal(balance.balanceCop, 360166)
  assert.equal(reconciled.settlements.find(s => s.adjustmentOf === comparison.id).reconciliation.paidCop, null)
  await assert.rejects(call('entry', { record: { personId: 'nonexistent', date: '2026-12-04', kind: 'payment', amountCop: 1000, reason: 'Prueba' } }), /Persona inexistente/)
  await assert.rejects(runCommand(db, () => '2026-12-04T15:00:00Z', { ...actor, companyId: 'beta' }, 'payrollRead', { companyId, eventId: crypto.randomUUID() }), /Empresa/i)
})

test('la cadena empresa-proyecto-sede se valida antes de crear la persona', async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Requiere Firestore Emulator aislado')
  const db = getFirestore(initializeApp({ projectId: 'demo-identity-corte-02' }, `chain-${crypto.randomUUID()}`))
  const companyId = `chain-${crypto.randomUUID()}`
  const actor = { uid: 'staff', role: 'GH', companyId }
  await db.doc(`tenants/${companyId}/members/staff`).set({ ...actor, status: 'active' })
  const call = (action, data) => runCommand(db, () => '2026-12-04T15:00:00Z', actor, 'payrollSave', { companyId, eventId: crypto.randomUUID(), action, ...data })
  const person = record => call('person', { record: { label: 'Persona cadena', document: '900', ...record } })
  await assert.rejects(person({}), /Empresa obligatorio/)
  await db.doc(`tenants/${companyId}/employers/employer-a`).set({ id: 'employer-a', companyId, label: 'Empresa', revision: 0, createdAt: '2026-01-01T00:00:00Z' })
  await assert.rejects(person({ employer: 'Empresa' }), /Proyecto obligatorio/)
  await db.doc(`tenants/${companyId}/projects/project-a`).set({ id: 'project-a', companyId, label: 'Proyecto', revision: 0, createdAt: '2026-01-01T00:00:00Z' })
  await assert.rejects(person({ employer: 'Empresa', project: 'Proyecto' }), /Sede obligatorio/)
  await db.doc(`tenants/${companyId}/sites/site-a`).set({ id: 'site-a', companyId, label: 'Sede', revision: 0, createdAt: '2026-01-01T00:00:00Z' })
  await assert.rejects(person({ employer: 'Empresa', project: 'Otro', site: 'Sede' }), /Proyecto no existe/)
  await assert.rejects(person({ employer: 'Empresa', project: 'Proyecto', site: 'Otra' }), /Sede no existe/)
  const saved = await person({ employer: 'Empresa', project: 'Proyecto', site: 'Sede' })
  assert.equal(saved.site, 'Sede')
  await assert.rejects(call('catalog', { area: 'employers', record: { id: 'employer-b', label: ' empresa ' } }), /Ya existe/)
})

test('liquidación derivada conserva fuentes y exige recalcular si aparece otro devengo', async () => {
  process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'
  const db = getFirestore(initializeApp({ projectId: 'demo-identity-corte-02' }, `settlement-${crypto.randomUUID()}`))
  const companyId = `settlement-${crypto.randomUUID()}`
  const actor = { uid: 'staff', role: 'GH', companyId }
  await db.doc(`tenants/${companyId}/members/staff`).set({ ...actor, status: 'active' })
  for (const [area, id, label] of [['employers', 'employer-a', 'Empresa'], ['projects', 'project-a', 'Proyecto'], ['sites', 'site-a', 'Sede']]) {
    await db.doc(`tenants/${companyId}/${area}/${id}`).set({ id, companyId, label, revision: 0, createdAt: '2026-01-01T00:00:00Z' })
  }
  const call = (action, record, extra = {}) => runCommand(db, () => '2026-12-31T15:00:00Z', actor, 'payrollSave', { companyId, eventId: crypto.randomUUID(), action, record, ...extra })
  const person = await call('person', { label: 'Persona sintética', document: '222', employer: 'Empresa', project: 'Proyecto', site: 'Sede', validFrom: '2026-01-01' })
  await call('contract', { personId: person.entityId, label: 'Contrato', validFrom: '2026-01-01', salaryCop: 1200000, transportCop: 0 })
  const coverage = { salary: true, variable: true, novelties: true, payments: true, earnings: true, deductions: true }
  const settled = await call('settlement', { personId: person.entityId, date: '2026-12-31', deriveFromLedger: true, coverage })
  assert.equal(settled.integralResult.concepts.find(c => c.key === 'cesantias').grossCop, 1200000)
  assert.deepEqual(settled.derived.periods.prima, { from: '2026-07-01', to: '2026-12-31', days: 180 })
  await call('entry', { personId: person.entityId, date: '2026-12-31', kind: 'settlementPayment', amountCop: 80000, allocations: { cesantias: 50000, prima: 30000 }, reference: 'LIQ-001', reason: 'Abono distribuido', settlementId: settled.id })
  const read = await runCommand(db, () => '2026-12-31T15:00:00Z', actor, 'payrollRead', { companyId, eventId: crypto.randomUUID() })
  assert.equal(read.settlements.find(s => s.id === settled.id).reconciliation.concepts.find(c => c.key === 'prima').paidCop, 30000)
  for (let i = 0; i < settled.concepts.length; i++) await runCommand(db, () => '2026-12-31T15:00:00Z', actor, 'payrollSave', { companyId, eventId: crypto.randomUUID(), action: 'review', targetId: settled.id, key: settled.concepts[i].key, state: 'Conforme', note: 'Verificado', expectedRevision: i })
  await call('entry', { personId: person.entityId, date: '2026-12-15', kind: 'salaryEarning', amountCop: 120000, salaryFactor: true, state: 'Confirmada', reason: 'Comisión devengada' })
  await assert.rejects(runCommand(db, () => '2026-12-31T15:00:00Z', actor, 'payrollSave', { companyId, eventId: crypto.randomUUID(), action: 'closeSettlement', targetId: settled.id, expectedRevision: settled.concepts.length }), /expediente cambió/i)
})

test('horario flexible versionado llega al recálculo del expediente', async () => {
  process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'
  const db = getFirestore(initializeApp({ projectId: 'demo-identity-corte-02' }, `schedule-${crypto.randomUUID()}`))
  const companyId = `schedule-${crypto.randomUUID()}`
  const actor = { uid: 'staff', role: 'GH', companyId }
  await db.doc(`tenants/${companyId}/members/staff`).set({ ...actor, status: 'active' })
  for (const [area, id, label] of [['employers', 'employer-a', 'Empresa'], ['projects', 'project-a', 'Proyecto'], ['sites', 'site-a', 'Sede']]) {
    await db.doc(`tenants/${companyId}/${area}/${id}`).set({ id, companyId, label, revision: 0, createdAt: '2026-01-01T00:00:00Z' })
  }
  const call = (action, record, extra = {}) => runCommand(db, () => '2026-12-31T15:00:00Z', actor, 'payrollSave', { companyId, eventId: crypto.randomUUID(), action, record, ...extra })
  const person = await call('person', { label: 'Persona flexible', document: '333', employer: 'Empresa', project: 'Proyecto', site: 'Sede', validFrom: '2026-01-01', scheduleTemplateId: 'field', scheduleValidFrom: '2026-05-01' })
  await call('contract', { personId: person.entityId, label: 'Contrato', validFrom: '2026-01-01', salaryCop: 1200000, transportCop: 0 })
  await call('template', { id: 'field', label: 'Campo flexible', validFrom: '2026-05-01', flexible: true, dailyOrdinaryMinutes: 540, week: Array.from({ length: 7 }, () => []), exceptions: [] })
  const file = { name: 'hours.csv', base64: Buffer.from('Fecha;Entrada;Salida almuerzo;Regreso;Salida\n11/05/2026;08:00;12:00;13:00;18:00').toString('base64') }
  const preview = await runCommand(db, () => '2026-12-31T15:00:00Z', actor, 'payrollPreview', { companyId, eventId: crypto.randomUUID(), kind: 'hours', personId: person.entityId, file })
  await runCommand(db, () => '2026-12-31T15:00:00Z', actor, 'payrollImport', { companyId, eventId: crypto.randomUUID(), batchId: preview.batchId, rowIds: preview.rows.map(r => r.id) })
  const read = await runCommand(db, () => '2026-12-31T15:00:00Z', actor, 'payrollRead', { companyId, eventId: crypto.randomUUID() })
  assert.equal(read.cases.find(c => c.method === 'punch-recalculation-v2').days[0].proposedExtraMinutes, 0)
})
