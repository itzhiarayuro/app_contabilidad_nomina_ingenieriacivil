import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import WeeklyHoursTable from './WeeklyHoursTable'

const days = [
  { id: 'mon', date: '2026-06-01', month: '2026-06', week: '2026-06-01', hasPunch: true, sourceId: 'book', sourceRef: 'Junio!A7:I7', arrival: '08:00', lunchOut: '12:00', lunchIn: '13:00', departure: '18:00', markedBlockMinutes: 540, workedMinutes: 540, allowanceMinutes: null, excelExtraMinutes: null, referenceExtraMinutes: null, differenceMinutes: null, flags: [], formulas: {}, extraDayMinutes: 60, extraNightMinutes: 0, proposedExtraMinutes: 60, restMinutes: 0, legal: { weeklyLimitMinutes: 2640, nightFromMinute: 1140, nightToMinute: 360, restSurchargePercent: 80, sunday: false, holiday: false } },
  { id: 'tue', date: '2026-06-02', month: '2026-06', week: '2026-06-01', hasPunch: true, sourceId: 'book', sourceRef: 'Junio!A8:I8', arrival: '08:00', lunchOut: null, lunchIn: null, departure: '17:00', markedBlockMinutes: 540, workedMinutes: null, allowanceMinutes: null, excelExtraMinutes: null, referenceExtraMinutes: null, differenceMinutes: null, flags: ['Revisar almuerzo'], formulas: {}, extraDayMinutes: null, extraNightMinutes: null, proposedExtraMinutes: null, restMinutes: null, legal: { weeklyLimitMinutes: 2640, nightFromMinute: 1140, nightToMinute: 360, restSurchargePercent: 80, sunday: false, holiday: false } },
]

