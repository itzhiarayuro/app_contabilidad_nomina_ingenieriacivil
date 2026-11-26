import { useEffect, useState } from 'react'
import { nextAction, previewImport, type EventType } from './domain'

type RecordRow = { id: string; kind?: string; state?: string; ownerUid?: string; [key: string]: unknown }
type Props = {
  companyId: string; role: string; uid: string
  command: (name: string, payload: Record<string, unknown>) => Promise<unknown>
  read: (area: string) => Promise<RecordRow[]>
}
const labels: Record<EventType, string> = { ARRIVAL: 'Llegué', LUNCH_OUT: 'Salí a almuerzo', LUNCH_IN: 'Regresé de almuerzo', DEPARTURE: 'Salí' }
const sections = ['Hoy', 'Mi semana', 'Personas', 'Contratos', 'Horarios', 'Sedes', 'Proyectos', 'Excepciones', 'Decisiones', 'Cálculo', 'Pagos', 'Reportes', 'Importación', 'Liquidación', 'Marca', 'Configuración']
const localKey = (company: string, uid: string) => `factory-pending:${company}:${uid}`
const TTL = 24 * 3600 * 1000
type Pending = { name: string; payload: Record<string, unknown>; expiresAt: number }
const storedQueue = (company: string, uid: string): Pending[] => {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(localKey(company, uid)) ?? '[]')
    return Array.isArray(list) ? list.filter((row): row is Pending =>
      row && row.name === 'punch' && typeof row.expiresAt === 'number' && row.expiresAt > Date.now()
      && row.payload && typeof row.payload === 'object' && !('latitude' in row.payload) && !('longitude' in row.payload)
    ).map(row => ({ name: 'punch', expiresAt: row.expiresAt, payload: {
      companyId: row.payload.companyId, eventId: row.payload.eventId, type: row.payload.type,
      clientAt: row.payload.clientAt, consentVersion: row.payload.consentVersion,
    } })) : []
  } catch { return [] }
}
const formFields: Record<string, { command: string; fields: [string, string, string?][] }> = {
  Personas: { command: 'upsertPerson', fields: [['id', 'ID persona'], ['label', 'Nombre'], ['ownerUid', 'UID empleado'], ['validFrom', 'Vigente desde', 'date']] },
  Contratos: { command: 'upsertContract', fields: [['id', 'ID contrato'], ['personId', 'ID persona'], ['salaryCop', 'Salario COP', 'number'], ['transportCop', 'Transporte COP', 'number'], ['mode', 'Modo (QUINCENAL, MENSUAL, FIN_CONTRATO)'], ['validFrom', 'Vigente desde', 'date'], ['validTo', 'Vigente hasta', 'date']] },
  Horarios: { command: 'upsertSchedule', fields: [['id', 'ID horario'], ['contractId', 'ID contrato'], ['dailyMinutes', 'Minutos diarios', 'number'], ['weeklyMinutes', 'Minutos semanales', 'number'], ['validFrom', 'Vigente desde', 'date']] },
  Sedes: { command: 'upsertSite', fields: [['id', 'ID sede'], ['latitude', 'Latitud', 'number'], ['longitude', 'Longitud', 'number'], ['radiusMeters', 'Radio metros', 'number'], ['validFrom', 'Vigente desde', 'date']] },
  Proyectos: { command: 'upsertProject', fields: [['id', 'ID proyecto'], ['label', 'Nombre proyecto'], ['percent', 'Porcentaje', 'number'], ['validFrom', 'Vigente desde', 'date']] },
}

