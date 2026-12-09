import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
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

  it('permite al Superadministrador de plataforma cambiar de empresa activa sin reingresar clave', async () => {
    const switchCompany = vi.fn(async (session, targetCompanyId: string) => ({ ...session, companyId: targetCompanyId, brand: { name: 'Empresa Destino' } }))
    render(<App gateway={{
      login: async () => ({ uid: 'admin-1', role: 'Superadministrador', companyId: 'alpha', isPlatformAdmin: true }),
      logout: async () => {},
      read: async () => [],
      command: async () => ({ people: [], cases: [], contracts: [], history: [], forecast: [], templates: [], settlements: [], anomalies: [], documents: [], payrollEntries: [], employers: [], projects: [], sites: [] }),
      platform: async () => ({ tenants: [{ id: 'alpha', name: 'Alpha', slug: 'alpha', status: 'active', hasMetadata: true }, { id: 'destino', name: 'Destino', slug: 'destino', status: 'active', hasMetadata: true }] }),
      switchCompany,
    }} />)
    fireEvent.change(screen.getByRole('textbox', { name: 'Correo' }), { target: { value: 'admin@example.invalid' } })
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'secret' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Empresas SaaS' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Entrar a destino' }))
    expect(switchCompany).toHaveBeenCalledWith(expect.objectContaining({ companyId: 'alpha', uid: 'admin-1' }), 'destino')
    expect(await screen.findByText(/Local · destino/i)).toBeVisible()
  })

  it('permite registrar una empresa nueva en autoservicio y entrar como Gerencia con enlace compartible', async () => {
    const registerCompany = vi.fn(async ({ companyId, companyName }: { companyId: string; companyName: string }) => ({
      session: { uid: 'new-owner', role: 'Gerencia', companyId, brand: { name: companyName } },
      shareParam: `?empresa=${companyId}`,
    }))
    render(<App gateway={{
      login: async () => ({ uid: 'x', role: 'Gerencia', companyId: 'alpha' }),
      logout: async () => {},
      read: async () => [],
      command: async () => ({ people: [], cases: [], contracts: [], history: [], forecast: [], templates: [], settlements: [], anomalies: [], documents: [], payrollEntries: [], employers: [], projects: [], sites: [] }),
      registerCompany,
    }} />)

    fireEvent.click(screen.getByRole('button', { name: 'Crear espacio para mi empresa' }))
    fireEvent.change(screen.getByLabelText('Nombre de tu empresa'), { target: { value: 'Obras del Sur SAS' } })
    fireEvent.change(screen.getByLabelText('Código único (slug)'), { target: { value: 'obras-sur' } })
    fireEvent.change(screen.getByLabelText('Correo del administrador'), { target: { value: 'admin@obrassur.com' } })
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'clave-segura-123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Crear mi empresa' }))

    expect(await screen.findByText(/\?empresa=obras-sur/)).toBeVisible()
    expect(registerCompany).toHaveBeenCalledWith(expect.objectContaining({ companyId: 'obras-sur', companyName: 'Obras del Sur SAS', email: 'admin@obrassur.com' }))
    fireEvent.click(screen.getByRole('button', { name: 'Entrar a mi espacio' }))
    expect(await screen.findByText(/Local · obras-sur/i)).toBeVisible()
  })

  it('carga marca blanca antes del login desde ?empresa= y aplica colores, logo y textos de bienvenida', async () => {
    window.history.replaceState({}, '', '?empresa=horizonte')
    const resolveBrand = vi.fn(async (empresa = '') => ({
      companyId: empresa,
      brand: {
        name: 'Constructora Horizonte',
        mark: 'CH',
        primary: '#112233',
        accent: '#dd8822',
        logoUrl: 'https://cdn.example.com/horizonte.png',
        tagline: 'Ingeniería en campo',
        welcomeTitle: 'Portal Horizonte',
        welcomeSubtitle: 'Control de asistencia y costos en obra',
      },
    }))
    render(<App gateway={{
      login: async () => ({ uid: 'x', role: 'Gerencia', companyId: 'horizonte' }),
      logout: async () => {},
      read: async () => [],
      command: async () => ({}),
      resolveBrand,
    }} />)

    expect(await screen.findByRole('heading', { name: 'Portal Horizonte' })).toBeVisible()
    expect(screen.getByText('Control de asistencia y costos en obra')).toBeVisible()
    expect(screen.getByRole('textbox', { name: 'Empresa' })).toHaveValue('horizonte')
    expect(screen.getByAltText('Logo Constructora Horizonte')).toHaveAttribute('src', 'https://cdn.example.com/horizonte.png')
    window.history.replaceState({}, '', '/')
  })
})
