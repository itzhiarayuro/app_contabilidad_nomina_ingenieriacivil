import { test } from 'node:test'
import assert from 'node:assert/strict'
import { recalculateDays, payrollForecast, settlementComparison, priceWorkDays, summarizeExtras, comprehensiveSettlement, deriveSettlementFromLedger, reconcileSettlementReceipts } from '../shared/payroll.mjs'
import { parseUpload, previewRows } from '../server/payroll-import.mjs'
import { checkOfficialSources } from '../server/normative-monitor.mjs'

test('corrige varias marcas, recalcula la semana y cierra 23:59 a medianoche preservando el original', () => {
  const days = recalculateDays([{ id: 'a', date: '2026-05-11', arrival: '06:00', lunchOut: '12:00', lunchIn: '13:00', departure: '23:59', sourceRef: 'Mayo!A17:I17' }])
  assert.equal(days[0].departure, '23:59')
  assert.equal(days[0].workedMinutes, 1020)
  assert.equal(days[0].calculatedDeparture, '24:00')
  assert.equal(days[0].flags.includes('Revisar almuerzo'), false)
})

test('continuación real a medianoche queda pendiente y no se valora como hora nocturna ordinaria', () => {
  const days = recalculateDays([
    { id: 'a', date: '2026-05-02', arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '23:59' },
    { id: 'b', date: '2026-05-03', arrival: '00:00', departure: '02:00' },
  ])
  assert.ok(days[1].flags.includes('Continuidad de turno pendiente'))
  assert.equal(days[1].proposedExtraMinutes, null)
  assert.equal(days[1].ordinaryNightMinutes, null)
})

test('pronóstico respeta fin de contrato y no vuelve a causar la liquidación pagada', () => {
  const result = payrollForecast({ companyId: 'alpha', start: '2026-01-01', months: 2, people: [{ id: 'p', label: 'Persona', validFrom: '2026-01-01' }], contracts: [{ personId: 'p', validFrom: '2026-01-01', validTo: '2026-01-31', salaryCop: 1000000, employerRatePercent: 10, provisionPercent: 20 }], entries: [{ personId: 'p', kind: 'settlementPayment', date: '2026-01-31', amountCop: 200000 }] })
  assert.equal(result[0].costCop, 1300000)
  assert.equal(result[0].cashCop, 1300000)
  assert.equal(result.some(r => r.month === '2026-02'), false)
  const missing = payrollForecast({ companyId: 'alpha', start: '2026-01-01', months: 1, people: [{ id: 'p', label: 'Sin datos' }], contracts: [] })
  assert.equal(missing[0].costCop, null)
})

test('comprobante de prestación suma desembolso y pagado sin volver a causar costo', () => {
  const [row] = payrollForecast({ companyId: 'a', start: '2026-12-01', months: 1, people: [{ id: 'p' }], contracts: [{ personId: 'p', validFrom: '2026-01-01', salaryCop: 1200000, employerRatePercent: 0, provisionPercent: 0 }], entries: [{ personId: 'p', date: '2026-12-20', kind: 'benefitPayment', benefitKey: 'prima', amountCop: 100000 }] })
  assert.equal(row.costCop, 1200000)
  assert.equal(row.paidCop, 100000)
  assert.equal(row.cashCop, 1300000)
})

test('conciliación distribuye pagos comprobados por concepto y deja sin asignar el resto', () => {
  const result = reconcileSettlementReceipts([{ key: 'cesantias', calculatedCop: 200000 }, { key: 'prima', calculatedCop: 100000 }], [
    { id: 'a', amountCop: 80000, allocations: { cesantias: 50000, prima: 30000 } },
    { id: 'b', amountCop: 10000 },
  ])
  assert.deepEqual(result.concepts.map(c => c.balanceCop), [null, null])
  assert.deepEqual(result.concepts.map(c => c.allocatedCop), [50000, 30000])
  assert.equal(result.unallocatedCop, 10000)
  assert.equal(result.balanceCop, 210000)
})

test('anticipo parcial de cesantías exige capital conciliado para intereses', () => {
  const result = comprehensiveSettlement({ benefits: {
    cesantias: { baseCop: 2400000, days: 180, paidCop: 200000 },
    intereses: { days: 180, paidCop: 0 },
    prima: { baseCop: 2400000, days: 180, paidCop: 0 },
    vacaciones: { baseCop: 2200000, days: 180, paidCop: 0, takenDays: 0 },
  }, earnings: [], deductions: [] })
  assert.equal(result.concepts.find(c => c.key === 'intereses').calculatedCop, null)
  assert.equal(result.netCop, null)
})

test('lee CSV con comillas, relaciona por documento y marca información faltante sin inventar pagos', () => {
  const workbook = parseUpload({ name: 'horas.csv', base64: Buffer.from('Fecha;Documento;Entrada;Salida almuerzo;Regreso almuerzo;Salida\n11/05/2026;123;06:00;12:00;13:00;20:00').toString('base64') })
  const preview = previewRows({ workbook, sheetName: 'CSV', kind: 'hours', people: [{ id: 'p', document: '123' }] })
  assert.equal(preview.rows[0].personId, 'p')
  assert.equal(preview.rows[0].record.date, '2026-05-11')
  assert.equal(preview.rows[0].record.lunchIn, '13:00')
  assert.deepEqual(preview.rows[0].errors, [])
  const settlement = settlementComparison({ salaryCop: 1000000, days: 30, previous: { cesantias: 80000 } })
  assert.equal(settlement[0].calculatedCop, 83333)
  assert.equal(settlement[0].differenceCop, 3333)
})

