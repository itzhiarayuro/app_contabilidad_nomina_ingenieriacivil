import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import NoveltyEntry from './NoveltyEntry'

it('registra vacaciones confirmadas con fechas y días explícitos', () => {
  const save = vi.fn()
  render(<NoveltyEntry personId="p" onSave={save} onCancel={() => {}} />)
  fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-02-01' } })
  fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-02-05' } })
  fireEvent.change(screen.getByLabelText('Días reconocidos'), { target: { value: '5' } })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar novedad' }))
  expect(save).toHaveBeenCalledWith({ personId: 'p', kind: 'vacation', from: '2026-02-01', to: '2026-02-05', days: 5, state: 'Confirmada' })
})
