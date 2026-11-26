import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import PilotCase from './PilotCase'

describe('comparación del caso importado', () => {
  it('muestra la diferencia, su celda fuente y dinero pendiente sin afirmar una deuda', () => {
    render(<PilotCase role="Empleado" data={{ id: 'case-a', name: 'Persona de prueba', sources: [], payroll: { salaryCop: null, paidCop: null }, days: [{ id: 'day', date: '2026-06-01', month: '2026-06', hasPunch: true, sourceRef: 'Junio!A7:P7', sourceId: 'source-a', arrival: '06:00', lunchOut: '12:00', lunchIn: '13:00', departure: '17:30', workedMinutes: 630, allowanceMinutes: 480, excelExtraMinutes: 30, referenceExtraMinutes: 150, differenceMinutes: 120, flags: ['Diferencia de fórmula'], formulas: { M7: 'MAX(0,I7-17/24)' } }] }} save={async () => true} documents={[]} />)
    expect(screen.getByRole('heading', { name: 'Persona de prueba' })).toBeVisible()
    expect(screen.getByText('Base salarial pendiente')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: /ver 01\/06\/2026/i }))
    expect(screen.getByText('Junio!A7:P7')).toBeVisible()
    expect(screen.getByText('MAX(0,I7-17/24)')).toBeVisible()
    expect(screen.queryByText(/deuda confirmada/i)).toBeNull()
  })
})