test('asocia documento y empresa ignorando espacios exteriores y mayúsculas', () => {
  const workbook = parseUpload({ name: 'horas.csv', base64: Buffer.from('Fecha;Documento;Empresa;Entrada;Salida almuerzo;Regreso almuerzo;Salida\n11/05/2026;ab-1;empresa a ;08:00;12:00;13:00;17:00').toString('base64') })
  const preview = previewRows({ workbook, sheetName: 'CSV', kind: 'hours', people: [{ id: 'p', document: ' AB-1 ', employer: 'Empresa A' }] })
  assert.equal(preview.rows[0].personId, 'p')
  assert.deepEqual(preview.rows[0].errors, [])
})

test('valora extras con salario y divisor por fecha sin sumar recargo nocturno dos veces', () => {
  const days = recalculateDays([{ id: 'n', date: '2026-05-11', arrival: '14:00', lunchOut: '18:00', lunchIn: '19:00', departure: '24:00' }])
  const result = priceWorkDays(days, [{ validFrom: '2026-01-01', salaryCop: 2200000 }])
  assert.equal(result.rows[0].hourlyCop, 10000)
  assert.equal(result.rows[0].extraNightCop, 17500)
  assert.equal(result.rows[0].ordinaryNightCop, 14000)
  assert.equal(result.totalCop, 31500)
  const pending = priceWorkDays(recalculateDays([{ id: 'x', date: '2026-05-12', lunchIn: '06:00', departure: '20:00' }]), [{ salaryCop: 2200000, validFrom: '2026-01-01' }])
  assert.equal(pending.totalCop, null)
})

test('pronóstico divide el mes entre vigencias salariales y conserva pagos reales en su quincena', () => {
  const rows = payrollForecast({ start: '2026-04-01', months: 1, companyId: 'a', people: [{ id: 'p', label: 'Persona' }], contracts: [
    { personId: 'p', entityId: 'c', revision: 1, validFrom: '2026-04-01', salaryCop: 1000000, employerRatePercent: 10, provisionPercent: 20 },
    { personId: 'p', entityId: 'amendment', revision: 1, validFrom: '2026-04-16', salaryCop: 2000000, employerRatePercent: 10, provisionPercent: 20 },
  ], entries: [{ personId: 'p', kind: 'payment', date: '2026-04-20', amountCop: 700000 }] })
  assert.equal(rows[0].grossCop, 1500000)
  assert.equal(rows[0].quincenas[0].grossCop, 500000)
  assert.equal(rows[0].quincenas[0].paidCop, 0)
  assert.equal(rows[0].quincenas[1].paidCop, 700000)
})

test('movimiento sin día no se asigna silenciosamente a la primera quincena', () => {
  const rows = payrollForecast({ start: '2026-04-01', months: 1, companyId: 'a', people: [{ id: 'p', label: 'Persona' }], contracts: [{ personId: 'p', validFrom: '2026-01-01', salaryCop: 1000000, employerRatePercent: 0, provisionPercent: 0 }], entries: [{ personId: 'p', period: '2026-04', kind: 'extras', amountCop: 100000 }] })
  assert.equal(rows[0].costCop, null)
  assert.equal(rows[0].cashCop, null)
  assert.ok(rows[0].missing.includes('Fecha exacta de movimiento'))
})

test('una revisión que acorta el contrato no resucita la versión anterior fuera de vigencia', () => {
  const contracts = [
    { personId: 'p', entityId: 'c', revision: 1, validFrom: '2026-01-01', validTo: '2026-12-31', salaryCop: 2200000 },
    { personId: 'p', entityId: 'c', revision: 2, validFrom: '2026-01-01', validTo: '2026-04-30', salaryCop: 2200000 },
  ]
  const days = recalculateDays([{ id: 'd', date: '2026-05-11', arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '18:00' }])
  assert.equal(priceWorkDays(days, contracts).totalCop, null)
  assert.deepEqual(payrollForecast({ start: '2026-05-01', months: 1, people: [{ id: 'p' }], contracts }), [])
})

test('lee la hoja vertical de liquidación conservando los conceptos y sus fórmulas', () => {
  const cells = Object.fromEntries(Object.entries({ B4: 'Persona', B6: 2200000, B7: 200000, B10: 30, H5: 200000, H6: 2000, H7: 200000, H8: 91667 }).map(([a, value]) => [a, { value, formula: a === 'H5' ? 'E5*F5/360' : null }]))
  const result = previewRows({ workbook: { name: 'sistema.xlsx', sha256: 'a'.repeat(64), sheets: [{ name: 'LIQUIDACION_EMPLEADO', cells }] }, sheetName: 'LIQUIDACION_EMPLEADO', kind: 'settlements', personId: 'p' })
  assert.equal(result.rows.length, 1)
  assert.equal(result.rows[0].record.cesantias, 200000)
  assert.equal(JSON.parse(result.rows[0].source.cellsJson).H5.formula, 'E5*F5/360')
})

