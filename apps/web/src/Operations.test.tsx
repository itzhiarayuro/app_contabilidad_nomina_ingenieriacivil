import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import Operations from './Operations'

describe('recorridos observables con repositorio ficticio', () => {
  it('empleado consiente, marca jornada y confirma salida', async () => {
    const command = vi.fn().mockResolvedValue({ id: 'event-1', receivedAt: '2026-11-26T13:00:00Z' })
    render(<Operations companyId="alpha" role="Empleado" uid="employee-a" command={command} read={async () => []} />)
    expect(screen.getByRole('button', { name: 'Llegué' })).toBeDisabled()
    fireEvent.click(screen.getByRole('checkbox', { name: /política ficticia/i }))
    fireEvent.click(screen.getByRole('button', { name: /confirmar consentimiento/i }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Llegué' })).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: 'Llegué' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Salí a almuerzo' })).toBeVisible())
    fireEvent.click(screen.getByRole('button', { name: 'Salí a almuerzo' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Regresé de almuerzo' })).toBeVisible())
    fireEvent.click(screen.getByRole('button', { name: 'Regresé de almuerzo' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Salí' })).toBeVisible())
    fireEvent.click(screen.getByRole('button', { name: 'Salí' }))
    expect(screen.getByRole('dialog', { name: /confirmar salida final/i })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: /confirmar salida definitiva/i }))
    await waitFor(() => expect(command).toHaveBeenCalledWith('punch', expect.objectContaining({ type: 'DEPARTURE' })))
  })
  it('GH resuelve una excepción motivada sin editar el hecho', async () => {
    const command = vi.fn().mockResolvedValue({ id: 'decision-1' })
    render(<Operations companyId="alpha" role="GH" uid="gh-a" command={command} read={async () => [{ id: 'case-1', kind: 'Offline', state: 'Abierta', ownerUid: 'employee-a' }]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Excepciones' }))
    fireEvent.click(await screen.findByRole('button', { name: /revisar case-1/i }))
    fireEvent.change(screen.getByRole('textbox', { name: /justificación/i }), { target: { value: 'Revisado con evidencia ficticia' } })
    fireEvent.click(screen.getByRole('button', { name: /resolver caso/i }))
    await waitFor(() => expect(command).toHaveBeenCalledWith('resolve', expect.objectContaining({ targetId: 'case-1', outcome: 'Resuelta' })))
  })
})
