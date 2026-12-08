import { useEffect, useRef, useState } from 'react'
import WorkTable, { type Column } from './WorkTable'
import WeeklyHoursTable from './WeeklyHoursTable'
import type { Pilot } from './PilotCase'
import { minutes, text, download, cop, type Item, type Save } from './payrollTypes'
import ExtrasPayrollSummary from './ExtrasPayrollSummary'

type Day = Pilot['days'][number] & { proposedExtraMinutes?: number | null; calculatedDeparture?: string }
const fields = [['arrival', 'Entrada'], ['lunchOut', 'Salida a almuerzo'], ['lunchIn', 'Regreso'], ['departure', 'Salida']] as const
const views = [['hours', 'Horas por día'], ['valuation', 'Extras y recargos'], ['summary', 'Sumatoria semanal / mensual'], ['payroll', 'Resumen para nómina']] as const
type HoursView = typeof views[number][0]
export default function HoursEditor({ data, uid, personId, save, onImport }: { data: Pilot & { revision?: number }; uid: string; personId: string; save: Save; onImport: () => void }) {
  const [selected, setSelected] = useState<string[]>([])
  const [drafts, setDrafts] = useState<Record<string, Record<string, string>>>({})
  const [editing, setEditing] = useState(false)
  const [reason, setReason] = useState('')
  const [scenario, setScenario] = useState('office')
  const [detail, setDetail] = useState<Day | null>(null)
  const [busy, setBusy] = useState(false)
  const [baseRevision, setBaseRevision] = useState(data.revision ?? 0)
  const [lunchReview, setLunchReview] = useState<Day | null>(null)
  const [lunchDraft, setLunchDraft] = useState<Record<'arrival' | 'lunchOut' | 'lunchIn' | 'departure', string>>({ arrival: '', lunchOut: '', lunchIn: '', departure: '' })
  const [lunchReason, setLunchReason] = useState('')
  const [lunchError, setLunchError] = useState('')
  const [leaveOpen, setLeaveOpen] = useState(false)
  const [leaveDate, setLeaveDate] = useState('2026-02-23')
  const [leaveType, setLeaveType] = useState<'paid' | 'unpaid'>('paid')
  const [leaveHours, setLeaveHours] = useState('8')
  const [leaveReason, setLeaveReason] = useState('')
  const [view, setView] = useState<HoursView>(() => { try { const saved = window.localStorage.getItem(`Gh_easy-hours-view:${uid}`); return views.some(([key]) => key === saved) ? saved as HoursView : 'hours' } catch { return 'hours' } })
  const lunchFirstInput = useRef<HTMLInputElement>(null)
  useEffect(() => { if (lunchReview) lunchFirstInput.current?.focus() }, [lunchReview])
  useEffect(() => { try { window.localStorage.setItem(`Gh_easy-hours-view:${uid}`, view) } catch { return } }, [uid, view])
  const days = data.days as Day[]
  const valuation = (data as unknown as Item).valuation as { rows: Item[]; totalCop: number | null } | undefined
  const columns: Column<Day>[] = [{ key: 'markedBlockMinutes', label: 'Intervalos marcados', type: 'number', render: day => minutes(day.markedBlockMinutes), width: 155 }, { key: scenario === 'office' ? 'officeOutsideMinutes' : 'weeklyExcessMinutes', label: scenario === 'office' ? 'Fuera de horario' : 'Exceso semanal bruto', type: 'number', render: day => minutes(scenario === 'office' ? day.officeOutsideMinutes : day.weeklyExcessMinutes), width: 145 }, ...(data.jonathanComparison ? [{ key: 'resolveLunch', label: 'Revisar almuerzo', sortable: false, render: (day: Day) => day.flags.includes('Revisar almuerzo') ? <button type="button" onClick={() => {
    const placeholder = day.arrival === '00:00' && day.lunchOut === '00:00' && Boolean(day.lunchIn)
    setLunchReview(day)
    setLunchDraft({ arrival: placeholder ? day.lunchIn! : day.arrival ?? '', lunchOut: placeholder ? '' : day.lunchOut ?? '', lunchIn: placeholder ? '' : day.lunchIn ?? '', departure: day.departure ?? '' })
    setLunchReason('')
    setLunchError('')
  }}>Resolver almuerzo del {day.date.slice(8, 10)}/{day.date.slice(5, 7)}/{day.date.slice(0, 4)}</button> : null } satisfies Column<Day>] : []), { key: 'detail', label: 'Detalle', sortable: false, render: day => <button type="button" onClick={() => setDetail(day)}>Ver día</button> }]
  const saveLunch = async () => {
    if (!lunchReview) return
    const toSecond = (value: string) => { const [hour, minute, sec = 0] = value.split(':').map(Number); return hour * 3600 + minute * 60 + sec }
    const marks = [lunchDraft.arrival, lunchDraft.lunchOut, lunchDraft.lunchIn, lunchDraft.departure]
    if (marks.some(value => !/^\d{2}:\d{2}(?::\d{2})?$/.test(value)) || marks.some((value, index) => index > 0 && toSecond(value) <= toSecond(marks[index - 1]))) { setLunchError('Completa las cuatro horas en orden: entrada, salida a almuerzo, regreso y salida.'); return }
    setLunchError('')
    setBusy(true)
    try {
      if (await save('correctHours', { personId, caseId: data.id, expectedRevision: data.revision ?? 0, reason: lunchReason.trim(), changes: [{ id: lunchReview.id, ...lunchDraft }] })) { setLunchReview(null); setLunchReason('') }
    } finally { setBusy(false) }
  }
  const saveLeave = async () => {
    setBusy(true)
    try {
      const existing = days.find(d => d.date === leaveDate)
      const leaveMinutes = Math.round(Number(leaveHours || 0) * 60)
      if (await save('correctHours', { personId, caseId: data.id, expectedRevision: data.revision ?? 0, reason: leaveReason.trim(), changes: [{ id: existing?.id ?? `leave-${leaveDate}`, date: leaveDate, leaveType, leaveMinutes }] })) { setLeaveOpen(false); setLeaveReason('') }
    } finally { setBusy(false) }
  }
  const begin = () => { setBaseRevision(data.revision ?? 0); setDrafts(Object.fromEntries(days.filter(day => selected.includes(day.id)).map(day => [day.id, Object.fromEntries(fields.map(([key]) => [key, day[key] === '00:00' && day.arrival === '00:00' && day.lunchOut === '00:00' && (key === 'arrival' || key === 'lunchOut') ? '' : day[key] ?? '']))]))); setEditing(true) }
  return <section><div className="toolbar"><h3>Horas de la persona</h3><button type="button" onClick={onImport}>Importar</button><button type="button" onClick={() => setLeaveOpen(v => !v)}>Registrar permiso</button><button type="button" disabled={!selected.length || editing} onClick={begin}>Editar seleccionados ({selected.length})</button><button type="button" onClick={() => download('horas.csv', ['Fecha;Entrada;Salida almuerzo;Regreso;Salida;Trabajado min;Trabajado seg;Extras Excel min;Extras propuesta min;Extra diurna min;Extra nocturna min;Descanso ord. diurno min;Descanso ord. nocturno min;Extra dom/fest diurno min;Extra dom/fest nocturno min;Tipo día;Estado;Semana', ...days.map(d => [d.date, d.arrival ?? '', d.lunchOut ?? '', d.lunchIn ?? '', d.departure ?? '', d.workedMinutes ?? '', d.workedSeconds ?? '', d.excelExtraMinutes ?? '', d.proposedExtraMinutes ?? '', d.extraDayMinutes ?? '', d.extraNightMinutes ?? '', d.restOrdinaryDayMinutes ?? '', d.restOrdinaryNightMinutes ?? '', d.restExtraDayMinutes ?? '', d.restExtraNightMinutes ?? '', d.dayType ?? '', d.flags.join(' · ') || 'Calculable', d.week ?? ''].map(v => String(v).replaceAll(';', ',').replaceAll('\n', ' ')).join(';'))].join('\n'))}>Descargar CSV</button></div>
    {leaveOpen && <form className="surface form-grid" onSubmit={event => { event.preventDefault(); void saveLeave() }}><h4 className="wide">Registrar permiso en semana</h4><label>Fecha del permiso<input type="date" required value={leaveDate} onChange={event => setLeaveDate(event.target.value)} /></label><label>Tipo de permiso<select value={leaveType} onChange={event => setLeaveType(event.target.value as 'paid' | 'unpaid')}><option value="paid">Permiso remunerado (cuenta para cumplir la semana)</option><option value="unpaid">Permiso no remunerado (no cuenta para extras)</option></select></label><label>Horas del permiso<input type="number" min="0" max="24" step="1" required value={leaveHours} onChange={event => setLeaveHours(event.target.value)} /></label><label className="wide">Motivo del permiso<input required value={leaveReason} onChange={event => setLeaveReason(event.target.value)} /></label><button type="submit" disabled={busy}>Guardar permiso</button><button type="button" onClick={() => setLeaveOpen(false)}>Cancelar</button></form>}
    {editing && <form className="context-note form-grid" onSubmit={async e => { e.preventDefault(); setBusy(true); try { if (await save('correctHours', { personId, caseId: data.id, expectedRevision: baseRevision, reason, changes: selected.map(id => ({ id, ...drafts[id] })) })) { setEditing(false); setSelected([]); setReason('') } } finally { setBusy(false) } }}><label>Motivo de la corrección<input required value={reason} onChange={e => setReason(e.target.value)} /></label><button type="submit" disabled={busy}>Guardar correcciones</button><button type="button" onClick={() => setEditing(false)}>Cancelar edición</button></form>}
    {lunchReview && <form className="surface form-grid" aria-label={`Resolver almuerzo del ${lunchReview.date.slice(8, 10)}/${lunchReview.date.slice(5, 7)}/${lunchReview.date.slice(0, 4)}`} onSubmit={event => { event.preventDefault(); void saveLunch() }}><h4 className="wide">Revisar almuerzo · {lunchReview.date}</h4><p className="wide">Marca original: {[lunchReview.arrival, lunchReview.lunchOut, lunchReview.lunchIn, lunchReview.departure].map(value => value ?? '—').join(' · ')}. Si el Excel dejó 00:00–00:00, confirma la primera hora real y registra las cuatro horas revisadas. La fuente original queda en el historial.</p>{fields.map(([key, label]) => <label key={key}>{label === 'Entrada' ? 'Entrada revisada' : label === 'Salida a almuerzo' ? 'Salida a almuerzo revisada' : label === 'Regreso' ? 'Regreso de almuerzo revisado' : 'Salida revisada'}<input ref={key === 'arrival' ? lunchFirstInput : undefined} type="time" step="1" required value={lunchDraft[key]} onChange={event => setLunchDraft(current => ({ ...current, [key]: event.target.value }))} /></label>)}<label className="wide">Motivo de la revisión del almuerzo<input required value={lunchReason} onChange={event => setLunchReason(event.target.value)} /></label>{lunchError && <p className="wide" role="alert">{lunchError}</p>}<button type="submit" disabled={busy}>Guardar y recalcular semana</button><button type="button" onClick={() => setLunchReview(null)}>Cancelar revisión</button></form>}
    <div className="toolbar view-tabs" role="tablist" aria-label="Vistas de horas">{views.map(([key, label]) => <button type="button" role="tab" key={key} id={`hours-tab-${key}`} aria-selected={view === key} aria-controls={`hours-panel-${key}`} onClick={() => setView(key)}>{label}</button>)}</div>
    {view === 'hours' && <div role="tabpanel" id="hours-panel-hours" aria-labelledby="hours-tab-hours"><div className="toolbar scenario-switch"><button type="button" aria-pressed={scenario === 'office'} onClick={() => setScenario('office')}>Oficina</button><button type="button" aria-pressed={scenario === 'field'} onClick={() => setScenario('field')}>Campo</button></div><p>Las columnas conservan la posición original del archivo con precisión de segundos. Un bloque aislado no demuestra que solo se trabajó por la tarde. Los escenarios no asignan retroactivamente una sede.</p><WeeklyHoursTable tableId="person-hours" userId={uid} days={days} comparison={data.jonathanComparison} extraColumns={columns} selected={selected} onSelect={editing ? undefined : setSelected} renderMark={(key, day) => editing && selected.includes(day.id) ? <input type="time" step="1" aria-label={`${fields.find(([field]) => field === key)?.[1]} ${day.date}`} value={drafts[day.id]?.[key] ?? ''} onChange={e => setDrafts(d => ({ ...d, [day.id]: { ...d[day.id], [key]: e.target.value } }))} /> : <span>{day[key] === '00:00' && day.arrival === '00:00' && day.lunchOut === '00:00' && (key === 'arrival' || key === 'lunchOut') ? '—' : day[key] ?? '—'}{key === 'departure' && day.calculatedDeparture === '24:00' ? ' (24:00)' : ''}</span>} />{detail && <section className="surface"><div className="panel-heading"><h3>{detail.date} · detalle</h3><button type="button" onClick={() => setDetail(null)}>Cerrar detalle</button></div><p>{detail.blocks?.map(block => `${block.from}–${block.to}: ${minutes(block.minutes)}`).join(' + ')}</p><p>Neto: {minutes(detail.workedMinutes)} · pausa: {minutes(detail.pauseMinutes)}.</p><p>Límite semanal por fecha: {text((detail.legal?.weeklyLimitMinutes ?? 0) / 60)} horas. Los excesos diario y semanal no se suman.</p><p>{detail.flags.join(' · ')}</p><p>Fuente: {detail.sourceRef}</p>{detail.calculatedDeparture === '24:00' && <p>La marca original 23:59 representa cierre a medianoche. El cálculo termina a las 24:00 y conserva el original.</p>}</section>}</div>}
    {view === 'valuation' && <div role="tabpanel" id="hours-panel-valuation" aria-labelledby="hours-tab-valuation"><section className="surface"><div className="panel-heading"><h3>Extras y recargos propuestos · {cop(valuation?.totalCop)}</h3></div><p>Se usan las vigencias del salario y de las reglas de cada fecha. Los faltantes dejan el total pendiente. Esta comparación no registra pagos ni duplica obligaciones.</p><WorkTable tableId="hours-valuation" userId={uid} rows={valuation?.rows ?? []} columns={[{ key: 'date', label: 'Fecha', type: 'date' }, { key: 'hourlyCop', label: 'Valor hora', type: 'number', render: r => cop(r.hourlyCop) }, { key: 'extraDayCop', label: 'Extra diurna', type: 'number', render: r => cop(r.extraDayCop) }, { key: 'extraNightCop', label: 'Extra nocturna', type: 'number', render: r => cop(r.extraNightCop) }, { key: 'restOrdinaryDayCop', label: 'Dom/Fest diurna', type: 'number', render: r => cop(r.restOrdinaryDayCop) }, { key: 'restOrdinaryNightCop', label: 'Dom/Fest nocturna', type: 'number', render: r => cop(r.restOrdinaryNightCop) }, { key: 'restExtraDayCop', label: 'Extra dom/fest diurna', type: 'number', render: r => cop(r.restExtraDayCop) }, { key: 'restExtraNightCop', label: 'Extra dom/fest nocturna', type: 'number', render: r => cop(r.restExtraNightCop) }, { key: 'ordinaryNightCop', label: 'Nocturna ordinaria', type: 'number', render: r => cop(r.ordinaryNightCop) }, { key: 'amountCop', label: 'Propuesta', type: 'number', render: r => cop(r.amountCop) }, { key: 'state', label: 'Estado' }, { key: 'formula', label: 'Fórmula', width: 450 }]} /></section></div>}
    {view === 'summary' && <div role="tabpanel" id="hours-panel-summary" aria-labelledby="hours-tab-summary"><ExtrasPayrollSummary days={days} valuation={valuation ?? null} view="summary" /></div>}
    {view === 'payroll' && <div role="tabpanel" id="hours-panel-payroll" aria-labelledby="hours-tab-payroll"><ExtrasPayrollSummary days={days} valuation={valuation ?? null} view="payroll" /></div>}
  </section>
}