test('fuentes oficiales conservan la última comprobación y detectan cambios sin inventar nuevas reglas', async () => {
  const first = await checkOfficialSources([], async () => ({ ok: true, text: async () => '<main>' + 'Ley publicada '.repeat(50) + '</main>' }))
  const second = await checkOfficialSources(first, async () => ({ ok: true, text: async () => '<main>' + 'Texto modificado '.repeat(50) + '</main>' }))
  assert.ok(second.every(s => s.state.includes('pendiente')))
  const failed = await checkOfficialSources(first, async () => { throw new Error('Sin conexión') })
  assert.equal(failed[0].hash, first[0].hash)
})

test('extras diferidas son costo causado y no desembolso mensual antes del fin de contrato', () => {
  const rows = payrollForecast({ start: '2026-04-01', months: 1, companyId: 'a', people: [{ id: 'p', label: 'Persona' }], contracts: [{ personId: 'p', validFrom: '2026-01-01', salaryCop: 1000000, employerRatePercent: 0, provisionPercent: 0, mode: 'FIN_CONTRATO' }], entries: [{ personId: 'p', date: '2026-04-10', kind: 'extras', amountCop: 100000 }] })
  assert.equal(rows[0].costCop, 1100000)
  assert.equal(rows[0].cashCop, 1000000)
  assert.equal(rows[0].deferredExtrasCop, 100000)
  assert.ok(rows[0].warnings.includes('Pago de extras diferido: revisar vencimiento del artículo 134 CST'))
})

test('reconoce el otro control privado con días en B y año/mes en cabecera', () => {
  const cells = Object.fromEntries(Object.entries({ B7: 2026, C9: 'MARZO', B14: 18, D14: 8 / 24, E14: .5, G14: 13 / 24, H14: 17 / 24 }).map(([a, value]) => [a, { value }]))
  const result = previewRows({ workbook: { name: 'control.xlsx', sha256: 'b'.repeat(64), sheets: [{ name: 'MARZO', cells }] }, sheetName: 'MARZO', kind: 'hours', personId: 'p', people: [{ id: 'p' }] })
  assert.equal(result.rows[0].record.date, '2026-03-18')
  assert.equal(result.rows[0].record.arrival, '08:00')
})

test('medianoche revisa un bloque de más de seis horas y un par vacío de tarde no invalida la mañana', () => {
  const days = recalculateDays([
    { id: 'a', date: '2026-05-11', lunchIn: '17:59', departure: '23:59' },
    { id: 'b', date: '2026-05-12', arrival: '08:00', lunchOut: '12:00', lunchIn: '00:00', departure: '00:00' },
  ])
  assert.equal(days[0].workedMinutes, null)
  assert.ok(days[0].flags.includes('Revisar almuerzo'))
  assert.equal(days[1].workedMinutes, 240)
})

test('corregir las cuatro horas de un almuerzo pendiente cierra el día y recalcula su semana', () => {
  const source = [
    { id: 'pending', date: '2026-05-08', arrival: '00:00', lunchOut: '00:00', lunchIn: '06:00', departure: '14:30', sourceRef: 'Mayo!A14:I14' },
    { id: 'next', date: '2026-05-09', arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '16:00' },
  ]
  const before = recalculateDays(source)
  assert.ok(before[0].flags.includes('Revisar almuerzo'))
  assert.equal(before[0].workedMinutes, null)
  assert.equal(before[1].weeklyExcessMinutes, null)
  const after = recalculateDays([{ ...source[0], arrival: '06:00', lunchOut: '12:00', lunchIn: '13:00' }, source[1]])
  assert.equal(after[0].workedMinutes, 450)
  assert.ok(!after[0].flags.includes('Revisar almuerzo'))
  assert.equal(after[1].weeklyExcessMinutes, 0)
  assert.ok(Number.isFinite(after[0].proposedExtraMinutes))
})

test('importar omite cuatro marcas cero y distingue hojas con el mismo prefijo', () => {
  const workbook = parseUpload({ name: 'horas.csv', base64: Buffer.from('Fecha;Entrada;Salida almuerzo;Regreso;Salida\n11/05/2026;00:00;00:00;00:00;00:00\n12/05/2026;08:00;12:00;13:00;17:00').toString('base64') })
  const prefix = 'Control de horas oficina '
  workbook.sheets = ['1', '2'].map(n => ({ ...workbook.sheets[0], name: prefix + n }))
  const previews = workbook.sheets.map(s => previewRows({ workbook, sheetName: s.name, kind: 'hours', personId: 'p', people: [{ id: 'p' }] }))
  assert.equal(previews[0].rows.length, 1)
  assert.notEqual(previews[0].rows[0].id, previews[1].rows[0].id)
})

test('un abono de liquidación no sustituye las extras pendientes por un importe menor', () => {
  const [row] = payrollForecast({ start: '2026-04-01', months: 1, companyId: 'a', people: [{ id: 'p' }], contracts: [{ personId: 'p', validFrom: '2026-01-01', validTo: '2026-04-30', salaryCop: 1000000, employerRatePercent: 0, provisionPercent: 0 }], entries: [
    { personId: 'p', date: '2026-03-10', kind: 'extras', amountCop: 200000 },
    { personId: 'p', date: '2026-04-25', kind: 'settlementPayment', amountCop: 50000 },
  ] })
  assert.equal(row.costCop, 1000000)
  assert.equal(row.paidCop, 50000)
  assert.equal(row.cashCop, null)
  assert.ok(row.missing.includes('Conciliar pagos de liquidación con extras al finalizar contrato'))
})

