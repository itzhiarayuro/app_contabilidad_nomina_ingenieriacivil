import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import Rules from './Rules'

it('muestra vigente y envía propuesta motivada sin publicar el valor', async () => {
  const command = vi.fn(async () => ({ rules: [{ id: 'night', key: 'enginePolicy', field: 'nightStartHour', category: 'Horas', name: 'Inicio nocturno', description: 'Hora local', value: 19, versionId: 'v1', state: 'Pendiente de validación legal', editable: true, validFrom: '2026-01-01', actorUid: 'Migración' }], proposals: [], history: [], canApprove: false }))
  render(<Rules companyId="alpha" role="GH" command={command} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Proponer cambio: Inicio nocturno' }))
  fireEvent.change(screen.getByLabelText('Nuevo valor'), { target: { value: '20' } })
  fireEvent.change(screen.getByLabelText('Vigente desde'), { target: { value: '2026-12-05' } })
  fireEvent.change(screen.getByLabelText('Motivo y fuente'), { target: { value: 'Fuente sintética' } })
  fireEvent.click(screen.getByRole('button', { name: 'Enviar propuesta' }))
  await waitFor(() => expect(command).toHaveBeenCalledWith('proposeRule', expect.objectContaining({ value: 20, baseVersionId: 'v1', reason: 'Fuente sintética' })))
  expect(screen.queryByRole('button', { name: 'Aprobar' })).toBeNull()
})
