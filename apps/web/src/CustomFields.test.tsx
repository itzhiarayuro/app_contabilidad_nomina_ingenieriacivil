import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import PayrollWorkspace from './PayrollWorkspace'

describe('Campos personalizables por empresa (customFields)', () => {
  it('permite definir campos en Configuración → Campos y renderizarlos en Personas y tablas', async () => {
    const command = vi.fn(async (name: string) => {
      if (name === 'payrollRead') {
        return {
          people: [
            {
              id: 'p-1',
              entityId: 'p-1',
              label: 'Carlos Ruiz',
              employer: 'Constructora SA',
              project: 'Obra A',
              site: 'Sede 1',
              validFrom: '2026-01-01',
              customFields: { eps: 'Compensar', talla_casco: 'L' },
            },
          ],
          cases: [],
          contracts: [],
          history: [],
          forecast: [],
          templates: [],
          settlements: [],
          anomalies: [],
          documents: [],
          payrollEntries: [],
          employers: [{ id: 'e1', label: 'Constructora SA' }],
          projects: [{ id: 'pr1', label: 'Obra A' }],
          sites: [{ id: 's1', label: 'Sede 1' }],
          customFields: {
            people: [
              { key: 'eps', label: 'EPS', type: 'text', required: true },
              { key: 'talla_casco', label: 'Talla casco', type: 'select', options: ['M', 'L'], required: false },
            ],
            contracts: [],
            sites: [],
            projects: [],
          },
        }
      }
      return { ok: true }
    })

    render(<PayrollWorkspace companyId="acme" role="Gerencia" uid="ger-1" command={command} />)

    fireEvent.click(screen.getByRole('button', { name: 'Personas' }))
    expect(await screen.findByText('Compensar')).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Agregar empleado' }))
    expect(screen.getByRole('textbox', { name: 'EPS' })).toBeRequired()
    fireEvent.change(screen.getByLabelText('Nombre completo'), { target: { value: 'Laura Gómez' } })
    fireEvent.change(screen.getByRole('textbox', { name: 'EPS' }), { target: { value: 'Sanitas' } })
    fireEvent.change(screen.getByRole('combobox', { name: 'Talla casco' }), { target: { value: 'M' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar empleado' }))

    expect(await screen.findByRole('status')).toHaveTextContent(/guardado/i)
    expect(command).toHaveBeenCalledWith(
      'payrollSave',
      expect.objectContaining({
        action: 'person',
        record: expect.objectContaining({
          label: 'Laura Gómez',
          customFields: { eps: 'Sanitas', talla_casco: 'M' },
        }),
      }),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Configuración' }))
    fireEvent.click(screen.getByRole('button', { name: 'Campos' }))
    expect(await screen.findByRole('heading', { name: 'Campos personalizados por entidad' })).toBeVisible()
    fireEvent.change(screen.getByLabelText('Nombre del campo'), { target: { value: 'Grupo sanguíneo' } })
    fireEvent.change(screen.getByLabelText('Clave interna'), { target: { value: 'rh' } })
    fireEvent.click(screen.getByRole('button', { name: 'Agregar campo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar campos personalizados' }))
    expect(command).toHaveBeenCalledWith(
      'customFields',
      expect.objectContaining({
        companyId: 'acme',
        value: expect.objectContaining({
          people: expect.arrayContaining([expect.objectContaining({ key: 'rh', label: 'Grupo sanguíneo' })]),
        }),
      }),
    )
  })
})