test('la revisión pide empresa y auxilio faltantes antes de guardar filas ambiguas', () => {
  const persons = parseUpload({ name: 'people.csv', base64: Buffer.from('Nombre;Documento\nPersona;123').toString('base64') })
  const people = previewRows({ workbook: persons, sheetName: 'CSV', kind: 'people', people: [{ id: 'p', document: '123', employer: 'Empresa' }] })
  assert.ok(people.rows[0].errors.includes('Falta empresa contratante'))
  const workbook = parseUpload({ name: 'settlement.csv', base64: Buffer.from('Salario;Dias;Auxilio\n2200000;30;').toString('base64') })
  const rows = previewRows({ workbook, sheetName: 'CSV', kind: 'settlements', personId: 'p', people: [{ id: 'p' }], mapping: { salaryCop: 'A', days: 'B', transportCop: 'C' }, headerRow: 1 }).rows
  assert.ok(rows[0].errors.includes('Completa auxilio; usa 0 solo si está comprobado que no aplica'))
})

test('liquidación integral usa bases y períodos separados, pagos anteriores y deducciones documentadas', () => {
  const result = comprehensiveSettlement({
    benefits: { cesantias: { baseCop: 2400000, days: 180, paidCop: 200000 }, intereses: { principalCop: 1200000, days: 180, paidCop: 0 }, prima: { baseCop: 2400000, days: 90, paidCop: 100000 }, vacaciones: { baseCop: 2200000, days: 360, paidCop: 0, takenDays: 5 } },
    earnings: [{ label: 'Salario pendiente', amountCop: 300000 }], deductions: [{ label: 'Préstamo autorizado', amountCop: 50000 }],
  })
  assert.equal(result.concepts.find(c => c.key === 'cesantias').netCop, 1000000)
  assert.equal(result.concepts.find(c => c.key === 'intereses').netCop, 72000)
  assert.equal(result.concepts.find(c => c.key === 'prima').netCop, 500000)
  assert.equal(result.concepts.find(c => c.key === 'vacaciones').netCop, 733333)
  assert.equal(result.netCop, 2555333)
  const missing = comprehensiveSettlement({ benefits: {}, earnings: null, deductions: null })
  assert.equal(missing.netCop, null)
  assert.ok(missing.missing.length)
})

test('deriva períodos distintos y promedios variables de devengos confirmados sin repetir pagos por concepto', () => {
  const result = deriveSettlementFromLedger({ personId: 'p', date: '2026-12-31', contracts: [
    { id: 'c1', entityId: 'c1', personId: 'p', validFrom: '2026-01-01', salaryCop: 1200000, transportCop: 0 },
    { id: 'raise', entityId: 'raise', personId: 'p', validFrom: '2026-10-01', salaryCop: 1800000, transportCop: 0 },
  ], entries: [
    { id: 'e1', personId: 'p', date: '2026-12-15', kind: 'salaryEarning', amountCop: 360000, salaryFactor: true, state: 'Confirmada' },
    { id: 'paid-prima', personId: 'p', date: '2026-12-20', kind: 'benefitPayment', benefitKey: 'prima', periodFrom: '2026-07-01', periodTo: '2026-12-31', amountCop: 100000, reference: 'P1' },
  ], novelties: [{ id: 'v1', personId: 'p', kind: 'vacation', from: '2026-02-01', to: '2026-02-05', days: 5, state: 'Confirmada' }], coverage: { salary: true, variable: true, novelties: true, payments: true, earnings: true, deductions: true } })
  assert.deepEqual(result.periods.prima, { from: '2026-07-01', to: '2026-12-31', days: 180 })
  assert.equal(result.integral.benefits.cesantias.baseCop, 1380000)
  assert.equal(result.integral.benefits.prima.baseCop, 1560000)
  assert.equal(result.integral.benefits.prima.paidCop, 100000)
  assert.equal(result.integral.benefits.vacaciones.takenDays, 5)
  assert.deepEqual(result.sources.prima.paymentIds, ['paid-prima'])
})

test('sin cobertura de devengos o pagos conserva conceptos pendientes aunque exista contrato', () => {
  const result = deriveSettlementFromLedger({ personId: 'p', date: '2026-12-31', contracts: [{ id: 'c', personId: 'p', validFrom: '2026-01-01', salaryCop: 1200000, transportCop: 0 }], entries: [], novelties: [], coverage: { salary: true } })
  assert.equal(result.integral.benefits.cesantias.baseCop, null)
  assert.equal(result.integral.benefits.cesantias.paidCop, null)
  assert.ok(result.missing.includes('Cobertura de devengos variables'))
})

test('otros valores y deducciones documentados entran al neto derivado una sola vez', () => {
  const result = deriveSettlementFromLedger({ personId: 'p', date: '2026-12-31', contracts: [{ id: 'c', personId: 'p', validFrom: '2026-01-01', salaryCop: 1200000, transportCop: 0 }], entries: [
    { id: 'due', personId: 'p', date: '2026-12-31', kind: 'pendingEarning', state: 'Confirmada', reason: 'Salario pendiente', amountCop: 150000 },
    { id: 'ded', personId: 'p', date: '2026-12-31', kind: 'deduction', state: 'Confirmada', reason: 'Préstamo autorizado', amountCop: 50000 },
  ], coverage: { salary: true, variable: true, novelties: true, payments: true, earnings: true, deductions: true } })
  assert.deepEqual(result.integral.earnings, [{ label: 'Salario pendiente', amountCop: 150000 }])
  assert.deepEqual(result.integral.deductions, [{ label: 'Préstamo autorizado', amountCop: 50000 }])
})

