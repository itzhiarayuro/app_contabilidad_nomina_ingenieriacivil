import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import PayrollReports from './PayrollReports'

it('marca como parciales los totales de categorías con filas sin cálculo', () => {
  render(<PayrollReports uid="staff" rows={[
    { id: 'a', companyId: 'alpha', employer: 'Empresa A', personId: 'a', person: 'Persona A', project: 'Obra', month: '2026-04', grossCop: 1000000, contributionsCop: 100000, provisionCop: 100000, costCop: 1200000, budgetCop: 1500000, paidCop: 500000 },
    { id: 'b', companyId: 'alpha', employer: 'Empresa A', personId: 'b', person: 'Persona B', project: 'Obra', month: '2026-04', grossCop: 1000000, contributionsCop: null, provisionCop: null, costCop: null, budgetCop: null, paidCop: null },
  ]} />)
  expect(screen.getByRole('button', { name: /Provisiones.*parcial/i })).toBeVisible()
  expect(screen.getByRole('button', { name: /Presupuesto.*parcial/i })).toBeVisible()
})
