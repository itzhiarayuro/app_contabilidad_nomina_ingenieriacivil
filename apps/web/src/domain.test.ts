import { describe, expect, it } from 'vitest'
import { webcrypto } from 'node:crypto'
import { nextAction, geofence, splitWork, calculate, balance, allocation, previewImport, liquidation, reconstruct, exportEvidence } from './domain'

describe('contrato público del dominio — corte 3–9', () => {
  it('mantiene secuencia y ubicación no verificable separadas de ausencia', () => {
    expect(nextAction([])).toBe('ARRIVAL')
    expect(nextAction(['ARRIVAL', 'LUNCH_OUT', 'LUNCH_IN'])).toBe('DEPARTURE')
    expect(geofence(null, [{ latitude: 4, longitude: -74, radiusMeters: 100 }])).toBe('Ubicación no verificable')
    expect(geofence({ latitude: 4, longitude: -74, accuracyMeters: 10 }, [{ latitude: 4, longitude: -74, radiusMeters: 100 }])).toBe('Dentro de sede')
  })
  it('segmenta medianoche y franja 19–06 con vigencias explícitas', () => {
    const segments = splitWork('2026-07-14T23:30:00-05:00', '2026-07-15T06:30:00-05:00', ['2026-07-15'])
    expect(segments.map(s => [s.minutes, s.night, s.ruleDate])).toEqual([
      [30, true, '2026-07-14'], [360, true, '2026-07-15'], [30, false, '2026-07-15'],
    ])
  })
  it('usa divisor de cada tramo y no duplica exceso diario y semanal', () => {
    const result = calculate([
      { date: '2026-07-14', minutes: 540, salaryCop: 2200000, dailyLimit: 480, weeklyLimit: 2520 },
      { date: '2026-07-15', minutes: 480, salaryCop: 2100000, dailyLimit: 480, weeklyLimit: 2520 },
    ])
    expect(result.rows.map(r => r.divisor)).toEqual([220, 210])
    expect(result.proposedExtraMinutes).toBe(60)
    expect(calculate([{ date: '2026-07-15', minutes: 600, salaryCop: 2100000, dailyLimit: 480, weeklyLimit: 480 }]).proposedExtraMinutes).toBe(120)
  })
  it('respeta jornada y nocturnidad históricas antes de 2026', () => {
    expect(splitWork('2024-05-13T19:00:00-05:00', '2024-05-13T21:30:00-05:00').map(s => [s.minutes, s.night])).toEqual([[120, false], [30, true]])
    expect(calculate([{ date: '2024-05-13', minutes: 60, salaryCop: 1000000, dailyLimit: 480, weeklyLimit: 2880 }]).rows[0].divisor).toBe(235)
  })
  it('saldo conserva fecha máxima aunque se difiera el pago', () => {
    expect(balance({ amountCop: 10000, dueAt: '2026-07-31', mode: 'FIN_CONTRATO' }, [3000], '2026-08-01')).toEqual({ causedCop: 10000, paidCop: 3000, outstandingCop: 7000, overdue: true })
  })
  it('rechaza asignaciones incompletas y distribuye sin perder COP', () => {
    expect(() => allocation(101, [{ projectId: 'p', percent: 90 }])).toThrow()
    expect(allocation(101, [{ projectId: 'p', percent: 50 }, { projectId: 'q', percent: 50 }]).reduce((a, b) => a + b.amountCop, 0)).toBe(101)
  })
  it('preview anónimo marca errores por fila y prima siempre proporcional', () => {
    expect(previewImport('personId,amountCop\nanon-1,100\nnombre real,200\nanon-2,-1').errors.map(e => e.row)).toEqual([3, 4])
    expect(liquidation({ salaryCop: 3600000, days: 30, transportCop: 0 }).concepts.primaCop).toBe(300000)
  })
  it('reconstruye bloques sin contar almuerzo y exporta hash reproducible', async () => {
    Object.defineProperty(globalThis.crypto, 'subtle', { configurable: true, value: webcrypto.subtle })
    const facts = [
      { type: 'ARRIVAL', receivedAt: '2026-07-15T13:00:00Z' },
      { type: 'LUNCH_OUT', receivedAt: '2026-07-15T17:00:00Z' },
      { type: 'LUNCH_IN', receivedAt: '2026-07-15T18:00:00Z' },
      { type: 'DEPARTURE', receivedAt: '2026-07-15T22:00:00Z' },
    ] as const
    expect(reconstruct([...facts]).map(interval => interval.minutes)).toEqual([240, 240])
    const first = await exportEvidence({ companyId: 'alpha', facts })
    const second = await exportEvidence({ companyId: 'alpha', facts })
    expect(first.sha256).toMatch(/^[a-f0-9]{64}$/)
    expect(first).toEqual(second)
  })
})