test('licencia de un día al final de febrero descuenta solo el día confirmado', () => {
  const result = deriveSettlementFromLedger({ personId: 'p', date: '2026-12-31', contracts: [{ id: 'c', personId: 'p', validFrom: '2026-01-01', salaryCop: 1200000, transportCop: 0 }], entries: [], novelties: [{ id: 'leave', personId: 'p', kind: 'unpaidLeave', from: '2026-02-28', to: '2026-02-28', days: 1, state: 'Confirmada' }], coverage: { salary: true, variable: true, novelties: true, payments: true, earnings: true, deductions: true } })
  assert.equal(result.integral.benefits.cesantias.days, 359)
})

test('un vínculo que empieza y termina el 28 de febrero causa un solo día comercial', () => {
  const result = deriveSettlementFromLedger({ personId: 'p', date: '2026-02-28', contracts: [{ id: 'c', personId: 'p', validFrom: '2026-02-28', salaryCop: 1200000, transportCop: 0 }], coverage: { salary: true, variable: true, novelties: true, payments: true, earnings: true, deductions: true } })
  assert.equal(result.periods.cesantias.days, 1)
  assert.equal(result.integral.benefits.cesantias.baseCop, 1200000)
})

test('un aumento salarial vigente el día 31 no crea un día comercial adicional ni bloquea las bases', () => {
  const result = deriveSettlementFromLedger({ personId: 'p', date: '2026-03-31', contracts: [
    { id: 'initial', personId: 'p', validFrom: '2026-03-01', salaryCop: 1200000, transportCop: 0 },
    { id: 'raise', personId: 'p', validFrom: '2026-03-31', salaryCop: 2400000, transportCop: 0 },
  ], coverage: { salary: true, variable: true, novelties: true, payments: true, earnings: true, deductions: true } })
  assert.equal(result.periods.cesantias.days, 30)
  assert.equal(result.integral.benefits.cesantias.baseCop, 1200000)
})

test('auxilio sin documentar queda pendiente y no bloquea la base salarial de vacaciones', () => {
  const result = deriveSettlementFromLedger({ personId: 'p', date: '2026-03-31', contracts: [{ id: 'c', personId: 'p', validFrom: '2026-03-01', salaryCop: 1200000 }], coverage: { salary: true, variable: true, novelties: true, payments: true, earnings: true, deductions: true } })
  assert.equal(result.integral.benefits.cesantias.baseCop, null)
  assert.equal(result.integral.benefits.vacaciones.baseCop, 1200000)
  assert.ok(result.missing.includes('Auxilio de transporte pendiente'))
})

test('cesantías con salario fijo en los tres meses finales usa último sueldo; la prima promedia su semestre', () => {
  const result = deriveSettlementFromLedger({ personId: 'p', date: '2026-12-31', contracts: [
    { id: 'a', personId: 'p', validFrom: '2026-01-01', salaryCop: 1000000, transportCop: 0 },
    { id: 'b', personId: 'p', validFrom: '2026-08-01', salaryCop: 2000000, transportCop: 0 },
  ], coverage: { salary: true, variable: true, novelties: true, payments: true, earnings: true, deductions: true } })
  assert.equal(result.integral.benefits.cesantias.baseCop, 2000000)
  assert.equal(result.integral.benefits.prima.baseCop, 1833333)
  assert.equal(result.integral.benefits.vacaciones.baseCop, 2000000)
})

test('cesantías no consideran estable un cambio salarial dentro de los tres meses exactos anteriores', () => {
  const result = deriveSettlementFromLedger({ personId: 'p', date: '2026-03-15', contracts: [
    { id: 'old', personId: 'p', validFrom: '2025-01-01', salaryCop: 1000000, transportCop: 0 },
    { id: 'new', personId: 'p', validFrom: '2025-12-20', salaryCop: 2000000, transportCop: 0 },
  ], coverage: { salary: true, variable: true, novelties: true, payments: true, earnings: true, deductions: true } })
  assert.ok(result.integral.benefits.cesantias.baseCop < 2000000)
  assert.ok(result.integral.benefits.cesantias.baseCop > 1000000)
})

test('devengos variables usan los días causados cuando hay licencia no remunerada', () => {
  const result = deriveSettlementFromLedger({ personId: 'p', date: '2026-12-31', contracts: [{ id: 'c', personId: 'p', validFrom: '2026-01-01', salaryCop: 1200000, transportCop: 0 }], entries: [
    { id: 'earning', personId: 'p', kind: 'salaryEarning', date: '2026-12-15', amountCop: 120000, salaryFactor: true, state: 'Confirmada' },
  ], novelties: [{ id: 'leave', personId: 'p', kind: 'unpaidLeave', from: '2026-06-01', to: '2026-06-30', days: 30, state: 'Confirmada' }], coverage: { salary: true, variable: true, novelties: true, payments: true, earnings: true, deductions: true } })
  assert.equal(result.integral.benefits.cesantias.days, 330)
  assert.equal(result.integral.benefits.cesantias.baseCop, 1210909)
})