describe('tabla semanal general de horas', () => {
  it('muestra las dos semanas de calendario y deja pendiente toda la semana si un día está pendiente', () => {
    render(<WeeklyHoursTable tableId="hours" userId="u" days={days} />)
    expect(screen.getByRole('button', { name: 'Ordenar por Semana del mes' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Ordenar por Semana del año' })).toBeVisible()
    const group = screen.getByRole('button', { name: /desplegar semana del 01\/06\/2026/i })
    expect(group).toHaveTextContent('Pendiente')
    expect(group).toHaveTextContent('Parcial 9 h 00 min')
    fireEvent.click(group)
    const monday = screen.getByRole('row', { name: /01\/06\/2026 Lun 1 23 Ordinario/i })
    expect(within(monday).getAllByText('1 h 00 min')).toHaveLength(2)
    expect(screen.queryByRole('button', { name: 'Ordenar por Cálculo según Jhonatan' })).toBeNull()
  })

  it('contrasta por fecha lo reportado por Jonathan solo cuando recibe su expediente enlazado', () => {
    render(<WeeklyHoursTable tableId="jonathan" userId="u" days={[days[0]]} comparison={{
      subject: 'Jonathan',
      days: [{ id: 'claim', date: '2026-06-01', excelExtraMinutes: 30, sourceRef: 'Junio!A7:P7', formulas: { P7: 'M7+N7+O7' } }],
      arguments: [{ paragraph: 9, text: 'El corte aplicado produce un subregistro.' }],
    }} />)
    expect(screen.getByRole('button', { name: 'Ordenar por Cálculo según Jhonatan' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Ordenar por Cálculo app' })).toBeVisible()
    expect(screen.getAllByRole('columnheader').at(-1)).toHaveTextContent('Por qué la app tiene razón')
    fireEvent.click(screen.getByRole('button', { name: /desplegar semana del 01\/06\/2026/i }))
    const row = screen.getByRole('row', { name: /01\/06\/2026 Lun 1 23 Ordinario/i })
    expect(within(row).getByText('Incorrecto')).toBeVisible()
    expect(within(row).getByText(/marcaciones 08:00.*18:00.*9 h 00 min.*app 1 h 00 min.*Jhonatan 0 h 30 min.*0 h 30 min/i)).toBeVisible()
    fireEvent.click(within(row).getByText('Ver argumento'))
    expect(within(row).getByText(/Junio!A7:P7/)).toBeVisible()
    expect(within(row).getByText(/subregistro/)).toBeVisible()
  })

  it('muestra las columnas nuevas de la comparación aunque existan preferencias antiguas que las oculten', () => {
    localStorage.setItem('Gh_easy-table:u:recalculated-history', JSON.stringify({ hidden: ['jonathanClaim', 'appCalculation', 'jonathanReason'] }))
    render(<WeeklyHoursTable tableId="recalculated-history" userId="u" days={[days[0]]} comparison={{
      subject: 'Jonathan',
      days: [{ id: 'claim', date: '2026-06-01', excelExtraMinutes: 30, sourceRef: 'Junio!A7:P7' }],
      arguments: [{ paragraph: 9, text: 'Argumento de prueba.' }],
    }} />)
    expect(screen.getByRole('button', { name: 'Ordenar por Cálculo según Jhonatan' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Ordenar por Cálculo app' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Ordenar por Por qué la app tiene razón' })).toBeVisible()
    localStorage.removeItem('Gh_easy-table:u:recalculated-history')
  })

  it('conserva el total de la semana completa cuando la vista mensual muestra solo una parte', () => {
    const april = { ...days[0], id: 'april', date: '2026-04-30', month: '2026-04', week: '2026-04-27', workedMinutes: 480, flags: [], proposedExtraMinutes: 0, extraDayMinutes: 0 }
    const may = { ...days[0], id: 'may', date: '2026-05-01', month: '2026-05', week: '2026-04-27', workedMinutes: 480, flags: [], proposedExtraMinutes: 0, extraDayMinutes: 0 }
    render(<WeeklyHoursTable tableId="month-boundary" userId="u" days={[may]} allDaysForTotals={[april, may]} />)
    const group = screen.getByRole('button', { name: /desplegar semana del 27\/04\/2026/i })
    expect(group).toHaveTextContent('Trabajado 16 h 00 min')
  })

  it('muestra los ocho tipos de hora y recargo con segundos exactos', () => {
    const withSeconds = {
      ...days[0],
      id: 'sec',
      arrival: '07:02:37',
      workedMinutes: 364,
      workedSeconds: 21857,
      ordinaryDaySeconds: 21857,
      ordinaryNightSeconds: 0,
      extraDaySeconds: 0,
      extraNightSeconds: 0,
      restOrdinaryDaySeconds: 0,
      restOrdinaryNightSeconds: 0,
      restExtraDaySeconds: 0,
      restExtraNightSeconds: 0,
    }
    render(<WeeklyHoursTable tableId="eight-types" userId="u" days={[withSeconds]} />)
    for (const label of ['Ordinarias diurnas', 'Nocturnas ordinarias (+35%)', 'Extra diurnas', 'Extra nocturnas', 'Dom/Fest diurnas', 'Dom/Fest nocturnas', 'Extra dom/fest diurnas', 'Extra dom/fest nocturnas']) {
      expect(screen.getByRole('button', { name: `Ordenar por ${label}` })).toBeVisible()
    }
    const summaryGroup = screen.getByRole('button', { name: /desplegar semana/i })
    expect(summaryGroup).toHaveTextContent('Dom/Fest diurnas')
    expect(summaryGroup).toHaveTextContent('Dom/Fest nocturnas')
    expect(summaryGroup).toHaveTextContent('Ext. dom/fest diurnas')
    expect(summaryGroup).toHaveTextContent('Ext. dom/fest nocturnas')
    fireEvent.click(summaryGroup)
    expect(screen.getByText('07:02:37')).toBeVisible()
    expect(screen.getAllByText('6 h 04 min 17 s').length).toBeGreaterThanOrEqual(1)
  })
})
