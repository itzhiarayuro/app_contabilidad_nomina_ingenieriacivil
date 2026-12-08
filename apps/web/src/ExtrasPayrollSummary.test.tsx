import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import ExtrasPayrollSummary from './ExtrasPayrollSummary'
import { priceWorkDays, recalculateDays } from '../../../shared/payroll.mjs'

const build = () => {
  const days = recalculateDays([
    { id: 'mon', date: '2026-07-20', arrival: '06:00', lunchOut: '12:00', lunchIn: '13:00', departure: '21:00' },
    { id: 'tue', date: '2026-07-21', arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '18:00' },
    { id: 'wed', date: '2026-07-22', arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '18:00' },
    { id: 'thu', date: '2026-07-23', arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '18:00' },
    { id: 'fri', date: '2026-07-24', arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '20:00' },
    { id: 'sun', date: '2026-07-26', arrival: '17:00', lunchOut: null, lunchIn: null, departure: '21:00' },
  ], { weeklyOnly: true }) as Parameters<typeof ExtrasPayrollSummary>[0]['days']
  return { days, valuation: priceWorkDays(days, [{ validFrom: '2026-01-01', salaryCop: 2100000 }]) }
}

describe('resumen final y sumatorias por semana y mes', () => {
  it('muestra una sola sumatoria con selector de semana o mes, el extra desglosado y el totalizado', () => {
    const { days, valuation } = build()
    render(<ExtrasPayrollSummary days={days} valuation={valuation} />)
    expect(screen.getByText('Sumatoria de extras por semana')).toBeVisible()
    expect(screen.queryByText('Sumatoria de extras por mes')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Mes' }))
    expect(screen.getByText('Sumatoria de extras por mes')).toBeVisible()
    expect(screen.queryByText('Sumatoria de extras por semana')).toBeNull()
    expect(screen.getByText('Resumen final por persona para nómina')).toBeVisible()
    expect(screen.getByText('Extra desglosado')).toBeVisible()
    expect(screen.getByText('Extra totalizado')).toBeVisible()
    expect(screen.getByText('Total cantidad de todas las extras')).toBeVisible()
    expect(screen.getByText('Total dinero de todas las extras')).toBeVisible()
    expect(screen.getAllByText('Noct. ord. (+35%)').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText(/Modalidad salario mensual fijo/i)).toBeVisible()
    expect(screen.getAllByText('22 h 00 min').length).toBeGreaterThanOrEqual(1)
  })

  it('permite mostrar solo la sumatoria o solo el resumen final para nómina', () => {
    const { days, valuation } = build()
    const { rerender } = render(<ExtrasPayrollSummary days={days} valuation={valuation} view="summary" />)
    expect(screen.getByText('Sumatoria de extras por semana')).toBeVisible()
    expect(screen.queryByText('Resumen final por persona para nómina')).toBeNull()
    rerender(<ExtrasPayrollSummary days={days} valuation={valuation} view="payroll" />)
    expect(screen.queryByText('Sumatoria de extras por semana')).toBeNull()
    expect(screen.getByText('Resumen final por persona para nómina')).toBeVisible()
  })

  it('muestra Pendiente de salario cuando no hay base salarial documentada', () => {
    const days = recalculateDays([
      { id: 'sun', date: '2026-03-08', arrival: '08:00', lunchOut: '13:00', lunchIn: '14:00', departure: '18:00' },
    ], { weeklyOnly: true }) as Parameters<typeof ExtrasPayrollSummary>[0]['days']
    render(<ExtrasPayrollSummary days={days} valuation={null} />)
    expect(screen.getAllByText('Pendiente de salario').length).toBeGreaterThanOrEqual(1)
  })
})