test('vacaciones acumuladas por dos años valoran remuneración variable del último año', () => {
  const result = deriveSettlementFromLedger({ personId: 'p', date: '2026-12-31', contracts: [{ id: 'c', personId: 'p', validFrom: '2025-01-01', salaryCop: 1200000, transportCop: 0 }], entries: [
    { id: 'old', personId: 'p', kind: 'salaryEarning', date: '2025-12-15', amountCop: 600000, salaryFactor: true, vacationFactor: true, state: 'Confirmada' },
    { id: 'current', personId: 'p', kind: 'salaryEarning', date: '2026-12-15', amountCop: 120000, salaryFactor: true, vacationFactor: true, state: 'Confirmada' },
  ], coverage: { salary: true, variable: true, novelties: true, payments: true, earnings: true, deductions: true } })
  assert.equal(result.periods.vacaciones.days, 720)
  assert.equal(result.integral.benefits.vacaciones.baseCop, 1210000)
  assert.deepEqual(result.sources.vacaciones.earningIds, ['current'])
})

test('cesantías de junio promedian devengos de los doce meses previos aunque causen seis', () => {
  const result = deriveSettlementFromLedger({ personId: 'p', date: '2026-06-30', contracts: [{ id: 'c', personId: 'p', validFrom: '2025-01-01', salaryCop: 1200000, transportCop: 0 }], entries: [{ id: 'variable', personId: 'p', kind: 'salaryEarning', date: '2025-12-15', amountCop: 120000, salaryFactor: true, state: 'Confirmada' }], coverage: { salary: true, variable: true, novelties: true, payments: true, earnings: true, deductions: true } })
  assert.equal(result.periods.cesantias.days, 180)
  assert.equal(result.integral.benefits.cesantias.baseCop, 1210000)
  assert.deepEqual(result.sources.cesantias.earningIds, ['variable'])
})

test('horas y valoración aplican la misma regla aprobada por vigencia y conservan referencia', () => {
  const policies = [{ id: 'night-change', key: 'enginePolicy', state: 'Aprobada', validFrom: '2026-05-12', value: { nightStartHour: 22 }, previousValue: { nightStartHour: 19 } }]
  const input = ['2026-05-11', '2026-05-12'].map((date, i) => ({ id: String(i), date, lunchIn: '18:00', departure: '20:00' }))
  const days = recalculateDays(input, { policies })
  assert.deepEqual(days.map(d => d.nightMinutes), [60, 0])
  const priced = priceWorkDays(days, [{ salaryCop: 2200000, validFrom: '2026-01-01' }], { policies })
  assert.deepEqual(priced.rows.map(r => r.amountCop), [3500, 0])
  assert.equal(days[1].legal.ruleVersionIds.includes('night-change'), true)
})

test('jornada flexible configurada usa su límite diario por fecha sin alterar semanas anteriores', () => {
  const days = recalculateDays(['2026-05-11', '2026-05-18'].map((date, i) => ({ id: String(i), date, arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '18:00' })), { dailyMinutesByDate: { '2026-05-11': 480, '2026-05-18': 540 } })
  assert.deepEqual(days.map(d => d.proposedExtraMinutes), [60, 0])
})

test('intereses usa capital documentado del período propio aunque el período de cesantías sea diferente', () => {
  const result = comprehensiveSettlement({ benefits: { cesantias: { baseCop: 2400000, days: 180, paidCop: 0 }, intereses: { principalCop: 600000, days: 90, paidCop: 0 }, prima: { baseCop: 2400000, days: 90, paidCop: 0 }, vacaciones: { baseCop: 2200000, days: 360, paidCop: 0, takenDays: 0 } }, earnings: [], deductions: [] })
  assert.equal(result.concepts.find(c => c.key === 'intereses').netCop, 18000)
  const missing = comprehensiveSettlement({ benefits: { cesantias: { baseCop: 2400000, days: 180, paidCop: 0 }, intereses: { days: 90, paidCop: 0 } }, earnings: [], deductions: [] })
  assert.equal(missing.concepts.find(c => c.key === 'intereses').netCop, null)
})

test('vacaciones disfrutadas superiores a las causadas quedan por conciliar', () => {
  const result = comprehensiveSettlement({ benefits: { vacaciones: { baseCop: 2200000, days: 360, paidCop: 0, takenDays: 20 } }, earnings: [], deductions: [] })
  assert.equal(result.concepts.find(c => c.key === 'vacaciones').netCop, null)
  assert.ok(result.missing.includes('Vacaciones'))
})

test('vacaciones disfrutadas con pago previo sin clasificar no descuentan dos veces', () => {
  const result = comprehensiveSettlement({ benefits: { vacaciones: { baseCop: 2200000, days: 360, takenDays: 5, paidCop: 183333 } }, earnings: [], deductions: [] })
  assert.equal(result.concepts.find(c => c.key === 'vacaciones').netCop, null)
  assert.ok(result.missing.includes('Conciliar pago de vacaciones disfrutadas'))
})

test('pago clasificado de vacaciones disfrutadas no vuelve a descontarse del saldo', () => {
  const item = { baseCop: 2200000, days: 360, takenDays: 5, paidCop: 183333, paidPurpose: 'taken' }
  const result = comprehensiveSettlement({ benefits: { vacaciones: item }, earnings: [], deductions: [] })
  assert.equal(result.concepts.find(c => c.key === 'vacaciones').netCop, 733333)
})

