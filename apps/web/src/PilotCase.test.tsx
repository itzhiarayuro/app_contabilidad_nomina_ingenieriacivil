import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import PilotCase, { attachJonathanComparison, type Pilot } from './PilotCase'

describe('comparación del caso importado', () => {
  it('enlaza la controversia solo al recálculo de Jonathan', () => {
    const base = { sources: [], payroll: { salaryCop: null, paidCop: null }, days: [] }
    const cases = attachJonathanComparison([
      { ...base, id: 'claim-j', name: 'Jonathan D Armero', argumentsFromSource: [{ sourceId: 'doc', paragraph: 2, text: 'Argumento' }] },
      { ...base, id: 'calc-j', name: 'Jonathan · recálculo', method: 'punch-recalculation-v2', sourceCaseId: 'claim-j' },
      { ...base, id: 'claim-a', name: 'Ana Prueba', argumentsFromSource: [{ sourceId: 'doc', paragraph: 2, text: 'Argumento' }] },
      { ...base, id: 'calc-a', name: 'Ana · recálculo', method: 'punch-recalculation-v2', sourceCaseId: 'claim-a' },
    ] as Pilot[])
    expect(cases.find(item => item.id === 'calc-j')?.jonathanComparison?.subject).toBe('Jonathan')
    expect(cases.find(item => item.id === 'calc-a')?.jonathanComparison).toBeUndefined()
  })

  it('muestra la diferencia, su celda fuente y dinero pendiente sin afirmar una deuda', () => {
    render(<PilotCase role="Empleado" data={{ id: 'case-a', name: 'Persona de prueba', sources: [], argumentsFromSource: [{ sourceId: 'source-a', paragraph: 4, text: 'Argumento general' }], payroll: { salaryCop: null, paidCop: null }, days: [{ id: 'day', date: '2026-06-01', month: '2026-06', hasPunch: true, sourceRef: 'Junio!A7:P7', sourceId: 'source-a', arrival: '06:00', lunchOut: '12:00', lunchIn: '13:00', departure: '17:30', workedMinutes: 630, allowanceMinutes: 480, excelExtraMinutes: 30, referenceExtraMinutes: 150, differenceMinutes: 120, flags: ['Diferencia de fórmula'], formulas: { M7: 'MAX(0,I7-17/24)' } }] }} save={async () => true} documents={[]} />)
    expect(screen.getByRole('heading', { name: 'Persona de prueba' })).toBeVisible()
    expect(screen.getByText('Base salarial pendiente')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Ordenar por Semana del mes' })).toBeVisible()
    expect(screen.queryByRole('heading', { name: 'Lo que plantea el documento' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Ordenar por Cálculo según Jhonatan' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /desplegar semana del 01\/06\/2026/i }))
    fireEvent.click(screen.getByRole('button', { name: /ver 01\/06\/2026/i }))
    expect(screen.getByText('Junio!A7:P7')).toBeVisible()
    expect(screen.getByText('MAX(0,I7-17/24)')).toBeVisible()
    expect(screen.queryByText(/deuda confirmada/i)).toBeNull()
  })

  it('permite revisar por día el recálculo de marcaciones y los escenarios de oficina y campo', () => {
    render(<PilotCase role="GH" data={{ id: 'new-case', name: 'Persona de prueba · recálculo', method: 'punch-recalculation-v2', sources: [], jonathanComparison: { subject: 'Jonathan', days: [{ id: 'claim', date: '2026-05-08', excelExtraMinutes: 60, sourceRef: 'Mayo!A14:P14', formulas: {} }], arguments: [{ paragraph: 8, text: 'Se reporta una hora adicional.' }] }, payroll: { salaryCop: null, paidCop: null }, days: [{ id: 'new-day', date: '2026-05-08', month: '2026-05', hasPunch: true, sourceRef: 'Mayo!A14:I14', sourceId: 'source-a', arrival: null, lunchOut: null, lunchIn: '06:00', departure: '14:30', workedMinutes: null, allowanceMinutes: null, excelExtraMinutes: null, referenceExtraMinutes: null, differenceMinutes: null, flags: ['Revisar almuerzo'], formulas: {}, markedBlockMinutes: 510, pauseMinutes: null, officeOutsideMinutes: null, nightMinutes: null, restMinutes: null, dailyAboveEightMinutes: null, weeklyExcessMinutes: null, week: '2026-05-04', blocks: [{ from: '06:00', to: '14:30', minutes: 510, startMinute: 360, endMinute: 870 }], legal: { weeklyLimitMinutes: 2640, nightFromMinute: 1140, nightToMinute: 360, restSurchargePercent: 80, sunday: false, holiday: false } }] }} save={async () => true} documents={[]} />)
    expect(screen.getByText('Oficina 1')).toBeVisible()
    expect(screen.getByText('Campo')).toBeVisible()
    expect(screen.getByRole('combobox', { name: 'Filtrar Fecha' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Ordenar por Cálculo según Jhonatan' })).toBeVisible()
    expect(screen.getAllByText('Revisar almuerzo').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: /desplegar semana del 04\/05\/2026/i }))
    fireEvent.click(screen.getByRole('button', { name: /ver 08\/05\/2026/i }))
    expect(screen.getByText('Mayo!A14:I14')).toBeVisible()
    expect(screen.getByText(/06:00–14:30/)).toBeVisible()
    expect(screen.getByText('Inicio del bloque (H)')).toBeVisible()
    expect(screen.queryByText('Extras en el Excel')).toBeNull()
  })

  it('clasifica extras reales al abrir un recálculo histórico que aún no fue enriquecido por el servidor', () => {
    render(<PilotCase role="GH" data={{ id: 'raw-recalculation', name: 'Persona general · recálculo', method: 'punch-recalculation-v2', sources: [], payroll: { salaryCop: null, paidCop: null }, days: [{ id: 'raw-day', date: '2026-06-01', month: '2026-06', hasPunch: true, sourceRef: 'Junio!A7:I7', sourceId: 'source-a', arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '18:00', workedMinutes: 540, allowanceMinutes: null, excelExtraMinutes: null, referenceExtraMinutes: null, differenceMinutes: null, flags: [], formulas: {}, markedBlockMinutes: 540, pauseMinutes: 60, officeOutsideMinutes: 0, nightMinutes: 0, restMinutes: 0, dailyAboveEightMinutes: 60, weeklyExcessMinutes: 0, week: '2026-06-01', blocks: [{ from: '08:00', to: '12:00', minutes: 240, startMinute: 480, endMinute: 720 }, { from: '13:00', to: '18:00', minutes: 300, startMinute: 780, endMinute: 1080 }], legal: { weeklyLimitMinutes: 2640, nightFromMinute: 1140, nightToMinute: 360, restSurchargePercent: 80, sunday: false, holiday: false } }] }} save={async () => true} documents={[]} />)
    fireEvent.click(screen.getByRole('button', { name: /desplegar semana del 01\/06\/2026/i }))
    const row = screen.getByRole('row', { name: /01\/06\/2026 Lun 1 23 Ordinario/i })
    expect(within(row).getAllByText('1 h 00 min')).toHaveLength(2)
  })
})
