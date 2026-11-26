import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from './App'

describe('demo de operación verificable', () => {
  it('ofrece contexto local de identidad e invitación sin prometer acceso real', () => {
    render(<App />)
    expect(screen.getByText(/emulador local · demo/i)).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: /acceso e invitación/i }))
    expect(screen.getByRole('heading', { name: /acceso e invitaciones/i })).toBeVisible()
    expect(screen.getByText(/no envía invitaciones/i)).toBeVisible()
    expect(screen.getByRole('textbox', { name: /empresa demo/i })).toBeVisible()
    expect(screen.getByRole('textbox', { name: /correo ficticio/i })).toBeVisible()
    expect(screen.getByRole('button', { name: /entrar en auth emulator/i })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: /identidad demo supervisor/i }))
    expect(screen.getByText(/identidad simulada: supervisor/i)).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Hoy en el equipo' })).toBeVisible()
  })
  it('muestra un inicio claro para el empleado sin atribuirle datos reales', () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: /mi jornada/i })).toBeVisible()
    expect(screen.getByText(/datos ficticios/i)).toBeVisible()
    expect(screen.getByRole('button', { name: /supervisor/i })).toBeVisible()
  })

  it('cambia el trabajo visible y la prioridad al elegir cada rol', () => {
    render(<App />)
    const expectations = [
      ['Supervisor', 'Hoy en el equipo', 'Evento fuera de secuencia'],
      ['GH', 'Novedades y cortes', 'Campo contractual sin confirmar'],
      ['Gerencia', 'Decisiones con contexto', 'Costo por proyecto'],
      ['Super Admin', 'Integridad del servicio', 'Aislamiento multiempresa'],
    ]
    for (const [role, heading, detail] of expectations) {
      fireEvent.click(screen.getByRole('button', { name: role }))
      expect(screen.getByRole('heading', { name: heading })).toBeVisible()
      expect(screen.getByText(detail, { exact: false })).toBeVisible()
    }
  })

  it('aplica la marca editada en el contexto y la conserva al cambiar de rol', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Configurar marca' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Nombre de empresa' }), { target: { value: 'Colectivo Demo' } })
    fireEvent.change(screen.getByRole('textbox', { name: 'Logo textual' }), { target: { value: 'CD' } })
    fireEvent.click(screen.getByRole('button', { name: 'Gerencia' }))
    expect(screen.getAllByText('Colectivo Demo').length).toBeGreaterThan(1)
    expect(screen.getAllByText('CD').length).toBeGreaterThan(0)
    expect(screen.getByRole('heading', { name: 'Decisiones con contexto' })).toBeVisible()
  })
})