test('valoración usa tarifa aprobada vigente en la fecha de trabajo', () => {
  const days = recalculateDays([{ id: 'a', date: '2026-05-11', arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '18:00' }])
  const policies = [{ id: 'rates', key: 'laborRule', state: 'Aprobada', validFrom: '2026-05-01', value: { divisor: 200, extraDayPercent: 30, extraNightPercent: 80 } }]
  const result = priceWorkDays(days, [{ salaryCop: 2200000, validFrom: '2026-01-01' }], { policies })
  assert.equal(result.totalCop, 14300)
  assert.equal(result.rows[0].rateVersionId, 'rates')
})

test('tope solo semanal de 44h/42h con segundos, permisos remunerados vs no remunerados y festivos', () => {
  const weekDays = [
    { id: 'tue', date: '2026-02-24', arrival: '08:05:38', lunchOut: '13:07:51', lunchIn: '14:06:51', departure: '18:15:19' },
    { id: 'wed', date: '2026-02-25', arrival: '08:04:19', lunchOut: '13:19:14', lunchIn: '13:55:00', departure: '18:30:26' },
    { id: 'thu', date: '2026-02-26', arrival: '08:06:27', lunchOut: '13:02:20', lunchIn: '13:56:23', departure: '18:33:15' },
    { id: 'fri', date: '2026-02-27', arrival: '08:04:20', lunchOut: '13:09:07', lunchIn: '14:13:19', departure: '18:10:25' },
    { id: 'sat', date: '2026-02-28', arrival: '08:23:55', lunchOut: '13:01:21', lunchIn: '14:00:45', departure: '16:29:02' },
  ]
  const totalWorkedSec = weekDays.reduce((sum, d) => {
    const s = v => { const [h, m, sec] = v.split(':').map(Number); return h * 3600 + m * 60 + sec }
    return sum + (s(d.lunchOut) - s(d.arrival)) + (s(d.departure) - s(d.lunchIn))
  }, 0)
  // Sin permiso remunerado (o permiso no remunerado): solo excede 44h (158400 s) en la semana
  const unpaid = recalculateDays([{ id: 'mon', date: '2026-02-23', leaveType: 'unpaid', leaveMinutes: 480 }, ...weekDays], { weeklyOnly: true })
  assert.equal(unpaid.reduce((s, d) => s + (d.proposedExtraSeconds ?? 0), 0), totalWorkedSec - 44 * 3600)
  // Con permiso remunerado de 8h (28800 s) el 23/02: cumple 44h con 36h trabajadas
  const paid = recalculateDays([{ id: 'mon', date: '2026-02-23', leaveType: 'paid', leaveMinutes: 480 }, ...weekDays], { weeklyOnly: true })
  assert.equal(paid.reduce((s, d) => s + (d.proposedExtraSeconds ?? 0), 0), totalWorkedSec - 36 * 3600)
  // En semana con lunes festivo no trabajado (2026-05-18), el festivo acredita 8h ordinarias en modo semanal
  const holidayWeek = recalculateDays([
    { id: 'tue', date: '2026-05-19', arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '18:00' },
    { id: 'wed', date: '2026-05-20', arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '18:00' },
    { id: 'thu', date: '2026-05-21', arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '18:00' },
    { id: 'fri', date: '2026-05-22', arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '18:00' },
    { id: 'sat', date: '2026-05-23', arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '16:00' },
  ], { weeklyOnly: true })
  assert.equal(holidayWeek.reduce((s, d) => s + (d.proposedExtraSeconds ?? 0), 0), (4 * 9 + 7 - 36) * 3600)
})

test('clasifica los 8 tipos de hora/recargo de HORAS_EXTRA.md en ordinaria, nocturna, extra y dominical/festiva', () => {
  const days = recalculateDays([
    { id: 'mon', date: '2026-07-20', arrival: '06:00', lunchOut: '12:00', lunchIn: '13:00', departure: '21:00' }, // Festivo 14h: 8h dom/fest diurna + 4h extra dom/fest diurna + 2h extra dom/fest nocturna
    { id: 'tue', date: '2026-07-21', arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '18:00' }, // 9h dentro de horario
    { id: 'wed', date: '2026-07-22', arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '18:00' }, // 9h dentro de horario
    { id: 'thu', date: '2026-07-23', arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '18:00' }, // 9h dentro de horario
    { id: 'fri', date: '2026-07-24', arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '20:00' }, // 11h: 7h ord (8+27+7=42h) + 3h extra diurna + 1h extra nocturna
    { id: 'sun', date: '2026-07-26', arrival: '17:00', lunchOut: null, lunchIn: null, departure: '21:00' }, // Domingo 4h (<=8h): 2h dom/fest diurna + 2h dom/fest nocturna
  ], { weeklyOnly: true })
  assert.equal(days[0].restOrdinaryDaySeconds, 8 * 3600)
  assert.equal(days[0].restExtraDaySeconds, 4 * 3600)
  assert.equal(days[0].restExtraNightSeconds, 2 * 3600)
  assert.equal(days[0].proposedExtraSeconds, 14 * 3600)
  assert.equal(days[4].ordinaryDaySeconds, 7 * 3600)
  assert.equal(days[4].extraDaySeconds, 3 * 3600)
  assert.equal(days[4].extraNightSeconds, 1 * 3600)
  assert.equal(days[5].restOrdinaryDaySeconds, 2 * 3600)
  assert.equal(days[5].restOrdinaryNightSeconds, 2 * 3600)
  assert.equal(days[5].proposedExtraSeconds, 4 * 3600)
})

