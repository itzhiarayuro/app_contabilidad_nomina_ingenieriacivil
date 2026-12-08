import { useState } from 'react'
import { summarizeExtras } from '../../../shared/payroll.mjs'
import type { HourDay } from './WeeklyHoursTable'
import { cop } from './payrollTypes'

type SummaryView = 'all' | 'summary' | 'payroll'

const duration = (seconds: number | null | undefined, pending = false) => {
  if (pending || seconds === null || seconds === undefined) return 'Pendiente'
  const h = Math.floor(seconds / 3600), m = Math.floor((seconds % 3600) / 60), s = seconds % 60
  return s ? `${h} h ${String(m).padStart(2, '0')} min ${String(s).padStart(2, '0')} s` : `${h} h ${String(m).padStart(2, '0')} min`
}
const dateLabel = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`
const addDays = (date: string, count: number) => new Date(Date.parse(`${date}T12:00:00Z`) + count * 86_400_000).toISOString().slice(0, 10)
const monthLabel = (month: string) => new Intl.DateTimeFormat('es-CO', { month: 'long', year: 'numeric', timeZone: 'America/Bogota' }).format(new Date(`${month}-01T12:00:00-05:00`))
const moneyLabel = (amount: number | null, hasSalary: boolean, pending: boolean) => {
  if (pending) return 'Pendiente'
  if (!hasSalary || amount === null) return 'Pendiente de salario'
  return cop(amount)
}

export default function ExtrasPayrollSummary({ days, valuation, view = 'all' }: { days: HourDay[]; valuation?: { rows?: Record<string, unknown>[]; totalCop?: number | null } | null; view?: SummaryView }) {
  const [groupBy, setGroupBy] = useState<'week' | 'month'>('week')
  if (!days.length) return null
  const summary = summarizeExtras(days, valuation)
  const hasSalary = Boolean(valuation?.rows?.some(r => Number.isFinite(r.hourlyCop)))
  const rows = groupBy === 'week' ? summary.byWeek : summary.byMonth
  const title = groupBy === 'week' ? 'Sumatoria de extras por semana' : 'Sumatoria de extras por mes'
  const labelOf = groupBy === 'week' ? (key: string) => `${dateLabel(key)} al ${dateLabel(addDays(key, 6))}` : monthLabel

  const groupTable = (
    <div className="surface" style={{ marginTop: '16px' }}>
      <div className="panel-heading">
        <h3>{title}</h3>
        <div className="toolbar scenario-switch" role="group" aria-label="Ver sumatoria por">
          <button type="button" aria-pressed={groupBy === 'week'} onClick={() => setGroupBy('week')}>Semana</button>
          <button type="button" aria-pressed={groupBy === 'month'} onClick={() => setGroupBy('month')}>Mes</button>
        </div>
      </div>
      <div className="table-frame">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Período</th>
                <th>Días</th>
                <th>Trabajado</th>
                <th>Extra diurna</th>
                <th>Extra nocturna</th>
                <th>Dom/Fest diurna</th>
                <th>Dom/Fest nocturna</th>
                <th>Extra dom/fest diurna</th>
                <th>Extra dom/fest nocturna</th>
                <th>Noct. ord. (+35%)</th>
                <th>Total extras</th>
                <th>Valor en dinero</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <tr key={row.key}>
                  <td>{labelOf(row.key)}</td>
                  <td>{row.daysCount}</td>
                  <td>{duration(row.workedSeconds, row.pending)}</td>
                  <td>{duration(row.byKey.extraDay.seconds, row.pending)}</td>
                  <td>{duration(row.byKey.extraNight.seconds, row.pending)}</td>
                  <td>{duration(row.byKey.restOrdinaryDay.seconds, row.pending)}</td>
                  <td>{duration(row.byKey.restOrdinaryNight.seconds, row.pending)}</td>
                  <td>{duration(row.byKey.restExtraDay.seconds, row.pending)}</td>
                  <td>{duration(row.byKey.restExtraNight.seconds, row.pending)}</td>
                  <td>{duration(row.byKey.ordinaryNight.seconds, row.pending)}</td>
                  <td><strong>{duration(row.totalExtraSeconds, row.pending)}</strong></td>
                  <td><strong>{moneyLabel(row.totalCop, hasSalary, row.pending)}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )

  const payrollSummary = (
    <div className="surface" style={{ marginTop: '16px' }}>
      <h3>Resumen final por persona para nómina</h3>
      <p className="muted">
        {summary.restOrdinaryMode === 'total'
          ? 'Modalidad sin día base en salario (pago por hora/día): Dom/Fest ordinario usa factor total (1,80 / 1,90 diurno; 2,15 / 2,25 nocturno). Extras dom/fest siempre usan factor total (2,05 / 2,15 y 2,55 / 2,65).'
          : 'Modalidad salario mensual fijo: Dom/Fest ordinario aplica solo recargo adicional (0,80 / 0,90 diurno; 1,15 / 1,25 nocturno) porque el salario ya cubre la base; extras dom/fest siempre usan factor total (2,05 / 2,15 y 2,55 / 2,65).'}
      </p>
      <h4>Extra desglosado</h4>
      <div className="table-frame">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Concepto</th>
                <th>Cantidad</th>
                <th>Valor en dinero</th>
              </tr>
            </thead>
            <tbody>
              {summary.breakdown.map(item => (
                <tr key={item.key}>
                  <td>{item.label}</td>
                  <td>{duration(item.seconds, summary.totals.pending)}</td>
                  <td>{moneyLabel(item.cop, hasSalary, summary.totals.pending)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <h4 style={{ marginTop: '16px' }}>Extra totalizado</h4>
      <div className="stat-grid compact">
        <article>
          <span>Total cantidad de todas las extras</span>
          <strong>{duration(summary.totals.totalExtraSeconds, summary.totals.pending)}</strong>
        </article>
        <article>
          <span>Total dinero de todas las extras</span>
          <strong>{moneyLabel(summary.totals.totalCop, hasSalary, summary.totals.pending)}</strong>
        </article>
      </div>
    </div>
  )

  return (
    <section aria-label="Resumen de extras para nómina">
      {view !== 'payroll' && groupTable}
      {view !== 'summary' && payrollSummary}
    </section>
  )
}
