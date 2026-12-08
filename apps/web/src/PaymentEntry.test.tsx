import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import PaymentEntry from './PaymentEntry'

it('registra referencia única y liquidación elegida sin crear un pago supuesto', () => {
  const save = vi.fn()
  render(<PaymentEntry personId="p" settlements={[{ id: 's', personId: 'p', date: '2026-12-04', state: 'Cerrada' }, { id: 'other', personId: 'other', date: '2026-12-04' }]} onSave={save} onCancel={() => {}} />)
  fireEvent.change(screen.getByLabelText('Tipo de pago'), { target: { value: 'settlementPayment' } })
  fireEvent.change(screen.getByLabelText('Liquidación relacionada'), { target: { value: 's' } })
  fireEvent.change(screen.getByLabelText('Referencia única del comprobante'), { target: { value: 'BANCO-002' } })
  fireEvent.change(screen.getByLabelText('Importe COP'), { target: { value: '50000' } })
  fireEvent.change(screen.getByLabelText('Comprobante o motivo'), { target: { value: 'Abono comprobado' } })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar comprobante' }))
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ personId: 'p', settlementId: 's', amountCop: 50000, reference: 'BANCO-002' }))
})

it('asocia un pago previo a una prestación y su período exacto', () => {
  const save = vi.fn()
  render(<PaymentEntry personId="p" settlements={[]} onSave={save} onCancel={() => {}} />)
  fireEvent.change(screen.getByLabelText('Tipo de pago'), { target: { value: 'benefitPayment' } })
  fireEvent.change(screen.getByLabelText('Prestación'), { target: { value: 'prima' } })
  fireEvent.change(screen.getByLabelText('Período desde'), { target: { value: '2026-07-01' } })
  fireEvent.change(screen.getByLabelText('Período hasta'), { target: { value: '2026-12-31' } })
  fireEvent.change(screen.getByLabelText('Referencia única del comprobante'), { target: { value: 'P-1' } })
  fireEvent.change(screen.getByLabelText('Importe COP'), { target: { value: '100000' } })
  fireEvent.change(screen.getByLabelText('Comprobante o motivo'), { target: { value: 'Prima pagada' } })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar comprobante' }))
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ benefitKey: 'prima', periodFrom: '2026-07-01', periodTo: '2026-12-31', amountCop: 100000 }))
})

it('distribuye un abono de liquidación entre conceptos visibles', () => {
  const save = vi.fn()
  render(<PaymentEntry personId="p" settlements={[{ id: 's', personId: 'p', concepts: [{ key: 'cesantias', label: 'Cesantías' }, { key: 'prima', label: 'Prima' }] }]} onSave={save} onCancel={() => {}} />)
  fireEvent.change(screen.getByLabelText('Tipo de pago'), { target: { value: 'settlementPayment' } })
  fireEvent.change(screen.getByLabelText('Liquidación relacionada'), { target: { value: 's' } })
  fireEvent.click(screen.getByLabelText('Distribuir por concepto'))
  fireEvent.change(screen.getByLabelText('Cesantías'), { target: { value: '50000' } })
  fireEvent.change(screen.getByLabelText('Prima'), { target: { value: '30000' } })
  fireEvent.change(screen.getByLabelText('Importe COP'), { target: { value: '80000' } })
  fireEvent.change(screen.getByLabelText('Referencia única del comprobante'), { target: { value: 'L-1' } })
  fireEvent.change(screen.getByLabelText('Comprobante o motivo'), { target: { value: 'Abono' } })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar comprobante' }))
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ allocations: { cesantias: 50000, prima: 30000 } }))
})
