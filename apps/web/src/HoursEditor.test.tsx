import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import HoursEditor from './HoursEditor'
import type { Pilot } from './PilotCase'

it('usa la vista semanal y las columnas generales para cualquier persona', () => {
  const data = { id: 'case', name: 'Persona general', sources: [], payroll: { salaryCop: null, paidCop: null }, days: [{ id: 'day', date: '2026-06-01', month: '2026-06', week: '2026-06-01', hasPunch: true, sourceId: 'source', sourceRef: 'Hoja!A1:I1', arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '17:00', workedMinutes: 480, allowanceMinutes: null, excelExtraMinutes: null, referenceExtraMinutes: null, differenceMinutes: null, flags: [], formulas: {}, markedBlockMinutes: 480, extraDayMinutes: 0, extraNightMinutes: 0, proposedExtraMinutes: 0, restMinutes: 0, legal: { weeklyLimitMinutes: 2640, nightFromMinute: 1140, nightToMinute: 360, restSurchargePercent: 80, sunday: false, holiday: false } }] } as Pilot
  render(<HoursEditor data={data} uid="u" personId="p" save={async () => true} onImport={() => undefined} />)
  expect(screen.getByRole('button', { name: 'Ordenar por Semana del año' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'Ordenar por Extra diurnas' })).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Campo' }))
  expect(screen.getByRole('button', { name: 'Ordenar por Exceso semanal bruto' })).toBeVisible()
  expect(screen.queryByText('08:00')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /desplegar semana del 01\/06\/2026/i }))
  expect(screen.getByText('08:00')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Ordenar por Reportado por Jonathan' })).toBeNull()
})

it('permite elegir, ocultar y mostrar las tablas de horas, extras, sumatorias y resumen de nómina', () => {
  window.localStorage.removeItem('Gh_easy-hours-view:view-user')
  const data = { id: 'case', name: 'Persona general', sources: [], payroll: { salaryCop: null, paidCop: null }, days: [{ id: 'day', date: '2026-06-01', month: '2026-06', week: '2026-06-01', hasPunch: true, sourceId: 'source', sourceRef: 'Hoja!A1:I1', arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '17:00', workedMinutes: 480, allowanceMinutes: null, excelExtraMinutes: null, referenceExtraMinutes: null, differenceMinutes: null, flags: [], formulas: {}, markedBlockMinutes: 480, extraDayMinutes: 0, extraNightMinutes: 0, proposedExtraMinutes: 0, restMinutes: 0, legal: { weeklyLimitMinutes: 2640, nightFromMinute: 1140, nightToMinute: 360, restSurchargePercent: 80, sunday: false, holiday: false } }] } as Pilot
  render(<HoursEditor data={data} uid="view-user" personId="p" save={async () => true} onImport={() => undefined} />)
  expect(screen.getByRole('tab', { name: 'Horas por día' })).toHaveAttribute('aria-selected', 'true')
  expect(screen.getByRole('button', { name: 'Ordenar por Semana del año' })).toBeVisible()
  const group = screen.getByRole('group', { name: 'Agrupar detalle por' })
  expect(within(group).getByRole('button', { name: 'Semana' })).toHaveAttribute('aria-pressed', 'true')
  fireEvent.click(within(group).getByRole('button', { name: 'Mes' }))
  expect(within(group).getByRole('button', { name: 'Mes' })).toHaveAttribute('aria-pressed', 'true')
  fireEvent.click(screen.getByRole('tab', { name: 'Extras y recargos' }))
  expect(screen.getByText(/Extras y recargos propuestos/)).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Ordenar por Semana del año' })).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: 'Sumatoria semanal / mensual' }))
  expect(screen.getByText('Sumatoria de extras por semana')).toBeVisible()
  expect(screen.queryByText(/Extras y recargos propuestos/)).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: 'Resumen para nómina' }))
  expect(screen.getByText('Resumen final por persona para nómina')).toBeVisible()
  expect(screen.queryByText('Sumatoria de extras por semana')).toBeNull()
})

