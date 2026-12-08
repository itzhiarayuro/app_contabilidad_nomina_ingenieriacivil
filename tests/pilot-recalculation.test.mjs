import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildRecalculatedCase, legalRuleAt, colombianHolidays } from '../shared/pilot-recalculation.mjs'

const serial = date => (Date.parse(`${date}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86400000
const cell = value => ({ value, formula: null })
const clock = (hours, minutes = 0) => cell((hours * 60 + minutes) / 1440)
const source = cells => ({ name: 'Persona sintética', sources: [{ id: 'book', name: 'control.xlsx', sha256: 'hash', format: '.xlsx' }], sheets: [{ name: 'Abril', sourceId: 'book', cells }], documents: [] })

test('recalcula con las cuatro marcaciones y conserva una pausa corta real, ignorando los totales del Excel', () => {
  const result = buildRecalculatedCase(source({ A7: cell(serial('2026-04-29')), E7: clock(8), F7: clock(12), H7: clock(12, 34), I7: clock(18), K7: cell(0), L7: cell(0), P7: cell(999) }))
  const day = result.days[0]
  assert.equal(day.workedMinutes, 566)
  assert.equal(day.pauseMinutes, 34)
  assert.equal(day.markedBlockMinutes, 566)
  assert.equal(day.officeOutsideMinutes, 26)
  assert.equal(day.legal.weeklyLimitMinutes, 2640)
  assert.equal(day.sourceRef, 'Abril!A7:I7')
  assert.equal(result.method, 'punch-recalculation-v2')
})

test('una jornada larga sin pausa deja neto pendiente; la jornada corta se calcula', () => {
  const result = buildRecalculatedCase(source({
    A7: cell(serial('2026-05-07')), H7: clock(13), I7: clock(15), K7: cell(800),
    A8: cell(serial('2026-05-08')), H8: clock(6), I8: clock(14, 30), K8: cell(510),
  }))
  assert.equal(result.days[0].workedMinutes, 120)
  assert.equal(result.days[1].markedBlockMinutes, 510)
  assert.equal(result.days[1].workedMinutes, null)
  assert.ok(result.days[1].flags.includes('Revisar almuerzo'))
  assert.equal(result.days[1].weeklyExcessMinutes, null)
})

test('par vacío seguido de marca incompleta no inventa ocho horas de almuerzo', () => {
  const result = buildRecalculatedCase(source({ A7: cell(serial('2026-05-08')), E7: clock(0), F7: clock(0), H7: clock(8) }))
  assert.equal(result.days[0].pauseMinutes, null)
  assert.ok(result.days[0].flags.includes('Marcación incompleta'))
})

test('la semana cruza de abril a mayo sin reiniciar el límite legal', () => {
  const cells = {}
  for (const [index, date] of ['2026-04-27', '2026-04-28', '2026-04-29', '2026-04-30', '2026-05-01', '2026-05-02'].entries()) {
    const row = index + 7
    cells[`A${row}`] = cell(serial(date))
    cells[`E${row}`] = clock(8)
    cells[`F${row}`] = clock(12)
    cells[`H${row}`] = clock(13)
    cells[`I${row}`] = clock(17)
  }
  const days = buildRecalculatedCase(source(cells)).days
  assert.equal(days.find(day => day.date === '2026-05-02').weeklyExcessMinutes, 240)
  assert.equal(days.find(day => day.date === '2026-05-01').legal.holiday, true)
  assert.equal(days.find(day => day.date === '2026-05-02').legal.weeklyLimitMinutes, 2640)
})

test('23:59 es el último minuto demostrado y se marca como posible continuidad', () => {
  const result = buildRecalculatedCase(source({ A7: cell(serial('2026-05-02')), E7: clock(6, 30), F7: clock(13), H7: clock(14), I7: clock(23, 59) }))
  assert.equal(result.days[0].workedMinutes, 989)
  assert.equal(result.days[0].departure, '23:59')
  assert.ok(result.days[0].flags.includes('Salida 23:59: continuidad por verificar'))
})

test('el calendario y los cambios normativos conservan sus fechas de vigencia', () => {
  assert.equal(colombianHolidays(2026).has('2026-04-02'), true)
  assert.equal(colombianHolidays(2026).has('2026-06-08'), true)
  assert.equal(colombianHolidays(2026).has('2026-11-16'), true)
  assert.equal(legalRuleAt('2026-07-14').weeklyLimitMinutes, 2640)
  assert.equal(legalRuleAt('2026-07-15').weeklyLimitMinutes, 2520)
  assert.equal(legalRuleAt('2026-06-30').restSurchargePercent, 80)
  assert.equal(legalRuleAt('2026-07-01').restSurchargePercent, 90)
  assert.equal(legalRuleAt('2025-12-24').nightFromMinute, 1260)
  assert.equal(legalRuleAt('2025-12-25').nightFromMinute, 1140)
})

test('conserva segundos exactos desde el Excel en marcaciones, pausa y neto', () => {
  const hms = (h, m, s) => cell((h * 3600 + m * 60 + s) / 86400)
  const result = buildRecalculatedCase(source({
    A7: cell(serial('2026-02-16')),
    E7: hms(7, 2, 37),
    F7: hms(13, 6, 54),
    H7: hms(14, 10, 34),
    I7: hms(23, 40, 40),
  }))
  const day = result.days[0]
  assert.equal(day.arrival, '07:02:37')
  assert.equal(day.lunchOut, '13:06:54')
  assert.equal(day.lunchIn, '14:10:34')
  assert.equal(day.departure, '23:40:40')
  assert.equal(day.workedSeconds, (13 * 3600 + 6 * 60 + 54) - (7 * 3600 + 2 * 60 + 37) + (23 * 3600 + 40 * 60 + 40) - (14 * 3600 + 10 * 60 + 34))
  assert.equal(day.pauseSeconds, (14 * 3600 + 10 * 60 + 34) - (13 * 3600 + 6 * 60 + 54))
})
