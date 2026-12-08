import { useState, type ReactNode } from 'react'
import WorkTable, { type Column } from './WorkTable'

export type HourDay = {
  id: string
  date: string
  week?: string
  dayType?: string
  leaveType?: 'paid' | 'unpaid' | null
  leaveMinutes?: number
  arrival?: string | null
  lunchOut?: string | null
  lunchIn?: string | null
  departure?: string | null
  workedMinutes?: number | null
  workedSeconds?: number | null
  markedBlockMinutes?: number | null
  markedBlockSeconds?: number | null
  ordinaryDayMinutes?: number | null
  ordinaryDaySeconds?: number | null
  ordinaryNightMinutes?: number | null
  ordinaryNightSeconds?: number | null
  extraDayMinutes?: number | null
  extraDaySeconds?: number | null
  extraNightMinutes?: number | null
  extraNightSeconds?: number | null
  restOrdinaryDayMinutes?: number | null
  restOrdinaryDaySeconds?: number | null
  restOrdinaryNightMinutes?: number | null
  restOrdinaryNightSeconds?: number | null
  restExtraDayMinutes?: number | null
  restExtraDaySeconds?: number | null
  restExtraNightMinutes?: number | null
  restExtraNightSeconds?: number | null
  proposedExtraMinutes?: number | null
  proposedExtraSeconds?: number | null
  dailyLimitMinutes?: number | null
  restMinutes?: number | null
  excelDayMinutes?: number | null
  excelNightMinutes?: number | null
  excelRestMinutes?: number | null
  excelExtraMinutes?: number | null
  flags: string[]
  legal?: { weeklyLimitMinutes: number; sunday: boolean; holiday: boolean }
}
type ClaimDay = { id: string; date: string; excelExtraMinutes?: number | null; sourceRef: string; formulas?: Record<string, string> }
export type JonathanComparison = { subject: 'Jonathan'; days: ClaimDay[]; arguments: { paragraph: number; text: string }[] }

