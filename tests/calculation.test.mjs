import { test } from 'node:test'
import assert from 'node:assert/strict'
import { projectRun } from '../shared/calculation.mjs'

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
