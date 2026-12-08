import { test } from 'node:test'
import assert from 'node:assert/strict'
import { projectRun, projectSettlement } from '../shared/calculation.mjs'
import { baselinePolicy } from '../shared/rules.mjs'

test('exceso semanal no se duplica con diario ni se arrastra a la semana siguiente', () => {
  const events = [
    ['ARRIVAL', '2026-11-23T13:00:00Z'], ['DEPARTURE', '2026-11-23T21:00:00Z'],
    ['ARRIVAL', '2026-11-30T13:00:00Z'], ['DEPARTURE', '2026-11-30T21:00:00Z'],
  ].map(([type, receivedAt]) => ({ type, receivedAt }))
  const result = projectRun({
    events, contract: { salaryCop: 2100000 }, schedule: { dailyMinutes: 420, weeklyMinutes: 480 },
    rules: [{ validFrom: '2026-01-01', value: { divisor: 210, extraDayPercent: 25, extraNightPercent: 75 } }],
  })
  assert.equal(result.registeredMinutes, 960)
  assert.equal(result.proposedExtraMinutes, 120)
  assert.equal(result.amountCop, 25000)
})

for (const fixture of [
  { name: 'jornada sin exceso no genera extras', from: '2026-11-23T13:00:00Z', to: '2026-11-23T20:00:00Z', daily: 420, minutes: 420, extra: 0, amount: 0 },
  { name: 'extra diurna', from: '2026-11-23T13:00:00Z', to: '2026-11-23T21:00:00Z', daily: 420, minutes: 480, extra: 60, amount: 12500 },
  { name: 'extra nocturna', from: '2026-11-24T00:00:00Z', to: '2026-11-24T02:00:00Z', daily: 60, minutes: 120, extra: 60, amount: 17500 },
]) test(`regresión previa a configuración: ${fixture.name}`, () => {
  const result = projectRun({ events: [{ type: 'ARRIVAL', receivedAt: fixture.from }, { type: 'DEPARTURE', receivedAt: fixture.to }], contract: { salaryCop: 2100000 }, schedule: { dailyMinutes: fixture.daily, weeklyMinutes: 2520 }, rules: [{ validFrom: '2026-01-01', value: { divisor: 210, extraDayPercent: 25, extraNightPercent: 75 } }] })
  assert.deepEqual([result.registeredMinutes, result.proposedExtraMinutes, result.amountCop], [fixture.minutes, fixture.extra, fixture.amount])
})
test('regresión previa a configuración: liquidación de treinta días', () => {
  assert.deepEqual(projectSettlement({ contract: { validFrom: '2026-11-01', validTo: '2026-11-30', salaryCop: 2100000, transportCop: 0 }, obligations: [{ amountCop: 12500 }] }).concepts, { cesantiasCop: 175000, interesesCop: 1750, primaCop: 175000, vacacionesCop: 87500, extrasCop: 12500 })
})

test('motor consume franja y bases de la configuración recibida', () => {
  const policies = [{ id: 'custom-policy', key: 'enginePolicy', validFrom: '2026-01-01', value: { ...baselinePolicy, nightStartHour: 22, yearDays: 300 } }]
  const result = projectRun({ events: [{ type: 'ARRIVAL', receivedAt: '2026-11-24T00:00:00Z' }, { type: 'DEPARTURE', receivedAt: '2026-11-24T02:00:00Z' }], contract: { salaryCop: 2100000 }, schedule: { dailyMinutes: 60, weeklyMinutes: 2520 }, rules: [{ validFrom: '2026-01-01', value: { divisor: 210, extraDayPercent: 25, extraNightPercent: 75 } }], policies })
  assert.equal(result.amountCop, 12500)
  assert.equal(projectSettlement({ contract: { validFrom: '2026-11-01', validTo: '2026-11-30', salaryCop: 2100000 }, obligations: [], policies }).concepts.primaCop, 210000)
})

test('franja histórica no aplica 19 horas antes del cambio legal', () => {
  const result = projectRun({ events: [{ type: 'ARRIVAL', receivedAt: '2025-01-10T23:00:00Z' }, { type: 'DEPARTURE', receivedAt: '2025-01-11T01:00:00Z' }], contract: { salaryCop: 2300000 }, schedule: { dailyMinutes: 60, weeklyMinutes: 2760 }, rules: [{ validFrom: '2025-01-01', value: { divisor: 230, extraDayPercent: 25, extraNightPercent: 75 } }] })
  assert.equal(result.amountCop, 12500)
})

test('ruta de marcaciones en vivo usa tarifa aprobada y conserva vigencia semanal', () => {
  const result = projectRun({ events: [{ type: 'ARRIVAL', receivedAt: '2026-05-11T13:00:00Z' }, { type: 'DEPARTURE', receivedAt: '2026-05-11T15:00:00Z' }], contract: { salaryCop: 2200000 }, schedule: { dailyMinutes: 60, weeklyMinutes: 2520 }, rules: [{ validFrom: '2026-01-01', value: { divisor: 220, extraDayPercent: 25, extraNightPercent: 75 } }], policies: [{ id: 'approved', key: 'laborRule', state: 'Aprobada', validFrom: '2026-05-01', value: { divisor: 200, extraDayPercent: 30, extraNightPercent: 80 } }] })
  assert.equal(result.amountCop, 14300)
})