const DAY = 86_400_000
const atNoon = (date: string) => Date.parse(`${date}T12:00:00Z`)
const addDays = (date: string, days: number) => new Date(atNoon(date) + days * DAY).toISOString().slice(0, 10)
export const mondayOf = (date: string) => addDays(date, -((new Date(atNoon(date)).getUTCDay() + 6) % 7))
export const weekOfMonth = (date: string) => {
  const first = `${date.slice(0, 7)}-01`
  const offset = (new Date(atNoon(first)).getUTCDay() + 6) % 7
  return Math.ceil((Number(date.slice(8, 10)) + offset) / 7)
}
export const isoWeek = (date: string) => {
  const current = new Date(atNoon(date))
  current.setUTCDate(current.getUTCDate() + 4 - (current.getUTCDay() || 7))
  const yearStart = new Date(Date.UTC(current.getUTCFullYear(), 0, 1, 12))
  return Math.ceil((((current.getTime() - yearStart.getTime()) / DAY) + 1) / 7)
}
const dateLabel = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`
const dayLabel = (date: string) => {
  const label = new Intl.DateTimeFormat('es-CO', { weekday: 'short', timeZone: 'UTC' }).format(new Date(atNoon(date))).replace('.', '')
  return label.charAt(0).toUpperCase() + label.slice(1)
}
const minutes = (value: number | null | undefined) => value === null || value === undefined ? 'Pendiente' : `${Math.floor(value / 60)} h ${String(value % 60).padStart(2, '0')} min`
const secondsText = (seconds: number | null | undefined, fallbackMinutes?: number | null | undefined) => {
  if (seconds !== null && seconds !== undefined) {
    const h = Math.floor(seconds / 3600), m = Math.floor((seconds % 3600) / 60), s = seconds % 60
    return s ? `${h} h ${String(m).padStart(2, '0')} min ${String(s).padStart(2, '0')} s` : `${h} h ${String(m).padStart(2, '0')} min`
  }
  return minutes(fallbackMinutes)
}
const signedSeconds = (seconds: number | null, fallbackMinutes: number | null) => {
  if (seconds !== null) return `${seconds < 0 ? '−' : seconds > 0 ? '+' : ''}${secondsText(Math.abs(seconds))}`
  if (fallbackMinutes !== null) return `${fallbackMinutes < 0 ? '−' : fallbackMinutes > 0 ? '+' : ''}${minutes(Math.abs(fallbackMinutes))}`
  return 'Pendiente'
}
const dayType = (day: HourDay) => day.leaveType === 'paid' ? 'Permiso remunerado' : day.leaveType === 'unpaid' ? 'Permiso no remunerado' : day.dayType && day.dayType !== 'Sin clasificar' ? day.dayType : day.legal?.holiday ? 'Festivo' : day.legal?.sunday ? 'Dominical' : new Date(atNoon(day.date)).getUTCDay() === 6 ? 'Sábado' : 'Ordinario'
const secVal = (day: HourDay, secKey: keyof HourDay, minKey: keyof HourDay) => {
  const s = day[secKey] as number | null | undefined
  if (s !== null && s !== undefined) return s
  const m = day[minKey] as number | null | undefined
  return m !== null && m !== undefined ? m * 60 : null
}
const ordinaryDay = (day: HourDay) => secVal(day, 'ordinaryDaySeconds', 'ordinaryDayMinutes')
const ordinaryNight = (day: HourDay) => secVal(day, 'ordinaryNightSeconds', 'ordinaryNightMinutes')
const extraDay = (day: HourDay) => day.extraDaySeconds ?? (day.extraDayMinutes !== undefined ? (day.extraDayMinutes ?? null) !== null ? day.extraDayMinutes! * 60 : null : day.excelDayMinutes !== undefined && day.excelDayMinutes !== null ? day.excelDayMinutes * 60 : null)
const extraNight = (day: HourDay) => day.extraNightSeconds ?? (day.extraNightMinutes !== undefined ? (day.extraNightMinutes ?? null) !== null ? day.extraNightMinutes! * 60 : null : day.excelNightMinutes !== undefined && day.excelNightMinutes !== null ? day.excelNightMinutes * 60 : null)
const restOrdDay = (day: HourDay) => secVal(day, 'restOrdinaryDaySeconds', 'restOrdinaryDayMinutes')
const restOrdNight = (day: HourDay) => secVal(day, 'restOrdinaryNightSeconds', 'restOrdinaryNightMinutes')
const restExtDay = (day: HourDay) => secVal(day, 'restExtraDaySeconds', 'restExtraDayMinutes')
const restExtNight = (day: HourDay) => secVal(day, 'restExtraNightSeconds', 'restExtraNightMinutes')
const totalExtraSec = (day: HourDay) => day.proposedExtraSeconds ?? (day.proposedExtraMinutes !== undefined ? (day.proposedExtraMinutes !== null ? day.proposedExtraMinutes * 60 : null) : day.excelExtraMinutes !== undefined && day.excelExtraMinutes !== null ? day.excelExtraMinutes * 60 : null)
const totalExtra = (day: HourDay) => (day.proposedExtraMinutes !== undefined ? day.proposedExtraMinutes : day.excelExtraMinutes) ?? null
const pendingDay = (day: HourDay) => day.workedMinutes === null || day.workedMinutes === undefined || day.flags.length > 0
const weekWorkedSec = (rows: HourDay[]) => rows.some(pendingDay) ? null : rows.reduce((sum, day) => sum + (day.workedSeconds ?? (day.workedMinutes ?? 0) * 60), 0)
const partialWeekSec = (rows: HourDay[]) => rows.reduce((sum, day) => sum + (day.workedSeconds ?? (day.workedMinutes ?? 0) * 60), 0)
const legalWeek = (rows: HourDay[]) => [...new Set(rows.map(day => day.legal?.weeklyLimitMinutes).filter((value): value is number => Number.isFinite(value)))].map(minutes).join(' → ') || 'Pendiente'

export default function WeeklyHoursTable<T extends HourDay>({ tableId, userId, days, allDaysForTotals = days, selected, onSelect, extraColumns = [], comparison, renderMark }: { tableId: string; userId: string; days: T[]; allDaysForTotals?: T[]; selected?: string[]; onSelect?: (ids: string[]) => void; extraColumns?: Column<T>[]; comparison?: JonathanComparison; renderMark?: (key: 'arrival' | 'lunchOut' | 'lunchIn' | 'departure', day: T) => ReactNode }) {
  const [groupBy, setGroupBy] = useState<'week' | 'month'>('week')
  const groups = new Map<string, T[]>()
  for (const day of allDaysForTotals) { const key = groupBy === 'month' ? day.date.slice(0, 7) : (day.week ?? mondayOf(day.date)); groups.set(key, [...(groups.get(key) ?? []), day]) }
  const totalByDay = new Map<string, number | null>()
  const partialByDay = new Map<string, number>()
  for (const day of days) {
    const rows = groups.get(day.week ?? mondayOf(day.date)) ?? [day]
    totalByDay.set(day.id, weekWorkedSec(rows))
    partialByDay.set(day.id, partialWeekSec(rows))
  }
  const claims = new Map(comparison?.days.map(day => [day.date, day]) ?? [])
  const claimFor = (day: HourDay) => claims.get(day.date)
  const claimed = (day: HourDay) => claimFor(day)?.excelExtraMinutes ?? null
  const difference = (day: HourDay) => totalExtra(day) === null || totalExtra(day) === undefined || claimed(day) === null ? null : totalExtra(day)! - claimed(day)!
  const differenceSec = (day: HourDay) => totalExtraSec(day) === null || claimed(day) === null ? null : totalExtraSec(day)! - claimed(day)! * 60
  const weekPending = (day: HourDay) => (groups.get(day.week ?? mondayOf(day.date)) ?? [day]).some(pendingDay)
  const conclusion = (day: HourDay) => weekPending(day) || difference(day) === null ? 'Pendiente de evidencia' : differenceSec(day) === 0 ? 'Correcto' : 'Incorrecto'
  const reason = (day: HourDay) => {
    if (pendingDay(day)) return `No se puede concluir para este día: ${day.flags.join(' · ') || 'faltan horas calculables'}. Revisar ${day.arrival ?? 'entrada sin marca'}–${day.departure ?? 'salida sin marca'} y la pausa antes de comparar.`
    if (weekPending(day)) return `La semana no puede cerrarse porque otra fecha tiene datos pendientes. Cálculo diario provisional: app ${secondsText(totalExtraSec(day), totalExtra(day))}; Jhonatan ${minutes(claimed(day))}.`
    if (claimed(day) === null) return 'El control histórico no contiene una cifra reportada demostrable para esta fecha.'
    const marks = [day.arrival, day.lunchOut, day.lunchIn, day.departure].filter(Boolean).join('–')
    const limitNote = day.dailyLimitMinutes === null ? `Tope semanal ${legalWeek(groups.get(day.week ?? mondayOf(day.date)) ?? [day])}` : `Límite diario aplicado ${minutes(day.dailyLimitMinutes ?? 480)}`
    const basis = `Marcaciones ${marks || (day.leaveType ? dayType(day) : 'sin detalle horario')}: neto ${secondsText(day.workedSeconds, day.workedMinutes)}. ${limitNote}; extra diurna ${secondsText(extraDay(day))}, nocturna ${secondsText(extraNight(day))}. App ${secondsText(totalExtraSec(day), totalExtra(day))}; Jhonatan ${minutes(claimed(day))}.`
    return differenceSec(day) === 0 ? `${basis} Coinciden en esta fecha.` : `${basis} Diferencia ${signedSeconds(differenceSec(day), difference(day))}. La app clasifica las marcaciones con precisión de segundos tras cumplir la jornada; revisar horario efectivo y fuente antes de aprobar.`
  }
  const comparisonColumns: Column<T>[] = comparison ? [
    { key: 'jonathanClaim', label: 'Cálculo según Jhonatan', type: 'number', value: claimed, render: day => minutes(claimed(day)), width: 180 },
    { key: 'appCalculation', label: 'Cálculo app', type: 'number', value: totalExtraSec, render: day => secondsText(totalExtraSec(day), totalExtra(day)), width: 155 },
    { key: 'jonathanArgument', label: 'Argumento y fuente', value: day => `${claimFor(day)?.sourceRef ?? ''} ${comparison.arguments.map(item => item.text).join(' ')}`, width: 330, sortable: false, render: day => <details><summary>Ver argumento</summary><p><strong>Fila:</strong> {claimFor(day)?.sourceRef ?? 'Sin fila equivalente'}</p>{claimFor(day) && <p><strong>Fórmulas conservadas:</strong> {Object.entries(claimFor(day)?.formulas ?? {}).map(([cell, formula]) => `${cell}: ${formula}`).join(' · ') || 'Sin fórmula guardada'}</p>}{comparison.arguments.map(item => <p key={item.paragraph}><strong>Párrafo {item.paragraph}:</strong> {item.text}</p>)}</details> },
    { key: 'jonathanDifference', label: 'Diferencia', type: 'number', value: differenceSec, render: day => signedSeconds(differenceSec(day), difference(day)), width: 140 },
    { key: 'jonathanConclusion', label: 'Conclusión', value: conclusion, render: day => <span className={`comparison-state is-${conclusion(day).toLocaleLowerCase('es').replaceAll(' ', '-')}`}>{conclusion(day)}</span>, width: 175 },
  ] : []
  const tableViewId = comparison ? `${tableId}-jonathan-comparison-v3` : `${tableId}-v3-${groupBy}`
  const columns: Column<T>[] = [
    { key: 'date', label: 'Fecha', type: 'date', width: 130, render: day => dateLabel(day.date) },
    { key: 'weekday', label: 'Día', value: day => dayLabel(day.date), width: 85 },
    { key: 'weekOfMonth', label: 'Semana del mes', type: 'number', value: day => weekOfMonth(day.date), width: 120 },
    { key: 'weekOfYear', label: 'Semana del año', type: 'number', value: day => isoWeek(day.date), width: 120 },
    { key: 'dayType', label: 'Tipo de día', value: dayType, width: 150 },
    { key: 'arrival', label: 'Entrada', width: 110, render: day => renderMark?.('arrival', day) ?? day.arrival ?? '—' },
    { key: 'lunchOut', label: 'Salida almuerzo', width: 125, render: day => renderMark?.('lunchOut', day) ?? day.lunchOut ?? '—' },
    { key: 'lunchIn', label: 'Regreso almuerzo', width: 135, render: day => renderMark?.('lunchIn', day) ?? day.lunchIn ?? '—' },
    { key: 'departure', label: 'Salida', width: 110, render: day => renderMark?.('departure', day) ?? day.departure ?? '—' },
    { key: 'workedMinutes', label: 'Trabajado real', type: 'number', value: day => day.workedSeconds ?? day.workedMinutes ?? null, render: day => secondsText(day.workedSeconds, day.workedMinutes), width: 155 },
    { key: 'ordinaryDayMinutes', label: 'Ordinarias diurnas', type: 'number', value: ordinaryDay, render: day => secondsText(ordinaryDay(day)), width: 150 },
    { key: 'ordinaryNightMinutes', label: 'Nocturnas ordinarias (+35%)', type: 'number', value: ordinaryNight, render: day => secondsText(ordinaryNight(day)), width: 175 },
    { key: 'extraDayMinutes', label: 'Extra diurnas', type: 'number', value: extraDay, render: day => secondsText(extraDay(day)), width: 145 },
    { key: 'extraNightMinutes', label: 'Extra nocturnas', type: 'number', value: extraNight, render: day => secondsText(extraNight(day)), width: 150 },
    { key: 'restOrdinaryDayMinutes', label: 'Dom/Fest diurnas', type: 'number', value: restOrdDay, render: day => secondsText(restOrdDay(day)), width: 150 },
    { key: 'restOrdinaryNightMinutes', label: 'Dom/Fest nocturnas', type: 'number', value: restOrdNight, render: day => secondsText(restOrdNight(day)), width: 155 },
    { key: 'restExtraDayMinutes', label: 'Extra dom/fest diurnas', type: 'number', value: restExtDay, render: day => secondsText(restExtDay(day)), width: 165 },
    { key: 'restExtraNightMinutes', label: 'Extra dom/fest nocturnas', type: 'number', value: restExtNight, render: day => secondsText(restExtNight(day)), width: 170 },
    { key: 'proposedExtraMinutes', label: 'Total extras día', type: 'number', value: totalExtraSec, render: day => secondsText(totalExtraSec(day), totalExtra(day)), width: 155 },
    { key: 'weekWorkedMinutes', label: 'Total trabajado semana', type: 'number', value: day => totalByDay.get(day.id) ?? null, render: day => totalByDay.get(day.id) === null ? `Pendiente · parcial ${secondsText(partialByDay.get(day.id))}` : secondsText(totalByDay.get(day.id)), width: 210 },
    { key: 'weeklyLegalMinutes', label: 'Legales semana', value: day => legalWeek(groups.get(day.week ?? mondayOf(day.date)) ?? [day]), width: 145 },
    ...comparisonColumns,
    ...extraColumns,
    { key: 'flags', label: 'Estado', value: day => day.flags.join(' · ') || 'Calculable', width: 210 },
    ...(comparison ? [{ key: 'jonathanReason', label: 'Por qué la app tiene razón', value: reason, width: 480 } satisfies Column<T>] : []),
  ]
  return (
    <>
      <div className="toolbar scenario-switch" role="group" aria-label="Agrupar detalle por" style={{ marginBottom: '8px' }}>
        <span>Agrupar por:</span>
        <button type="button" aria-pressed={groupBy === 'week'} onClick={() => setGroupBy('week')}>Semana</button>
        <button type="button" aria-pressed={groupBy === 'month'} onClick={() => setGroupBy('month')}>Mes</button>
      </div>
      <WorkTable key={tableViewId} tableId={tableViewId} userId={userId} rows={days} columns={columns} selected={selected} onSelect={onSelect} group={{
        key: day => groupBy === 'month' ? day.date.slice(0, 7) : (day.week ?? mondayOf(day.date)),
        label: (key) => groupBy === 'month'
          ? new Intl.DateTimeFormat('es-CO', { month: 'long', year: 'numeric' }).format(new Date(`${key}-01T12:00:00-05:00`))
          : `Semana del ${dateLabel(key)} al ${dateLabel(addDays(key, 6))}`,
        summary: (key, visibleRows) => {
          const rows = groups.get(key) ?? visibleRows
          const pending = weekWorkedSec(rows) === null
          const totalSec = rows.reduce((sum, d) => sum + (d.workedSeconds ?? (d.workedMinutes ?? 0) * 60), 0)
          const extraSum = rows.some(day => totalExtraSec(day) === null) ? null : rows.reduce((sum, day) => sum + (totalExtraSec(day) ?? 0), 0)
          const sumBucket = (fn: (d: T) => number | null) => rows.reduce((sum, d) => sum + (fn(d) ?? 0), 0)
          const breakdown = `Ord. diurnas ${secondsText(sumBucket(ordinaryDay))} · Ord. nocturnas ${secondsText(sumBucket(ordinaryNight))} · Ext. diurnas ${secondsText(sumBucket(extraDay))} · Ext. nocturnas ${secondsText(sumBucket(extraNight))} · Dom/Fest diurnas ${secondsText(sumBucket(restOrdDay))} · Dom/Fest nocturnas ${secondsText(sumBucket(restOrdNight))} · Ext. dom/fest diurnas ${secondsText(sumBucket(restExtDay))} · Ext. dom/fest nocturnas ${secondsText(sumBucket(restExtNight))}`
          return (
            <span className="week-summary">
              {groupBy === 'month'
                ? <>
                    <strong>Trabajado {pending ? `Pendiente · Parcial ${secondsText(partialWeekSec(rows))}` : secondsText(totalSec)} · Extras {extraSum === null ? 'Pendiente' : secondsText(extraSum)} ({rows.length} días)</strong>
                    <small>{breakdown}</small>
                  </>
                : <>
                    <strong>Trabajado {pending ? `Pendiente · Parcial ${secondsText(partialWeekSec(rows))}` : secondsText(totalSec)} · Extras {extraSum === null ? 'Pendiente' : secondsText(extraSum)} ({rows.length} días · Legal {legalWeek(rows)})</strong>
                    <small>{breakdown}</small>
                  </>
              }
            </span>
          )
        },
      }} />
    </>
  )
}
