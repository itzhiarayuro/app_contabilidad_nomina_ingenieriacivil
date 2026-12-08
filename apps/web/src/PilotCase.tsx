import { useState } from 'react'
import RecalculatedCase from './RecalculatedCase'
import WorkTable from './WorkTable'
import WeeklyHoursTable, { type JonathanComparison } from './WeeklyHoursTable'

export type PilotDay = { id: string; date: string; month: string; hasPunch: boolean; sourceId: string; sourceRef: string; arrival: string | null; lunchOut: string | null; lunchIn: string | null; departure: string | null; workedMinutes: number | null; workedSeconds?: number | null; allowanceMinutes: number | null; excelExtraMinutes: number | null; referenceExtraMinutes: number | null; differenceMinutes: number | null; flags: string[]; formulas: Record<string, string>; dayType?: string; leaveType?: 'paid' | 'unpaid' | null; leaveMinutes?: number; calculationVersion?: string; excelDayMinutes?: number | null; excelNightMinutes?: number | null; excelRestMinutes?: number | null; ordinaryDayMinutes?: number | null; ordinaryDaySeconds?: number | null; ordinaryNightMinutes?: number | null; ordinaryNightSeconds?: number | null; extraDayMinutes?: number | null; extraDaySeconds?: number | null; extraNightMinutes?: number | null; extraNightSeconds?: number | null; restOrdinaryDayMinutes?: number | null; restOrdinaryDaySeconds?: number | null; restOrdinaryNightMinutes?: number | null; restOrdinaryNightSeconds?: number | null; restExtraDayMinutes?: number | null; restExtraDaySeconds?: number | null; restExtraNightMinutes?: number | null; restExtraNightSeconds?: number | null; proposedExtraMinutes?: number | null; proposedExtraSeconds?: number | null; dailyLimitMinutes?: number | null; clockPunches?: { time: string; state: string; sourceId: string; sourceRef: string }[]; evidence?: { kind: string; sourceId: string; reference: string; certainty: string }[]; week?: string; markedBlockMinutes?: number; markedBlockSeconds?: number; pauseMinutes?: number | null; pauseSeconds?: number | null; officeOutsideMinutes?: number | null; officeOutsideSeconds?: number | null; nightMinutes?: number | null; nightSeconds?: number | null; restMinutes?: number | null; restSeconds?: number | null; dailyAboveEightMinutes?: number | null; weeklyExcessMinutes?: number | null; weeklyExcessSeconds?: number | null; blocks?: { from: string; to: string; minutes: number; startMinute: number; endMinute: number; seconds?: number }[]; legal?: { weeklyLimitMinutes: number; nightFromMinute: number; nightToMinute: number; restSurchargePercent: number; sunday: boolean; holiday: boolean } }
export type Pilot = { id: string; name: string; importedAt?: string; method?: string; sourceCaseId?: string; jonathanComparison?: JonathanComparison; sources: { id: string; name: string; sha256: string; format?: string; pages?: number }[]; argumentsFromSource?: { sourceId: string; paragraph: number; text: string }[]; compensatoryEntries?: { id: string; date: string; minutes: number | null; movement?: string; reason?: string; sourceRef: string; state: string }[]; days: PilotDay[]; payroll: { salaryCop: number | null; paidCop: number | null; source?: string; validFrom?: string; salaryCoversRestOrdinary?: boolean } }
export const attachJonathanComparison = (cases: Pilot[]) => cases.map(current => {
  if (current.jonathanComparison || current.method !== 'punch-recalculation-v2' || !current.sourceCaseId) return current
  const source = cases.find(item => item.id === current.sourceCaseId)
  if (!source?.argumentsFromSource?.length || !/\b(?:jonathan|jhonatan)\b/i.test(`${source.name} ${current.name}`)) return current
  return { ...current, jonathanComparison: { subject: 'Jonathan' as const, days: source.days.map(day => ({ id: day.id, date: day.date, excelExtraMinutes: day.excelExtraMinutes, sourceRef: day.sourceRef, formulas: day.formulas })), arguments: source.argumentsFromSource.map(argument => ({ paragraph: argument.paragraph, text: argument.text })) } }
})
export const duration = (value: number | null) => value === null ? 'Pendiente' : `${value < 0 ? '−' : ''}${Math.floor(Math.abs(value) / 60)} h ${String(Math.abs(value) % 60).padStart(2, '0')} min`
export const money = (value: number | null) => value === null ? 'Pendiente de fuente' : new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(value)
export const formatDate = (value: string) => new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(`${value}T12:00:00-05:00`))
const monthLabel = (value: string) => new Intl.DateTimeFormat('es-CO', { month: 'long', year: 'numeric', timeZone: 'America/Bogota' }).format(new Date(`${value}-01T12:00:00-05:00`))