export default function Operations({ companyId, role, uid, command, read }: Props) {
  const [tab, setTab] = useState('Hoy')
  const [events, setEvents] = useState<EventType[]>([])
  const [consented, setConsented] = useState(false)
  const [policyChecked, setPolicyChecked] = useState(false)
  const [confirmExit, setConfirmExit] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [queue, setQueue] = useState<Pending[]>(() => storedQueue(companyId, uid))
  const [rows, setRows] = useState<RecordRow[]>([])
  const [selected, setSelected] = useState('')
  const [reason, setReason] = useState('')
  const [amount, setAmount] = useState('')
  const [csv, setCsv] = useState('')
  const [preview, setPreview] = useState<ReturnType<typeof previewImport> | null>(null)
  const [location, setLocation] = useState('Ubicación no verificable')
  const [brand, setBrand] = useState('')
  const [form, setForm] = useState<Record<string, string>>({})
  const [previewId, setPreviewId] = useState('')
  const [reportType, setReportType] = useState('attendance')
  const [assignment, setAssignment] = useState({ personId: '', projectId: '', percent: '', validFrom: '' })
  const [archive, setArchive] = useState({ id: '', validFrom: '', reason: '' })
  const isEmployee = role === 'Empleado'

  useEffect(() => {
    if (isEmployee) {
      read('consents').then(list => setConsented(list.some(row => row.ownerUid === uid))).catch(() => {})
      read('events').then(list => setEvents(list.map(row => row.type as EventType))).catch(() => {})
    }
  }, [companyId, uid, isEmployee, read])
  useEffect(() => {
    const area = ({ Excepciones: 'anomalies', Hoy: 'events', Liquidación: 'settlements', Pagos: 'payments', Decisiones: 'decisions', Marca: 'settings', Personas: 'people', Contratos: 'contracts', Horarios: 'schedules', Sedes: 'sites', Proyectos: 'projects', Cálculo: 'calculationRuns', Importación: 'imports' } as Record<string, string>)[tab] ?? 'operationalFacts'
    read(area).then(setRows).catch(() => setRows([]))
  }, [tab, read])
  useEffect(() => { localStorage.setItem(localKey(companyId, uid), JSON.stringify(queue)) }, [queue, companyId, uid])
  useEffect(() => {
    if (!isEmployee || !consented || !['ARRIVAL', 'LUNCH_IN', 'LUNCH_OUT'].includes(events.at(-1) ?? '') || !navigator.geolocation) {
      return
    }
    // PWA foreground only. No claim that a background watch survives suspension.
    const watcher = navigator.geolocation.watchPosition(
      () => setLocation('Dispositivo observado durante jornada; no prueba trabajo'),
      () => setLocation('Ubicación no verificable'),
      { enableHighAccuracy: false, maximumAge: 60000, timeout: 10000 },
    )
    return () => navigator.geolocation.clearWatch(watcher)
  }, [consented, events, isEmployee])
  const send = async (name: string, data: Record<string, unknown>) => {
    const payload: Record<string, unknown> = { companyId, eventId: crypto.randomUUID(), ...data }
    try {
      const result = await command(name, payload)
      setStatus(`Recibido por servidor: ${JSON.stringify(result).slice(0, 140)}`)
      return true
    } catch (error) {
      if (!navigator.onLine && name === 'punch') {
        const { companyId, eventId, type, clientAt, consentVersion } = payload
        setQueue(current => [...current, { name, payload: { companyId, eventId, type, clientAt, consentVersion }, expiresAt: Date.now() + TTL }])
        setStatus('Pendiente local; hora del dispositivo no verificada. Sincroniza explícitamente.')
      } else setStatus(error instanceof Error ? error.message : 'Comando rechazado')
      return false
    }
  }
  const punch = async (type: EventType) => {
    setBusy(true)
    const ok = await send('punch', { type, clientAt: new Date().toISOString(), consentVersion: 'demo-v1', offline: !navigator.onLine, locationState: location })
    if (ok) setEvents(current => [...current, type])
    setBusy(false)
    setConfirmExit(false)
  }
  const sync = async () => {
    setBusy(true)
    for (const item of queue.filter(item => item.expiresAt > Date.now())) {
      try { await command(item.name as string, { ...(item.payload as object), offline: true }); setQueue(current => current.filter(row => row !== item)) }
      catch { setStatus('Conflicto de sincronización; se conserva pendiente para revisión'); break }
    }
    setBusy(false)
  }
  const action = nextAction(events)
  const visible = isEmployee ? ['Hoy', 'Mi semana', 'Excepciones'] : role === 'Supervisor' ? ['Hoy', 'Mi semana', 'Excepciones'] : role === 'Gerencia' ? sections.filter(s => !['Importación', 'Liquidación'].includes(s)) : role === 'GH' ? sections.filter(s => s !== 'Marca') : ['Marca', 'Configuración']
  const csvDownload = async () => {
    const result = await command('report', { companyId, eventId: crypto.randomUUID(), type: reportType }) as { csv: string; sha256: string }
    const anchor = document.createElement('a')
    anchor.href = URL.createObjectURL(new Blob([result.csv], { type: 'text/csv;charset=utf-8' }))
    anchor.download = `reporte-${reportType}-${companyId}.csv`
    anchor.click()
    URL.revokeObjectURL(anchor.href)
    setStatus(`SHA-256 servidor: ${result.sha256}`)
  }

  return <section className="operations" aria-label="Operación local">
    <div className="notice" role="note">Operación local · {companyId} · {role}. Proyecciones no son valores contables ni asesoría jurídica. GPS del dispositivo no prueba trabajo.</div>
    <nav className="module-nav" aria-label="Módulos operativos">{visible.map(section => <button className={tab === section ? 'active' : ''} key={section} type="button" onClick={() => setTab(section)}>{section}</button>)}</nav>
    <h2>{tab}</h2>
    {status && <p role="status">{status}</p>}
    {isEmployee && tab === 'Hoy' && <div className="operation-card">
      {!consented && <><label><input type="checkbox" checked={policyChecked} onChange={event => setPolicyChecked(event.target.checked)} /> Acepto política ficticia demo-v1 para capturar ubicación solo durante bloques laborales</label><button type="button" disabled={!policyChecked || busy} onClick={async () => { if (await send('consent', { policyVersion: 'demo-v1' })) setConsented(true) }}>Confirmar consentimiento</button></>}
      <p>Estado: {events.at(-1) ?? 'Sin jornada'} · {location}</p>
      <button className="primary-action" type="button" disabled={!consented || busy} onClick={() => action === 'DEPARTURE' ? setConfirmExit(true) : punch(action)}>{labels[action]}</button>
      {confirmExit && <div role="dialog" aria-label="Confirmar salida final"><p>La salida final detiene la observación de ubicación. ¿Confirmas?</p><button type="button" onClick={() => punch('DEPARTURE')}>Confirmar salida definitiva</button><button type="button" onClick={() => setConfirmExit(false)}>Cancelar</button></div>}
      <p>Cola local: {queue.filter(item => item.expiresAt > Date.now()).length} pendiente(s). Solo IDs, tipo y horas; sin coordenadas. Expira a las 24 h. La hora oficial se asigna al recibir en servidor.</p><button type="button" disabled={busy || !queue.length} onClick={sync}>Sincronizar pendientes</button>
    </div>}
    {tab === 'Excepciones' && <div className="operation-card">
      <label>Filtro estado<select onChange={event => setSelected(event.target.value)}><option value="">Todos</option><option>Abierta</option><option>En revisión</option><option>Resuelta</option></select></label>
      <table><thead><tr><th>Id</th><th>Causa</th><th>Estado</th><th>Acción</th></tr></thead><tbody>{rows.filter(row => !selected || selected === row.state).map(row => <tr key={row.id}><td>{row.id}</td><td>{row.kind}</td><td>{row.state}</td><td><button type="button" onClick={() => setSelected(row.id)}>Revisar {row.id}</button></td></tr>)}</tbody></table>
      {rows.some(row => row.id === selected) && !isEmployee && <form onSubmit={async event => { event.preventDefault(); if (await send('resolve', { targetId: selected, reason, outcome: 'Resuelta' })) { setSelected(''); setReason('') } }}><label>Justificación<input value={reason} required onChange={event => setReason(event.target.value)} /></label><button type="submit">Resolver caso</button></form>}
      {isEmployee && <form onSubmit={async event => { event.preventDefault(); await send('correction', { targetId: selected, reason }) }}><label>ID evento para corrección<input value={selected} onChange={event => setSelected(event.target.value)} required /></label><label>Justificación<input value={reason} onChange={event => setReason(event.target.value)} required /></label><button type="submit">Proponer corrección</button></form>}
    </div>}
    {formFields[tab] && <form className="operation-card" onSubmit={async event => {
      event.preventDefault()
      const fields = formFields[tab].fields
      const data = Object.fromEntries(fields.map(([key, , type]) => [key, type === 'number' ? Number(form[key]) : form[key]]))
      if (await send(formFields[tab].command, data)) { setForm({}); read(tab === 'Personas' ? 'people' : tab === 'Contratos' ? 'contracts' : tab === 'Horarios' ? 'schedules' : tab === 'Sedes' ? 'sites' : 'projects').then(setRows) }
    }}>{formFields[tab].fields.map(([key, label, type]) => <label key={key}>{label}<input required type={type ?? 'text'} step={type === 'number' ? 'any' : undefined} value={form[key] ?? ''} onChange={event => setForm(current => ({ ...current, [key]: event.target.value }))} /></label>)}<button type="submit">Guardar {tab === 'Personas' ? 'persona' : tab === 'Contratos' ? 'contrato' : tab === 'Horarios' ? 'horario' : tab === 'Sedes' ? 'sede' : 'proyecto'}</button><ul>{rows.map(row => <li key={row.id}>{String(row.entityId ?? row.id)} · versión {row.id}</li>)}</ul></form>}
    {formFields[tab] && <form className="operation-card" onSubmit={async event => { event.preventDefault(); await send('archiveEntity', { area: ({ Personas: 'people', Contratos: 'contracts', Horarios: 'schedules', Sedes: 'sites', Proyectos: 'projects' } as Record<string, string>)[tab], ...archive }) }}><h3>Archivar sin borrar historial</h3><label>ID a archivar<input required value={archive.id} onChange={event => setArchive(current => ({ ...current, id: event.target.value }))} /></label><label>Archivado desde<input required type="date" value={archive.validFrom} onChange={event => setArchive(current => ({ ...current, validFrom: event.target.value }))} /></label><label>Justificación<input required value={archive.reason} onChange={event => setArchive(current => ({ ...current, reason: event.target.value }))} /></label><button type="submit">Archivar versión</button></form>}
    {tab === 'Proyectos' && <form className="operation-card" onSubmit={async event => { event.preventDefault(); await send('assignProject', { ...assignment, percent: Number(assignment.percent) }) }}><h3>Asignar costo por persona</h3>{(['personId', 'projectId', 'percent', 'validFrom'] as const).map(key => <label key={key}>{({ personId: 'ID persona', projectId: 'ID proyecto', percent: 'Porcentaje asignado', validFrom: 'Asignación desde' })[key]}<input required type={key === 'percent' ? 'number' : key === 'validFrom' ? 'date' : 'text'} value={assignment[key]} onChange={event => setAssignment(current => ({ ...current, [key]: event.target.value }))} /></label>)}<button type="submit">Guardar asignación</button></form>}
    {tab === 'Importación' && <div className="operation-card"><p>CSV personId,amountCop o JSON de objetos anónimos (IDs anon-*). No Excel/PDF.</p><label>CSV o JSON anónimo<textarea value={csv} onChange={event => setCsv(event.target.value)} /></label><button type="button" onClick={() => { try { setPreview(previewImport(csv)) } catch (error) { setStatus(String(error)) } }}>Previsualizar</button>{preview && <><p>{preview.rows.length} filas válidas; {preview.errors.length} errores: {preview.errors.map(e => e.row).join(', ')}</p><button type="button" disabled={!!preview.errors.length} onClick={async () => { const id = crypto.randomUUID(); if (await send('import', { eventId: id, rows: preview.rows })) setPreviewId(id) }}>Guardar preview en servidor</button></>}<label>ID preview guardado<input value={previewId} onChange={event => setPreviewId(event.target.value)} /></label><button type="button" disabled={!previewId} onClick={() => send('confirmImport', { targetId: previewId })}>Confirmar preview</button></div>}
    {tab === 'Decisiones' && <form className="operation-card" onSubmit={async event => { event.preventDefault(); await send('extras', { targetId: selected, approvedMinutes: Number(amount), reason }) }}><p>Extras propuestas requieren decisión humana; no autoaprobación.</p><label>ID del cálculo<input required value={selected} onChange={event => setSelected(event.target.value)} /></label><label>Minutos aprobados<input type="number" min="0" required value={amount} onChange={event => setAmount(event.target.value)} /></label><label>Motivo<input required value={reason} onChange={event => setReason(event.target.value)} /></label><button type="submit">Decidir extras</button></form>}
    {tab === 'Pagos' && <form className="operation-card" onSubmit={async event => { event.preventDefault(); await send('payment', { obligationId: selected, amountCop: Number(amount) }) }}><p>Pago documentado; no transferencia bancaria.</p><label>ID obligación<input required value={selected} onChange={event => setSelected(event.target.value)} /></label><label>COP pagados<input required type="number" min="0" value={amount} onChange={event => setAmount(event.target.value)} /></label><button type="submit">Registrar pago</button></form>}
    {tab === 'Cálculo' && <div className="operation-card"><label>ID contrato<input value={selected} onChange={event => setSelected(event.target.value)} /></label><button type="button" disabled={!selected} onClick={() => send('calculateRun', { contractId: selected })}>Calcular jornada</button><ul>{rows.map(row => <li key={row.id}>{row.id} · {String(row.registeredMinutes)} min · COP {String(row.amountCop)}</li>)}</ul></div>}
    {tab === 'Liquidación' && <div className="operation-card"><p>PROYECCIÓN · requiere validación jurídica. Prima proporcional aun para contrato breve. Aprobada no se edita; una reversión crea versión nueva.</p><label>ID contrato<input value={selected} onChange={event => setSelected(event.target.value)} /></label><button type="button" onClick={() => send('draft', { contractId: selected })}>Generar borrador</button><label>ID borrador<input value={reason} onChange={event => setReason(event.target.value)} /></label><button type="button" onClick={() => send('approve', { contractId: selected, targetId: reason })}>Aprobar versión (otro actor)</button><label>Justificación de reversión<input value={amount} onChange={event => setAmount(event.target.value)} /></label><button type="button" disabled={!amount} onClick={() => send('reverse', { contractId: selected, reason: amount })}>Nueva versión de reversión</button><ul>{rows.map(row => <li key={row.id}>{row.id} · {row.state} · {JSON.stringify(row.concepts)}</li>)}</ul></div>}
    {tab === 'Marca' && <form className="operation-card" onSubmit={async event => { event.preventDefault(); await send('brand', { key: 'brand', value: { name: brand }, validFrom: new Date().toISOString() }) }}><label>Nombre de marca<input value={brand} onChange={event => setBrand(event.target.value)} required /></label><button type="submit">Guardar marca en tenant</button></form>}
    {tab === 'Configuración' && <form className="operation-card" onSubmit={async event => { event.preventDefault(); await send('config', { key: selected, value: { label: reason }, validFrom: new Date().toISOString() }) }}><label>Clave de configuración<input value={selected} onChange={event => setSelected(event.target.value)} required /></label><label>Valor<input value={reason} onChange={event => setReason(event.target.value)} required /></label><button type="submit">Publicar versión</button></form>}
    {tab === 'Reportes' && <div className="operation-card"><p>CSV generado en servidor con hash SHA-256. PDF fuera de alcance.</p><label>Tipo de reporte<select value={reportType} onChange={event => setReportType(event.target.value)}><option value="attendance">Asistencia</option><option value="extras">Extras y saldos</option><option value="projectCosts">Costos por proyecto</option><option value="evidence">Evidencia</option></select></label><button type="button" onClick={() => void csvDownload()}>Descargar CSV</button></div>}
    {tab === 'Mi semana' && <div className="operation-card"><p>Eventos registrados; sin registros no se infiere ausencia.</p><ul>{rows.map(row => <li key={row.id}>{row.id}</li>)}</ul></div>}
  </section>
}
