import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import PayrollWorkspace from './PayrollWorkspace'

it('Gerencia abre Personas, agrega empleado sin cuenta y abre importación', async () => {
  const command = vi.fn(async (name: string) => name === 'payrollRead' ? { people: [], cases: [], contracts: [], history: [], forecast: [], templates: [], settlements: [], anomalies: [], documents: [], payrollEntries: [], employers: [{ id: 'emp-1', label: 'Ingeniería Civil y Ambiental' }], projects: [{ id: 'proj-1', label: 'Obra Puente Norte' }], sites: [{ id: 'site-1', label: 'Oficina' }] } : { id: 'created' })
  render(<PayrollWorkspace companyId="alpha" role="Gerencia" uid="manager" command={command} />)
  fireEvent.click(screen.getByRole('button', { name: 'Personas' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Agregar empleado' }))
  expect(screen.queryByLabelText('Provisiones documentadas %')).toBeNull()
  expect(screen.queryByLabelText('Presupuesto mensual de nómina COP')).toBeNull()
  const employerSelect = screen.getByRole('combobox', { name: 'Empresa contratante' })
  expect(employerSelect).toHaveTextContent('Ingeniería Civil y Ambiental')
  const projectSelect = screen.getByRole('combobox', { name: 'Proyecto' })
  expect(projectSelect).toHaveTextContent('Obra Puente Norte')
  fireEvent.change(projectSelect, { target: { value: 'Obra Puente Norte' } })
  const siteSelect = screen.getByRole('combobox', { name: 'Sede' })
  expect(siteSelect).toHaveTextContent('Oficina')
  fireEvent.change(screen.getByLabelText('Nombre completo'), { target: { value: 'Persona nueva' } })
  fireEvent.click(screen.getByRole('button', { name: 'Cargar valores legales SMMLV 2026' }))
  expect(screen.getByLabelText('Salario mensual COP')).toHaveValue(1750905)
  expect(screen.getByLabelText('Auxilio mensual COP')).toHaveValue(249095)
  fireEvent.click(screen.getByRole('button', { name: 'Guardar empleado' }))
  expect(await screen.findByRole('status')).toHaveTextContent('guardado')
  expect(command).toHaveBeenCalledWith('payrollSave', expect.objectContaining({ action: 'person', record: expect.objectContaining({ label: 'Persona nueva', employer: 'Ingeniería Civil y Ambiental', project: 'Obra Puente Norte', site: 'Oficina' }) }))
  fireEvent.click(screen.getByRole('button', { name: 'Importar' }))
  expect(screen.getByRole('heading', { name: 'Importar información' })).toBeVisible()
})

it('la vista general muestra comprobantes nuevos y el saldo de su liquidación', async () => {
  const command = vi.fn(async (name: string) => name === 'payrollRead' ? {
    people: [{ id: 'p', label: 'Persona prueba' }], cases: [], forecast: [],
    payrollEntries: [{ id: 'e', personId: 'p', kind: 'settlementPayment', date: '2026-12-04', amountCop: 100000, reference: 'BANCO-001', reason: 'Transferencia comprobada', settlementId: 's' }],
    settlements: [{ id: 's', personId: 'p', date: '2026-12-04', concepts: [], reconciliation: { calculatedCop: 460166, paidCop: 100000, balanceCop: 360166, status: 'Comparación con pagos documentados' } }],
  } : {})
  render(<PayrollWorkspace companyId="alpha" role="Gerencia" uid="manager" command={command} />)
  fireEvent.click(screen.getByRole('button', { name: 'Pagos y liquidaciones' }))
  expect(await screen.findByText('BANCO-001')).toBeVisible()
  expect(screen.getByRole('heading', { name: 'Saldos comparados' })).toBeVisible()
  expect(screen.getByText(/360.166/)).toBeVisible()
})

it('contrae el menú lateral y conserva la navegación accesible', async () => {
  window.localStorage.removeItem('gh-easy-nav-collapsed')
  const command = vi.fn(async (name: string) => name === 'payrollRead' ? { people: [], cases: [], contracts: [], history: [], forecast: [], templates: [], settlements: [], anomalies: [], documents: [], payrollEntries: [] } : {})
  render(<PayrollWorkspace companyId="alpha" role="Gerencia" uid="manager" command={command} />)
  fireEvent.click(screen.getByRole('button', { name: 'Plegar barra lateral' }))
  expect(screen.getByRole('button', { name: 'Desplegar barra lateral' })).toHaveAttribute('aria-expanded', 'false')
  fireEvent.click(screen.getByRole('button', { name: 'Pendientes' }))
  expect(screen.getByRole('heading', { name: 'Pendientes' })).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Desplegar barra lateral' }))
  expect(screen.getByRole('button', { name: 'Plegar barra lateral' })).toHaveAttribute('aria-expanded', 'true')
})

it('GH calcula desde el expediente y confirma la cobertura revisada', async () => {
  const command = vi.fn(async (name: string) => name === 'payrollRead' ? { people: [{ id: 'p', label: 'Persona prueba' }], cases: [], contracts: [], settlements: [], forecast: [], payrollEntries: [] } : { id: 's' })
  render(<PayrollWorkspace companyId="alpha" role="GH" uid="staff" command={command} />)
  fireEvent.click(screen.getByRole('button', { name: 'Personas' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Abrir ficha' }))
  fireEvent.click(screen.getByRole('tab', { name: 'Pagos y liquidaciones' }))
  fireEvent.click(screen.getByRole('button', { name: 'Calcular desde expediente' }))
  fireEvent.click(screen.getByLabelText('Devengos variables del período'))
  fireEvent.click(screen.getByRole('button', { name: 'Calcular para revisión' }))
  expect(command).toHaveBeenCalledWith('payrollSave', expect.objectContaining({ action: 'settlement', record: expect.objectContaining({ deriveFromLedger: true, coverage: expect.objectContaining({ variable: true }) }) }))
})

it('la revisión manual exige decidir el auxilio antes de calcular', async () => {
  const command = vi.fn(async (name: string) => name === 'payrollRead' ? { people: [{ id: 'p', label: 'Persona prueba', salaryCop: 1200000 }], cases: [], contracts: [], settlements: [], forecast: [], payrollEntries: [] } : { id: 's' })
  render(<PayrollWorkspace companyId="alpha" role="GH" uid="staff" command={command} />)
  fireEvent.click(screen.getByRole('button', { name: 'Personas' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Abrir ficha' }))
  fireEvent.click(screen.getByRole('tab', { name: 'Pagos y liquidaciones' }))
  fireEvent.click(screen.getByRole('button', { name: 'Revisar liquidación' }))
  expect(screen.getByLabelText('Auxilio')).toBeRequired()
  fireEvent.change(screen.getByLabelText('Días del período'), { target: { value: '30' } })
  fireEvent.change(screen.getByLabelText('Auxilio'), { target: { value: '' } })
  fireEvent.click(screen.getByRole('button', { name: 'Calcular y comparar' }))
  expect(command).not.toHaveBeenCalledWith('payrollSave', expect.anything())
})

it('Personas → Horas muestra el contraste de Jonathan al elegir su recálculo enlazado', async () => {
  const command = vi.fn(async (name: string) => name === 'payrollRead' ? {
    people: [{ id: 'person-j', label: 'Jonathan David Armero Ruiz', sourceCaseId: 'source-j' }],
    cases: [
      { id: 'source-j', name: 'Jonathan David Armero Ruiz · fuente', method: 'daily-source-v1', sources: [], payroll: { salaryCop: null, paidCop: null }, argumentsFromSource: [{ sourceId: 'doc', paragraph: 2, text: 'Reclama una hora adicional.' }], days: [{ id: 'claim', date: '2026-06-01', excelExtraMinutes: 30, sourceRef: 'Junio!A7:P7', formulas: {} }] },
      { id: 'recalculated-j', name: 'Jonathan David Armero Ruiz · recálculo de marcaciones', method: 'punch-recalculation-v2', sourceCaseId: 'source-j', sources: [], payroll: { salaryCop: null, paidCop: null }, days: [{ id: 'day-j', date: '2026-06-01', week: '2026-06-01', arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '18:00', workedMinutes: 540, extraDayMinutes: 60, extraNightMinutes: 0, proposedExtraMinutes: 60, restMinutes: 0, flags: [], sourceRef: 'Junio!A7:I7', legal: { weeklyLimitMinutes: 2640, sunday: false, holiday: false } }] },
    ],
  } : {})
  render(<PayrollWorkspace companyId="alpha" role="GH" uid="staff" command={command} />)
  fireEvent.click(screen.getByRole('button', { name: 'Personas' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Abrir ficha' }))
  fireEvent.click(screen.getByRole('tab', { name: 'Horas' }))
  expect(screen.getByRole('combobox', { name: 'Registro' })).toHaveValue('recalculated-j')
  expect(screen.getByRole('button', { name: 'Ordenar por Cálculo según Jhonatan' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'Ordenar por Cálculo app' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'Ordenar por Por qué la app tiene razón' })).toBeVisible()
})

it('Pagos y liquidaciones de la persona muestra pre-cálculo automático de cuánto es la liquidación y qué debe pagar', async () => {
  const command = vi.fn(async (name: string) => name === 'payrollRead' ? {
    people: [{ id: 'p', label: 'Persona prueba', salaryCop: 1750905, transportCop: 249095, validFrom: '2026-01-01', validTo: '2026-01-30' }],
    cases: [], contracts: [], settlements: [], forecast: [],
    payrollEntries: [{ id: 'pay-1', personId: 'p', kind: 'settlementPayment', date: '2026-01-30', amountCop: 50000, reason: 'Abono' }],
  } : {})
  render(<PayrollWorkspace companyId="alpha" role="GH" uid="staff" command={command} />)
  fireEvent.click(screen.getByRole('button', { name: 'Personas' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Abrir ficha' }))
  fireEvent.click(screen.getByRole('tab', { name: 'Pagos y liquidaciones' }))
  expect(screen.getByRole('heading', { name: '¿Cuánto es la liquidación y qué debo pagar?' })).toBeVisible()
  expect(screen.getByText('Total liquidación estimada')).toBeVisible()
  expect(screen.getByText('Pagos / abonos registrados')).toBeVisible()
  expect(screen.getByText('Neto estimado por pagar')).toBeVisible()
})