export default function PilotCase({ data, role: accountRole, save, documents, userId = accountRole }: { userId?: string; data: Pilot; role: string; save: (command: string, payload: Record<string, unknown>) => Promise<boolean>; documents: { id: string; [key: string]: unknown }[] }) {
  if (data.method === 'punch-recalculation-v2') return <RecalculatedCase userId={userId} data={data} role={accountRole} save={save} />
  return <LegacyPilotCase userId={userId} data={data} role={accountRole} save={save} documents={documents} />
}

function LegacyPilotCase({ data, role: accountRole, save, documents, userId = accountRole }: { userId?: string; data: Pilot; role: string; save: (command: string, payload: Record<string, unknown>) => Promise<boolean>; documents: { id: string; [key: string]: unknown }[] }) {
  const role = accountRole === 'Superadministrador' ? 'GH' : accountRole
  const [month, setMonth] = useState('all')
  const [onlyDifferences, setOnlyDifferences] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [salary, setSalary] = useState('')
  const [source, setSource] = useState('')
  const [validFrom, setValidFrom] = useState('')
  const reconciled = data.method === 'multi-source-reconciliation-v1'
  const days = data.days.filter(day => (month === 'all' || day.month === month) && (day.hasPunch || Boolean(day.clockPunches?.length) || day.flags.length))
  const displayed = days.filter(day => !onlyDifferences || day.differenceMinutes || day.flags.length)
  const total = (key: 'workedMinutes' | 'excelExtraMinutes' | 'referenceExtraMinutes' | 'differenceMinutes') => days.reduce((sum, day) => sum + (day[key] ?? 0), 0)
  const detail = data.days.find(day => day.id === selected)
  const months = [...new Set(data.days.map(day => day.month))]
  const exportComparison = () => {
    const headers = ['fecha','fuente','entrada','salida_almuerzo','regreso_almuerzo','salida_final','trabajado_min','extras_excel_min','exceso_referencia_min','diferencia_min','minutos_permitido','extras_propuesta_min','extras_diurnas','extras_nocturnas','descanso_diurnas','descanso_nocturnas','extra_domfest_diurnas','extra_domfest_nocturnas','tipo_dia','estado','semana']
    const rows = days.map(day => [
      day.date,
      day.sourceRef,
      day.arrival ?? '',
      day.lunchOut ?? '',
      day.lunchIn ?? '',
      day.departure ?? '',
      day.workedMinutes ?? '',
      day.excelExtraMinutes ?? '',
      day.referenceExtraMinutes ?? '',
      day.differenceMinutes ?? '',
      day.allowanceMinutes ?? '',
      day.proposedExtraMinutes ?? '',
      day.extraDayMinutes ?? '',
      day.extraNightMinutes ?? '',
      day.restOrdinaryDayMinutes ?? '',
      day.restOrdinaryNightMinutes ?? '',
      day.restExtraDayMinutes ?? '',
      day.restExtraNightMinutes ?? '',
      day.dayType ?? '',
      day.flags.join(' · ') || 'Calculable',
      day.week ?? ''
    ].map(v => String(v).replaceAll(';', ',').replaceAll('\n', ' ')).join(';'))
    const csv = [headers.join(';'), ...rows].join('\n')
    const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a'); link.href = url; link.download = 'comparacion-horas.csv'; link.click(); URL.revokeObjectURL(url)
  }
  return <div className="case-workspace">
    <header className="page-heading"><div><span className="eyebrow">EXPEDIENTE IMPORTADO</span><h2>{data.name}</h2><p>{reconciled ? 'Conciliación entre huellero, control Excel y planillas firmadas.' : 'Registros originales y diferencias que necesitan explicación.'}</p></div><span className="badge">Fuentes privadas · local</span></header>
    <div className="toolbar"><label>Período<select value={month} onChange={event => { setMonth(event.target.value); setSelected(null) }}><option value="all">Todos los meses</option>{months.map(value => <option key={value} value={value}>{monthLabel(value)}</option>)}</select></label><button type="button" onClick={exportComparison}>Descargar comparación CSV</button></div>
    {reconciled ? <div className="stat-grid"><article><span>Fechas en conciliación</span><strong>{days.length}</strong><small>Unión de las fuentes</small></article><article><span>Marcas del huellero</span><strong>{days.reduce((sum, day) => sum + (day.clockPunches?.length ?? 0), 0)}</strong><small>Registros crudos conservados</small></article><article><span>Alertas de cobertura</span><strong>{days.filter(day => day.flags.length).length}</strong><small>Requieren revisión humana</small></article><article className="highlight-stat"><span>Marcas compensatorias</span><strong>{data.compensatoryEntries?.length ?? 0}</strong><small>Sin descuento automático</small></article></div> : <div className="stat-grid"><article><span>Horas registradas</span><strong>{duration(total('workedMinutes'))}</strong><small>{days.length} días con marcaciones</small></article><article><span>Extras en el Excel</span><strong>{duration(total('excelExtraMinutes'))}</strong><small>Valores guardados en la hoja</small></article><article><span>Exceso diario de referencia</span><strong>{duration(total('referenceExtraMinutes'))}</strong><small>Registrado menos referencia diaria del Excel</small></article><article className="highlight-stat"><span>Diferencia neta por revisar</span><strong>{duration(total('differenceMinutes'))}</strong><small>{days.filter(day => day.differenceMinutes).length} días con diferencia</small></article></div>}
    <section className="surface"><div className="panel-heading"><div><h3>Detalle diario</h3><p>Abre una fecha para comprobar las marcaciones y la fórmula.</p></div><label className="check-label"><input type="checkbox" checked={onlyDifferences} onChange={event => { setOnlyDifferences(event.target.checked) }} /> Solo diferencias o pendientes</label></div>
      <WeeklyHoursTable tableId="historical-hours" userId={userId} days={displayed} allDaysForTotals={data.days} extraColumns={[{ key: 'detail', label: 'Detalle', sortable: false, render: d => <button type="button" onClick={() => setSelected(d.id)}>Ver {formatDate(d.date)}</button> }]} />
    </section>
    {detail && <section className="surface source-detail" aria-label="Detalle y fuente del día"><div className="panel-heading"><h3>{formatDate(detail.date)} · Evidencia del día</h3><button type="button" onClick={() => setSelected(null)}>Cerrar detalle</button></div><ol className="day-timeline">{[['Llegada', detail.arrival], ['Salida a almuerzo', detail.lunchOut], ['Regreso', detail.lunchIn], ['Salida final', detail.departure]].map(([label, value]) => <li key={label}><span>{label}</span><strong>{value ?? 'Sin registro'}</strong></li>)}</ol>{!!detail.clockPunches?.length && <><h4>Marcaciones crudas del huellero</h4><ol className="event-list">{detail.clockPunches.map((punch, index) => <li key={`${punch.sourceRef}-${index}`}><strong>{punch.time}</strong><span>{punch.state} · {punch.sourceRef}</span></li>)}</ol></>}<p><strong>Fuente:</strong> <span>{detail.sourceRef}</span></p><p>{data.sources.find(item => item.id === detail.sourceId)?.name}</p><p>{detail.flags.length ? detail.flags.join(' · ') : 'Sin diferencia matemática en esta fila.'}</p>{!!detail.evidence?.length && <details open><summary>Cobertura de fuentes</summary><ul>{detail.evidence.map((item, index) => <li key={`${item.sourceId}-${index}`}><strong>{item.kind.replaceAll('_', ' ')}</strong> · {item.certainty} · {item.reference}</li>)}</ul></details>}<details open><summary>Fórmulas originales del Excel</summary><dl className="formula-list">{Object.entries(detail.formulas).map(([cell, formula]) => <div key={cell}><dt>{cell}</dt><dd><code>{formula}</code></dd></div>)}</dl></details></section>}
    {reconciled && <section className="surface"><div className="panel-heading"><div><h3>Tiempos compensatorios</h3><p>Movimientos detectados; todavía no aplicados a horas ni pagos.</p></div><span className="badge">Revisión requerida</span></div>{data.compensatoryEntries?.length ? <WorkTable tableId="compensatory" userId={userId} rows={data.compensatoryEntries} columns={[{ key: 'date', label: 'Fecha', type: 'date' }, { key: 'movement', label: 'Movimiento' }, { key: 'minutes', label: 'Tiempo', type: 'number', render: r => duration(r.minutes) }, { key: 'state', label: 'Estado' }, { key: 'sourceRef', label: 'Fuente' }]} /> : <div className="empty-state">No se encontraron marcas explícitas de compensatorio.</div>}</section>}
    <section className="surface"><div className="panel-heading"><div><h3>Base salarial y pagos</h3><p>{data.payroll.salaryCop === null ? 'Base salarial pendiente' : 'Base salarial documentada'}</p></div><span className="badge">{data.payroll.salaryCop === null ? 'Información por completar' : 'Fuente registrada'}</span></div><div className="stat-grid compact"><article><span>Salario mensual</span><strong>{money(data.payroll.salaryCop)}</strong><small>{data.payroll.source ?? 'No encontrado en las fuentes de horas'}</small></article><article><span>Pagos del expediente</span><strong>{money(data.payroll.paidCop)}</strong><small>Requiere comprobantes y conciliación</small></article><article><span>Neto por pagar</span><strong>Por determinar</strong><small>Base, deducciones y pagos por conciliar</small></article></div>
      {role === 'GH' && <details><summary>Documentar base salarial</summary><form className="form-grid" onSubmit={async event => { event.preventDefault(); if (await save('pilotPayroll', { caseId: data.id, salaryCop: Number(salary), source, validFrom })) { setSalary(''); setSource('') } }}><label>Salario mensual COP<input type="number" min="1" step="1" value={salary} onChange={event => setSalary(event.target.value)} required /></label><label>Vigente desde<input type="date" value={validFrom} onChange={event => setValidFrom(event.target.value)} required /></label><label className="wide">Documento o fuente del salario<input value={source} onChange={event => setSource(event.target.value)} required placeholder="Contrato, versión y cláusula" /></label><button type="submit">Guardar base con fuente</button></form></details>}
    </section>
    <section className="surface"><h3>Fuentes del expediente</h3><p>El documento aportado reúne análisis y argumentos del caso. Los extractos conservan su referencia; la revisión de GH registra las decisiones por separado.</p>{data.sources.filter(item => role === 'GH' || item.format === '.xlsx' || !item.format).map(item => <details key={item.id}><summary>{item.name}</summary><p className="source-hash">SHA-256: {item.sha256}</p>{role === 'GH' && documents.filter(document => document.id === item.id).map(document => <div className="document-text" key={document.id}>{(document.paragraphs as string[] ?? []).map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div>)}</details>)}</section>
  </div>
}