it('Jonathan puede cerrar un almuerzo pendiente desde la fila con motivo y cuatro horas revisadas', async () => {
  const save = vi.fn(async () => true)
  const data = { id: 'recalculated-j', name: 'Jonathan David Armero Ruiz · recálculo', method: 'punch-recalculation-v2', revision: 3, jonathanComparison: { subject: 'Jonathan', days: [], arguments: [] }, sources: [], payroll: { salaryCop: null, paidCop: null }, days: [{ id: 'pending-day', date: '2026-05-08', month: '2026-05', week: '2026-05-04', hasPunch: true, sourceId: 'excel', sourceRef: 'Mayo!A14:I14', arrival: '00:00', lunchOut: '00:00', lunchIn: '06:00', departure: '14:30', workedMinutes: null, allowanceMinutes: null, excelExtraMinutes: null, referenceExtraMinutes: null, differenceMinutes: null, formulas: {}, markedBlockMinutes: 510, flags: ['Revisar almuerzo'], legal: { weeklyLimitMinutes: 2640, nightFromMinute: 1140, nightToMinute: 360, restSurchargePercent: 80, sunday: false, holiday: false } }] } as Pilot
  render(<HoursEditor data={data} uid="u" personId="person-j" save={save} onImport={() => undefined} />)
  fireEvent.click(screen.getByRole('button', { name: /desplegar semana del 04\/05\/2026/i }))
  fireEvent.click(screen.getByRole('button', { name: 'Resolver almuerzo del 08/05/2026' }))
  expect(screen.getByRole('form', { name: 'Resolver almuerzo del 08/05/2026' })).toBeVisible()
  expect(screen.getByLabelText('Entrada revisada')).toHaveValue('06:00')
  expect(screen.getByLabelText('Salida a almuerzo revisada')).toHaveValue('')
  fireEvent.change(screen.getByLabelText('Salida a almuerzo revisada'), { target: { value: '13:00' } })
  fireEvent.change(screen.getByLabelText('Regreso de almuerzo revisado'), { target: { value: '12:00' } })
  fireEvent.change(screen.getByLabelText('Motivo de la revisión del almuerzo'), { target: { value: 'Soporte de jornada revisado' } })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar y recalcular semana' }))
  expect(screen.getByRole('alert')).toHaveTextContent('cuatro horas en orden')
  expect(save).not.toHaveBeenCalled()
  fireEvent.change(screen.getByLabelText('Salida a almuerzo revisada'), { target: { value: '12:00' } })
  fireEvent.change(screen.getByLabelText('Regreso de almuerzo revisado'), { target: { value: '13:00' } })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar y recalcular semana' }))
  expect(save).toHaveBeenCalledWith('correctHours', { personId: 'person-j', caseId: 'recalculated-j', expectedRevision: 3, reason: 'Soporte de jornada revisado', changes: [{ id: 'pending-day', arrival: '06:00', lunchOut: '12:00', lunchIn: '13:00', departure: '14:30' }] })
})

it('permite registrar un permiso remunerado o no remunerado en la semana', () => {
  const save = vi.fn(async () => true)
  const data = { id: 'case-leave', name: 'Persona', method: 'punch-recalculation-v2', revision: 1, sources: [], payroll: { salaryCop: null, paidCop: null }, days: [{ id: 'tue', date: '2026-02-24', month: '2026-02', week: '2026-02-23', hasPunch: true, sourceId: 's', sourceRef: 'Hoja!A1:I1', arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '18:00', workedMinutes: 540, allowanceMinutes: null, excelExtraMinutes: null, referenceExtraMinutes: null, differenceMinutes: null, flags: [], formulas: {}, legal: { weeklyLimitMinutes: 2640, nightFromMinute: 1140, nightToMinute: 360, restSurchargePercent: 80, sunday: false, holiday: false } }] } as Pilot
  render(<HoursEditor data={data} uid="u" personId="p" save={save} onImport={() => undefined} />)
  fireEvent.click(screen.getByRole('button', { name: 'Registrar permiso' }))
  fireEvent.change(screen.getByLabelText('Fecha del permiso'), { target: { value: '2026-02-23' } })
  fireEvent.change(screen.getByLabelText('Tipo de permiso'), { target: { value: 'paid' } })
  fireEvent.change(screen.getByLabelText('Motivo del permiso'), { target: { value: 'Permiso remunerado 8h aprobado' } })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar permiso' }))
  expect(save).toHaveBeenCalledWith('correctHours', {
    personId: 'p',
    caseId: 'case-leave',
    expectedRevision: 1,
    reason: 'Permiso remunerado 8h aprobado',
    changes: [{ id: 'leave-2026-02-23', date: '2026-02-23', leaveType: 'paid', leaveMinutes: 480 }],
  })
})