test('prioriza horario habitual L-V 08:00-18:00 y Sab 08:00-16:00: horas fuera son extras en su día si cumple 44h, y 0 si no cumple', () => {
  const fullWeek = recalculateDays([
    { id: 'mon', date: '2026-03-09', arrival: '07:00', lunchOut: '12:00', lunchIn: '13:00', departure: '20:00' }, // 9h dentro + 1h antes + 2h despues (1h diurna, 1h nocturna)
    { id: 'tue', date: '2026-03-10', arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '18:00' }, // 9h
    { id: 'wed', date: '2026-03-11', arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '18:00' }, // 9h
    { id: 'thu', date: '2026-03-12', arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '18:00' }, // 9h
    { id: 'fri', date: '2026-03-13', arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '18:00' }, // 9h -> 8h completan 44h, 1h extra viernes
    { id: 'sat', date: '2026-03-14', arrival: '07:00', lunchOut: '12:00', lunchIn: '13:00', departure: '16:00' }, // 8h -> todas extras sábado
  ], { weeklyOnly: true })
  assert.equal(fullWeek[0].ordinaryDaySeconds, 9 * 3600)
  assert.equal(fullWeek[0].extraDaySeconds, 2 * 3600)
  assert.equal(fullWeek[0].extraNightSeconds, 1 * 3600)
  assert.equal(fullWeek[1].proposedExtraSeconds, 0)
  assert.equal(fullWeek[4].ordinaryDaySeconds, 8 * 3600)
  assert.equal(fullWeek[4].extraDaySeconds, 1 * 3600)
  assert.equal(fullWeek[5].extraDaySeconds, 8 * 3600)

  const shortWeek = recalculateDays([
    { id: 'mon', date: '2026-03-09', arrival: '07:00', lunchOut: '12:00', lunchIn: '13:00', departure: '20:00' }, // 12h
    { id: 'tue', date: '2026-03-10', arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '18:00' }, // 9h -> total 21h < 44h
  ], { weeklyOnly: true })
  assert.equal(shortWeek.reduce((s, d) => s + (d.proposedExtraSeconds ?? 0), 0), 0)
  assert.equal(shortWeek[0].ordinaryNightSeconds, 1 * 3600)
})

test('calcula continuidad confirmada 23:59 -> 00:00-02:00 y resume por semana, mes y persona en dinero', () => {
  const days = recalculateDays([
    { id: 'sat', date: '2026-05-02', arrival: '06:30', lunchOut: '13:00', lunchIn: '14:00', departure: '23:59' },
    { id: 'sun', date: '2026-05-03', arrival: '00:00', lunchOut: '02:00', lunchIn: '13:00', departure: '20:00' },
  ], { weeklyOnly: true })
  assert.deepEqual(days[0].flags, [])
  assert.deepEqual(days[1].flags, [])
  assert.equal(days[0].workedSeconds, 16.5 * 3600)
  assert.equal(days[1].workedSeconds, 9 * 3600)
  assert.equal(days[1].restOrdinaryDaySeconds, 6 * 3600)
  assert.equal(days[1].restOrdinaryNightSeconds, 3 * 3600)
  assert.equal(days[1].proposedExtraSeconds, 9 * 3600)
  const priced = priceWorkDays(days, [{ validFrom: '2026-01-01', salaryCop: 2200000 }]) // default salaryCoversRestOrdinary = true (solo recargo 0.80 / 1.15 en mayo 2026)
  assert.equal(priced.rows[1].restOrdinaryMode, 'additional')
  assert.equal(priced.rows[1].factors.restOrdinaryDay.additional, 0.8)
  assert.equal(priced.rows[1].factors.restOrdinaryDay.total, 1.8)
  assert.equal(Math.round(priced.rows[1].restOrdinaryDayCop), 6 * 10000 * 0.8)
  assert.equal(Math.round(priced.rows[1].restOrdinaryNightCop), 3 * 10000 * 1.15)
  const summary = summarizeExtras(days, priced)
  assert.equal(summary.restOrdinaryMode, 'additional')
  assert.equal(summary.byWeek.length, 1)
  assert.equal(summary.byMonth.length, 1)
  assert.equal(summary.totals.totalExtraSeconds, 9 * 3600)
  assert.equal(summary.totals.totalCop, summary.breakdown.reduce((s, b) => s + b.cop, 0))

  // Pago por hora/día sin base dominical incluida (salaryCoversRestOrdinary = false -> factor total 1.80 / 2.15)
  const hourlyPaid = priceWorkDays(days, [{ validFrom: '2026-01-01', salaryCop: 2200000, salaryCoversRestOrdinary: false }])
  assert.equal(hourlyPaid.rows[1].restOrdinaryMode, 'total')
  assert.equal(Math.round(hourlyPaid.rows[1].restOrdinaryDayCop), 6 * 10000 * 1.8)
  assert.equal(Math.round(hourlyPaid.rows[1].restOrdinaryNightCop), 3 * 10000 * 2.15)
  assert.equal(summarizeExtras(days, hourlyPaid).restOrdinaryMode, 'total')
})
