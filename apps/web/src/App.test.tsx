import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from './App'

describe('acceso a la aplicación operativa', () => {
  it('abre un formulario claro y no ofrece perfiles simulados ni recorridos obligatorios', () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Tu operación, en un solo lugar' })).toBeVisible()
    expect(screen.getByRole('textbox', { name: 'Correo' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Ingresar' })).toBeVisible()
    expect(screen.queryByRole('button', { name: /supervisor|recorrido|identidad demo/i })).toBeNull()
  })
  it('el acceso autenticado presenta los módulos del perfil y retira el formulario', async () => {
    render(<App gateway={{ login: async () => ({ uid: 'gh-worker', role: 'GH', companyId: 'alpha' }), logout: async () => {}, read: async () => [], command: async () => ({}) }} />)
    fireEvent.change(screen.getByRole('textbox', { name: 'Correo' }), { target: { value: 'fixture@example.invalid' } })
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'fake-test-only' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }))
    expect(await screen.findByRole('button', { name: 'Personas' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Ingresar' })).toBeNull()
    expect(screen.queryByText(/próximamente|vista demo/i)).toBeNull()
    expect(screen.getAllByText('Gestión Humana').length).toBeGreaterThan(0)
  })
  it('explica un fallo de acceso y permite reintentar sin perder el correo', async () => {
    render(<App gateway={{ login: async () => { throw new Error('Contraseña no válida') }, logout: async () => {}, read: async () => [], command: async () => ({}) }} />)
    fireEvent.change(screen.getByRole('textbox', { name: 'Correo' }), { target: { value: 'fixture@example.invalid' } })
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'invalid' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Contraseña no válida')
    expect(screen.getByRole('textbox', { name: 'Correo' })).toHaveValue('fixture@example.invalid')
  })
})
