import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import IntegralSettlement from './IntegralSettlement'

it('permite indicar períodos y pagos por concepto y guardar información pendiente', () => {
  const onSave = vi.fn()
  render(<IntegralSettlement onSave={onSave} onCancel={() => {}} />)
  fireEvent.change(screen.getByLabelText('Base de cesantías'), { target: { value: '2400000' } })
  fireEvent.change(screen.getByLabelText('Días de cesantías'), { target: { value: '180' } })
  fireEvent.change(screen.getByLabelText('Pagado anteriormente de cesantías'), { target: { value: '200000' } })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar liquidación para revisión' }))
  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ benefits: expect.objectContaining({ cesantias: { baseCop: 2400000, days: 180, paidCop: 200000 } }), earnings: null, deductions: null }))
})
