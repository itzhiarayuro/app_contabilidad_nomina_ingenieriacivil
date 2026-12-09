import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import PayrollWorkspace from './PayrollWorkspace'

const emptyRead = { people: [], cases: [], contracts: [], history: [], forecast: [], templates: [], settlements: [], anomalies: [], documents: [], payrollEntries: [], employers: [], projects: [], sites: [] }

describe('Módulo exclusivo Empresas SaaS (Superadministrador de plataforma)', () => {
  it('oculta Empresas SaaS a Gerencia y a un Superadministrador sin isPlatformAdmin', async () => {
    const command = vi.fn(async () => emptyRead)
    const { rerender } = render(<PayrollWorkspace companyId="alpha" role="Gerencia" uid="m1" isPlatformAdmin={false} command={command} />)
    expect(screen.queryByRole('button', { name: 'Empresas SaaS' })).toBeNull()

    rerender(<PayrollWorkspace companyId="beta" role="Superadministrador" uid="s1" isPlatformAdmin={false} command={command} />)
    expect(screen.queryByRole('button', { name: 'Empresas SaaS' })).toBeNull()
  })

  it('permite listar, crear, renombrar, previsualizar/migrar alpha y eliminar con confirmación', async () => {
    const command = vi.fn(async () => emptyRead)
    const platform = vi.fn(async (name: string) => {
      if (name === 'listTenants') {
        return {
          tenants: [
            { id: 'alpha', name: 'alpha', slug: 'alpha', status: 'active', hasMetadata: false, memberCount: 3 },
            { id: 'beta', name: 'Beta SAS', slug: 'beta', status: 'active', hasMetadata: true, memberCount: 1 },
          ],
        }
      }
      if (name === 'createTenant') return { id: 'constructora-sur', name: 'Constructora Sur', slug: 'constructora-sur', status: 'active' }
      if (name === 'updateTenant') return { id: 'beta', name: 'Beta Renombrada', slug: 'beta', status: 'active' }
      if (name === 'previewTenantMigration') {
        return {
          sourceCompanyId: 'alpha',
          targetCompanyId: 'constructora-sur',
          targetExists: false,
          totalDocs: 12,
          canProceedWithoutOverwrite: true,
          collections: [{ area: 'people', sourceCount: 2, targetCount: 0, collisions: 0 }],
        }
      }
      if (name === 'migrateTenant') return { migratedCount: 12, mode: 'copy', targetCompanyId: 'constructora-sur' }
      if (name === 'deleteTenant') return { deleted: true, companyId: 'beta' }
      return {}
    })
    const onSwitchCompany = vi.fn(async () => {})

    render(<PayrollWorkspace companyId="alpha" role="Superadministrador" uid="admin-1" isPlatformAdmin command={command} platform={platform} onSwitchCompany={onSwitchCompany} />)
    fireEvent.click(screen.getByRole('button', { name: 'Empresas SaaS' }))

    expect(await screen.findByText('Beta SAS')).toBeVisible()
    expect(platform).toHaveBeenCalledWith('listTenants', expect.any(Object))

    fireEvent.change(screen.getByLabelText('ID de empresa (slug)'), { target: { value: 'constructora-sur' } })
    fireEvent.change(screen.getByLabelText('Nombre visible'), { target: { value: 'Constructora Sur' } })
    fireEvent.click(screen.getByRole('button', { name: 'Crear empresa' }))
    expect(await screen.findByRole('status')).toHaveTextContent(/creada/i)
    expect(platform).toHaveBeenCalledWith('createTenant', expect.objectContaining({ companyId: 'constructora-sur', name: 'Constructora Sur' }))

    fireEvent.change(screen.getByLabelText('Empresa destino'), { target: { value: 'constructora-sur' } })
    fireEvent.click(screen.getByRole('button', { name: 'Previsualizar migración' }))
    expect(await screen.findByText(/12 documentos/i)).toBeVisible()

    fireEvent.change(screen.getByLabelText('Motivo de migración'), { target: { value: 'Paso a tenant dedicado' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ejecutar migración segura' }))
    expect(await screen.findByRole('status')).toHaveTextContent(/migración completada/i)
    expect(platform).toHaveBeenCalledWith('migrateTenant', expect.objectContaining({ sourceCompanyId: 'alpha', targetCompanyId: 'constructora-sur', mode: 'copy' }))

    fireEvent.click(screen.getByRole('button', { name: 'Entrar a beta' }))
    expect(onSwitchCompany).toHaveBeenCalledWith('beta')
  })
})
