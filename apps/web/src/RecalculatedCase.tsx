import { useState } from 'react'
import type { Pilot } from './PilotCase'
import WeeklyHoursTable from './WeeklyHoursTable'
import { priceWorkDays, recalculateDays } from '../../../shared/payroll.mjs'
import ExtrasPayrollSummary from './ExtrasPayrollSummary'

type Day = Pilot['days'][number] & {
  week: string
  markedBlockMinutes: number
  markedBlockSeconds?: number
  pauseMinutes: number | null
  pauseSeconds?: number | null
  officeOutsideMinutes: number | null
  officeOutsideSeconds?: number | null
  nightMinutes: number | null
  nightSeconds?: number | null
  restMinutes: number | null
  restSeconds?: number | null
  dailyAboveEightMinutes: number | null
  weeklyExcessMinutes: number | null
  weeklyExcessSeconds?: number | null
  blocks: { from: string; to: string; minutes: number; seconds?: number }[]
  legal: { weeklyLimitMinutes: number; nightFromMinute: number; nightToMinute: number; restSurchargePercent: number; sunday: boolean; holiday: boolean }
}
const hours = (minutes: number | null, seconds?: number | null) => {
  if (seconds !== null && seconds !== undefined) {
    const h = Math.floor(seconds / 3600), m = Math.floor((seconds % 3600) / 60), s = seconds % 60
    return s ? `${h} h ${String(m).padStart(2, '0')} min ${String(s).padStart(2, '0')} s` : `${h} h ${String(m).padStart(2, '0')} min`
  }
  return minutes === null ? 'Pendiente' : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`
}
const dateLabel = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`
const monthLabel = (month: string) => new Intl.DateTimeFormat('es-CO', { month: 'long', year: 'numeric', timeZone: 'America/Bogota' }).format(new Date(`${month}-01T12:00:00-05:00`))
const totalSec = (days: Day[], secKey: 'workedSeconds' | 'markedBlockSeconds' | 'weeklyExcessSeconds', minKey: 'workedMinutes' | 'markedBlockMinutes' | 'weeklyExcessMinutes') => days.reduce((sum, day) => sum + (day[secKey] ?? (day[minKey] ?? 0) * 60), 0)

export default function RecalculatedCase({ data, role, save, userId = role }: { userId?: string; data: Pilot; role: string; save: (command: string, payload: Record<string, unknown>) => Promise<boolean> }) {
  const [leaveSimDate, setLeaveSimDate] = useState('2026-02-23')
  const [leaveSimMode, setLeaveSimMode] = useState<'none' | 'paid' | 'unpaid'>('none')
  const storedDays = data.days as Day[]
  const weeklyOnly = Boolean(data.jonathanComparison) || /\b(?:jonathan|jhonatan)\b/i.test(data.name)
  const needsClientRecalc = storedDays.some(day => day.calculationVersion !== 'work-seconds-schedule-rest-total-2026-12-07')
  const simInput = leaveSimMode === 'none' || !leaveSimDate
    ? storedDays
    : storedDays.some(d => d.date === leaveSimDate)
      ? storedDays.map(d => d.date === leaveSimDate ? { ...d, leaveType: leaveSimMode, leaveMinutes: 480 } : d)
      : [...storedDays, { id: `leave-${leaveSimDate}`, date: leaveSimDate, month: leaveSimDate.slice(0, 7), week: leaveSimDate, hasPunch: false, sourceId: 'sim', sourceRef: 'Simulación de permiso', arrival: null, lunchOut: null, lunchIn: null, departure: null, workedMinutes: 0, allowanceMinutes: null, excelExtraMinutes: null, referenceExtraMinutes: null, differenceMinutes: null, flags: [], formulas: {}, leaveType: leaveSimMode, leaveMinutes: 480 }]
  const allDays = (needsClientRecalc || leaveSimMode !== 'none' ? recalculateDays(simInput, { weeklyOnly }) : storedDays) as Day[]
  const valuation = Number.isFinite(data.payroll?.salaryCop) ? priceWorkDays(allDays, [{ id: 'pilot-salary', salaryCop: data.payroll.salaryCop, salaryCoversRestOrdinary: data.payroll.salaryCoversRestOrdinary ?? true, validFrom: data.payroll.validFrom ?? '2026-01-01' }]) : null
  const [month, setMonth] = useState('all')
  const [pendingOnly, setPendingOnly] = useState(false)
  const [scenario, setScenario] = useState<'office' | 'field'>('office')
  const [selected, setSelected] = useState<string | null>(null)
  const [salary, setSalary] = useState('')
  const [source, setSource] = useState('')
  const [validFrom, setValidFrom] = useState('')
  const [coversRestOrdinary, setCoversRestOrdinary] = useState(data.payroll?.salaryCoversRestOrdinary ?? true)
  const periodDays = allDays.filter(day => month === 'all' || day.month === month)
  const displayed = periodDays.filter(day => !pendingOnly || day.flags.length > 0)
  const detail = allDays.find(day => day.id === selected)
  const onlySecondBlock = Boolean(detail && detail.blocks.length === 1 && detail.blocks[0].from === detail.lunchIn && (detail.arrival === null || detail.arrival === '00:00'))
  const months = [...new Set(allDays.map(day => day.month))]
  const csv = () => {
    const lines = ['fecha;fuente;entrada;salida_almuerzo;regreso_almuerzo;salida;intervalos_marcados_seg;pausa_marcada_seg;neto_seg;exceso_semanal_seg;fuera_horario_oficina_seg;min_nocturnos;min_descanso;limite_semanal_min;pendientes', ...periodDays.map(day => [day.date, day.sourceRef, day.arrival ?? '', day.lunchOut ?? '', day.lunchIn ?? '', day.departure ?? '', day.markedBlockSeconds ?? day.markedBlockMinutes * 60, day.pauseSeconds ?? (day.pauseMinutes !== null ? day.pauseMinutes * 60 : ''), day.workedSeconds ?? (day.workedMinutes !== null ? day.workedMinutes * 60 : ''), day.weeklyExcessSeconds ?? (day.weeklyExcessMinutes !== null ? day.weeklyExcessMinutes * 60 : ''), day.officeOutsideSeconds ?? (day.officeOutsideMinutes !== null ? day.officeOutsideMinutes * 60 : ''), day.nightMinutes ?? '', day.restMinutes ?? '', day.legal.weeklyLimitMinutes, day.flags.join(' | ')].join(';'))]
    const url = URL.createObjectURL(new Blob(['\ufeff', lines.join('\n')], { type: 'text/csv;charset=utf-8' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'recalculo-marcaciones.csv'
    anchor.click()
    URL.revokeObjectURL(url)
  }
  return <div className="case-workspace">
    <header className="page-heading"><div><span className="eyebrow">MARCACIONES DE LA EMPRESA · RECÁLCULO</span><h2>{data.name}</h2><p>Análisis diario con precisión de segundos desde entrada, almuerzo y salida.</p></div><span className="badge">Fuente privada · local</span></header>
    <div className="context-note"><strong>Regla aplicada</strong><p>Oficina 1: lunes a viernes 08:00–12:00 y 13:00–18:00; sábado 08:00–12:00 y 13:00–16:00 (7 h). Solo tope semanal ({weeklyOnly ? '44 h / 42 h según fecha, primero cumple jornada ordinaria' : 'estándar'}).</p></div>
    <div className="toolbar"><label>Mes<select value={month} onChange={event => { setMonth(event.target.value); setSelected(null) }}><option value="all">Todos los meses</option>{months.map(value => <option key={value} value={value}>{monthLabel(value)}</option>)}</select></label><label>Evaluar permiso<select value={leaveSimMode} onChange={event => setLeaveSimMode(event.target.value as 'none' | 'paid' | 'unpaid')}><option value="none">Sin ajuste de permiso</option><option value="paid">Permiso remunerado (8 h)</option><option value="unpaid">Permiso no remunerado (8 h)</option></select></label>{leaveSimMode !== 'none' && <label>Fecha permiso<input type="date" value={leaveSimDate} onChange={event => setLeaveSimDate(event.target.value)} /></label>}<button type="button" onClick={csv}>Descargar recálculo CSV</button></div>
    <div className="stat-grid"><article><span>Días marcados</span><strong>{periodDays.length}</strong><small>Fechas con al menos un intervalo</small></article><article><span>Intervalos marcados</span><strong>{hours(null, totalSec(periodDays, 'markedBlockSeconds', 'markedBlockMinutes'))}</strong><small>Incluye días con almuerzo por revisar</small></article><article><span>Neto calculable</span><strong>{hours(null, totalSec(periodDays, 'workedSeconds', 'workedMinutes'))}</strong><small>Solo {periodDays.filter(day => day.workedMinutes !== null).length} días con pausa resuelta o jornada breve</small></article><article className="highlight-stat"><span>Revisar almuerzo</span><strong>{periodDays.filter(day => day.flags.includes('Revisar almuerzo')).length}</strong><small>Tiempo neto pendiente</small></article></div>
    <section className="surface"><div className="panel-heading"><div><h3>Detalle por día</h3><p>Elige un escenario para leer los indicadores de cada fecha.</p></div><label className="check-label"><input type="checkbox" checked={pendingOnly} onChange={event => { setPendingOnly(event.target.checked) }} /> Solo pendientes</label></div>
      <div className="toolbar scenario-switch" role="group" aria-label="Escenario de trabajo"><button type="button" aria-pressed={scenario === 'office'} onClick={() => setScenario('office')}>Oficina 1</button><button type="button" aria-pressed={scenario === 'field'} onClick={() => setScenario('field')}>Campo</button></div>
      <WeeklyHoursTable tableId="recalculated-history" userId={userId} days={displayed} allDaysForTotals={allDays} comparison={data.jonathanComparison} extraColumns={[{ key: 'markedBlockMinutes', label: 'Intervalos marcados', type: 'number', render: d => hours(d.markedBlockMinutes, d.markedBlockSeconds), width: 165 }, { key: scenario === 'office' ? 'officeOutsideMinutes' : 'weeklyExcessMinutes', label: scenario === 'office' ? 'Fuera de horario' : 'Exceso semanal bruto', type: 'number', render: d => scenario === 'office' ? hours(d.officeOutsideMinutes, d.officeOutsideSeconds) : hours(d.weeklyExcessMinutes, d.weeklyExcessSeconds), width: 160 }, { key: 'detail', label: 'Detalle', sortable: false, render: d => <button type="button" onClick={() => setSelected(d.id)}>Ver {dateLabel(d.date)}</button> }]} />

    </section>
    {detail && <section className="surface source-detail" aria-label="Detalle de marcaciones y cálculo"><div className="panel-heading"><h3>{dateLabel(detail.date)} · cálculo del día</h3><button type="button" onClick={() => setSelected(null)}>Cerrar detalle</button></div>
      <ol className="day-timeline">{[['Entrada (E)', onlySecondBlock && detail.arrival === '00:00' ? '00:00 · casilla sin bloque' : detail.arrival], ['Salida a almuerzo (F)', onlySecondBlock && detail.lunchOut === '00:00' ? '00:00 · casilla sin bloque' : detail.lunchOut], [onlySecondBlock ? 'Inicio del bloque (H)' : 'Regreso de almuerzo (H)', detail.lunchIn], ['Salida (I)', detail.departure]].map(([label, value]) => <li key={label}><span>{label}</span><strong>{value ?? 'Sin marca'}</strong></li>)}</ol>
      <p><strong>Intervalos calculados:</strong> {detail.blocks.map(block => `${block.from}–${block.to} (${hours(block.minutes, block.seconds)})`).join(' + ') || 'Incompletos'} = {hours(detail.markedBlockMinutes, detail.markedBlockSeconds)}.</p>
      <p><strong>Pausa documentada:</strong> {detail.pauseMinutes === null && detail.workedMinutes !== null ? 'Sin pausa registrada en jornada breve' : hours(detail.pauseMinutes, detail.pauseSeconds)}. <strong>Tiempo neto:</strong> {hours(detail.workedMinutes, detail.workedSeconds)}.</p>
      <p><strong>Semana del {dateLabel(detail.week)}:</strong> límite semanal {detail.legal.weeklyLimitMinutes / 60} h; exceso semanal bruto sobre marcaciones calculables {hours(detail.weeklyExcessMinutes, detail.weeklyExcessSeconds)}.</p>
      <p><strong>Oficina 1:</strong> tiempo fuera de las ventanas habituales {hours(detail.officeOutsideMinutes, detail.officeOutsideSeconds)}. <strong>Campo:</strong> no hay hora fija de entrada o salida; se conserva el control semanal.</p>
      <p><strong>Tramos especiales:</strong> nocturnos {hours(detail.nightMinutes, detail.nightSeconds)} desde las {String(detail.legal.nightFromMinute / 60).padStart(2, '0')}:00; domingo/festivo {hours(detail.restMinutes, detail.restSeconds)}{detail.legal.holiday ? ' · Festivo' : detail.legal.sunday ? ' · Domingo' : ''}. Son etiquetas de tiempo, no pagos sumados.</p>
      {!!detail.flags.length && <p><strong>Pendientes:</strong> {detail.flags.join(' · ')}.</p>}
      <p><strong>Fuente:</strong> <span>{detail.sourceRef}</span> · {data.sources.find(item => item.id === detail.sourceId)?.name ?? 'Excel privado'}</p>
    </section>}
    <section className="surface"><h3>Base salarial y pagos</h3><p>El archivo de horas no contiene salario contractual ni pagos conciliados. Estos valores se documentan con su fuente; el recálculo de minutos no crea una deuda monetaria.</p><div className="stat-grid compact"><article><span>Salario mensual</span><strong>{data.payroll.salaryCop === null ? 'Pendiente de fuente' : new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(data.payroll.salaryCop)}</strong></article><article><span>Pagos</span><strong>{data.payroll.paidCop === null ? 'Pendiente de fuente' : new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(data.payroll.paidCop)}</strong></article></div>
      {['GH', 'Superadministrador'].includes(role) && <details><summary>Documentar base salarial</summary><form className="form-grid" onSubmit={async event => { event.preventDefault(); if (await save('pilotPayroll', { caseId: data.id, salaryCop: Number(salary), source, validFrom, salaryCoversRestOrdinary: coversRestOrdinary })) { setSalary(''); setSource('') } }}><label>Salario mensual COP<input type="number" min="1" step="1" value={salary} onChange={event => setSalary(event.target.value)} required /></label><label>Vigente desde<input type="date" value={validFrom} onChange={event => setValidFrom(event.target.value)} required /></label><label className="wide">Dom/Fest ordinario en el salario<select value={coversRestOrdinary ? 'true' : 'false'} onChange={event => setCoversRestOrdinary(event.target.value === 'true')}><option value="true">Salario mensual ya cubre día base dom/fest (solo recargo 0,80 / 0,90)</option><option value="false">Pago por hora/día sin día base en dom/fest (factor total 1,80 / 1,90)</option></select></label><label className="wide">Documento o fuente<input value={source} onChange={event => setSource(event.target.value)} required /></label><button type="submit">Guardar base con fuente</button></form></details>}
    </section>
    <section className="surface"><h3>Origen del recálculo</h3><p>Las cuatro marcaciones y la fecha proceden del control de la empresa. Los totales y las columnas de extras del Excel no intervienen en este cálculo.</p>{data.sources.map(item => <details key={item.id}><summary>{item.name}</summary><p className="source-hash">SHA-256: {item.sha256}</p></details>)}</section>
    <ExtrasPayrollSummary days={allDays} valuation={valuation} />
  </div>
}
