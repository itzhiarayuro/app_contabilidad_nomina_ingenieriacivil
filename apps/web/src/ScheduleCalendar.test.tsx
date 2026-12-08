import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import ScheduleCalendar from './ScheduleCalendar'

it('horario flexible permite guardar límite diario de nueve horas con vigencia', async () => {
  const save = vi.fn(async () => true)
  render(<ScheduleCalendar templates={[{ id: 'field', label: 'Campo', validFrom: '2026-05-01', flexible: true, week: Array.from({ length: 7 }, () => []), exceptions: [] }]} save={save} />)
  fireEvent.click(screen.getByRole('button', { name: 'Editar Campo' }))
  fireEvent.change(screen.getByLabelText('Máximo ordinario diario (horas)'), { target: { value: '9' } })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar horario' }))
  expect(save).toHaveBeenCalledWith('template', expect.objectContaining({ record: expect.objectContaining({ dailyOrdinaryMinutes: 540 }) }))
})

it('una fecha específica permite revisar y editar sus dos bloques', async () => {
  const save = vi.fn(async () => true)
  render(<ScheduleCalendar templates={[{ id: 'gh', label: 'GH', validFrom: '2026-05-01', flexible: false, week: Array.from({ length: 7 }, () => []), exceptions: [{ date: '2026-05-12', blocks: [['08:00', '12:00'], ['13:00', '17:00']] }] }]} save={save} />)
  fireEvent.click(screen.getByRole('button', { name: 'Editar GH' }))
  fireEvent.change(screen.getByLabelText('2026-05-12 bloque 2 hasta'), { target: { value: '18:00' } })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar horario' }))
  expect(save).toHaveBeenCalledWith('template', expect.objectContaining({ record: expect.objectContaining({ exceptions: [{ date: '2026-05-12', blocks: [['08:00', '12:00'], ['13:00', '18:00']] }] }) }))
})
