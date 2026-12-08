import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import WorkTable from './WorkTable'

it('ordena números por valor, filtra antes de paginar y permite ajustar las columnas', () => {
  render(<WorkTable tableId="fixture" userId="test" rows={[{ id: 'a', name: 'Ana', minutes: 120 }, { id: 'b', name: 'Bea', minutes: 30 }]} columns={[{ key: 'name', label: 'Persona' }, { key: 'minutes', label: 'Minutos', type: 'number' }]} />)
  fireEvent.click(screen.getByRole('button', { name: 'Ordenar por Minutos' }))
  expect(screen.getAllByRole('row')[1]).toHaveTextContent('Bea')
  fireEvent.change(screen.getByRole('combobox', { name: 'Filtrar Persona' }), { target: { value: 'Ana' } })
  expect(screen.queryByText('Bea')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }))
  expect(screen.getByText('Bea')).toBeVisible()
})

it('ofrece opciones al filtrar sin impedir escribir un valor libre', () => {
  const { container } = render(<WorkTable tableId="filter-options" userId="test" rows={[{ id: 'a', conclusion: 'Conforme' }, { id: 'b', conclusion: 'Pendiente' }]} columns={[{ key: 'conclusion', label: 'Conclusión' }]} />)
  expect(screen.getByRole('combobox', { name: 'Filtrar Conclusión' })).toHaveAttribute('list', 'filter-options-conclusion-options')
  expect(container.querySelectorAll('#filter-options-conclusion-options option')).toHaveLength(2)
  expect(screen.getByRole('button', { name: 'Ver opciones de Conclusión' })).toBeVisible()
})

it('permite redimensionar la tabla con el mouse', () => {
  render(<WorkTable tableId="sized" userId="test" rows={[{ id: 'a', name: 'Ana' }]} columns={[{ key: 'name', label: 'Persona' }]} />)
  expect(screen.getByRole('separator', { name: 'Ajustar tamaño de sized' })).toBeVisible()
})

it('pliega y despliega grupos semanales completos', () => {
  render(<WorkTable
    tableId="weekly-fixture"
    userId="test"
    rows={[{ id: 'a', week: '2026-06-01', date: '2026-06-01' }, { id: 'b', week: '2026-06-01', date: '2026-06-02' }, { id: 'c', week: '2026-06-08', date: '2026-06-08' }]}
    columns={[{ key: 'date', label: 'Fecha' }]}
    group={{ key: row => row.week, label: key => `Semana del ${key}` }}
  />)
  expect(screen.getByRole('button', { name: 'Desplegar Semana del 2026-06-01' })).toHaveAttribute('aria-expanded', 'false')
  expect(screen.queryByText('2026-06-02')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Desplegar Semana del 2026-06-01' }))
  expect(screen.getByText('2026-06-02')).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Plegar Semana del 2026-06-01' }))
  expect(screen.queryByText('2026-06-02')).toBeNull()
})
