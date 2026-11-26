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

export default function Operations({ companyId, role, uid, command, read }: Props) {
  const [tab, setTab] = useState('Hoy')
  const [events, setEvents] = useState<EventType[]>([])
  const [consented, setConsented] = useState(false)
  const [policyChecked, setPolicyChecked] = useState(false)
  const [confirmExit, setConfirmExit] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [queue, setQueue] = useState<Record<string, unknown>[]>(() => {
    try { return JSON.parse(localStorage.getItem(localKey(companyId, uid)) ?? '[]') } catch { return [] }
  })
  const [rows, setRows] = useState<RecordRow[]>([])
  const [selected, setSelected] = useState('')
  const [reason, setReason] = useState('')
  const [amount, setAmount] = useState('')
  const [csv, setCsv] = useState('')
  const [preview, setPreview] = useState<ReturnType<typeof previewImport> | null>(null)
  const [location, setLocation] = useState('Ubicación no verificable')
  const [brand, setBrand] = useState('')
  const isEmployee = role === 'Empleado'

  useEffect(() => {
    if (isEmployee) {
      read('consents').then(list => setConsented(list.some(row => row.ownerUid === uid))).catch(() => {})
      read('events').then(list => setEvents(list.map(row => row.type as EventType))).catch(() => {})
    }
  }, [companyId, uid, isEmployee, read])
  useEffect(() => {
    const area = tab === 'Excepciones' ? 'anomalies' : tab === 'Hoy' ? 'events' : tab === 'Liquidación' ? 'settlements' : tab === 'Pagos' ? 'payments' : tab === 'Decisiones' ? 'decisions' : tab === 'Marca' ? 'settings' : 'operationalFacts'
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
    const payload = { companyId, eventId: crypto.randomUUID(), ...data }
    try {
      const result = await command(name, payload)
      setStatus(`Recibido por servidor: ${JSON.stringify(result).slice(0, 140)}`)
      return true
    } catch (error) {
      if (!navigator.onLine) {
        setQueue(current => [...current, { name, payload }])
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
    for (const item of queue) {
      try { await command(item.name as string, { ...(item.payload as object), offline: true }); setQueue(current => current.filter(row => row !== item)) }
      catch { setStatus('Conflicto de sincronización; se conserva pendiente para revisión'); break }
    }
    setBusy(false)
  }
  const action = nextAction(events)
  const visible = isEmployee ? ['Hoy', 'Mi semana', 'Excepciones'] : role === 'Supervisor' ? ['Hoy', 'Mi semana', 'Excepciones', 'Horarios', 'Proyectos', 'Reportes'] : role === 'Gerencia' ? sections.filter(s => !['Importación', 'Liquidación'].includes(s)) : role === 'GH' ? sections.filter(s => s !== 'Marca') : ['Marca', 'Configuración']
  const csvDownload = () => {
    const heading = 'id,estado,persona\n'
    const content = heading + rows.map(row => [row.id, row.state ?? '', row.ownerUid ?? ''].map(value => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\n')
    const anchor = document.createElement('a')
    anchor.href = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
    anchor.download = `reporte-${tab.toLowerCase()}-${companyId}.csv`
    anchor.click()
    URL.revokeObjectURL(anchor.href)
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
      <p>Cola local: {queue.length} pendiente(s). La hora oficial se asigna al recibir en servidor.</p><button type="button" disabled={busy || !queue.length} onClick={sync}>Sincronizar pendientes</button>
    </div>}
    {tab === 'Excepciones' && <div className="operation-card">
      <label>Filtro estado<select onChange={event => setSelected(event.target.value)}><option value="">Todos</option><option>Abierta</option><option>En revisión</option><option>Resuelta</option></select></label>
      <table><thead><tr><th>Id</th><th>Causa</th><th>Estado</th><th>Acción</th></tr></thead><tbody>{rows.filter(row => !selected || selected === row.state).map(row => <tr key={row.id}><td>{row.id}</td><td>{row.kind}</td><td>{row.state}</td><td><button type="button" onClick={() => setSelected(row.id)}>Revisar {row.id}</button></td></tr>)}</tbody></table>
      {rows.some(row => row.id === selected) && !isEmployee && <form onSubmit={async event => { event.preventDefault(); if (await send('resolve', { targetId: selected, reason, outcome: 'Resuelta' })) { setSelected(''); setReason('') } }}><label>Justificación<input value={reason} required onChange={event => setReason(event.target.value)} /></label><button type="submit">Resolver caso</button></form>}
      {isEmployee && <form onSubmit={async event => { event.preventDefault(); await send('correction', { targetId: selected, reason }) }}><label>ID evento para corrección<input value={selected} onChange={event => setSelected(event.target.value)} required /></label><label>Justificación<input value={reason} onChange={event => setReason(event.target.value)} required /></label><button type="submit">Proponer corrección</button></form>}
    </div>}
    {tab === 'Importación' && <div className="operation-card"><p>Solo CSV anónimo: personId,amountCop (IDs anon-*). No Excel/PDF.</p><label>CSV anónimo<textarea value={csv} onChange={event => setCsv(event.target.value)} /></label><button type="button" onClick={() => { try { setPreview(previewImport(csv)) } catch (error) { setStatus(String(error)) } }}>Previsualizar</button>{preview && <><p>{preview.rows.length} filas válidas; {preview.errors.length} errores: {preview.errors.map(e => e.row).join(', ')}</p><button type="button" disabled={!!preview.errors.length} onClick={() => send('import', { rows: preview.rows })}>Guardar preview en servidor</button></>}</div>}
    {tab === 'Decisiones' && <form className="operation-card" onSubmit={async event => { event.preventDefault(); await send('extras', { targetId: selected, approvedMinutes: Number(amount), reason }) }}><p>Extras propuestas requieren decisión humana; no autoaprobación.</p><label>ID del cálculo<input required value={selected} onChange={event => setSelected(event.target.value)} /></label><label>Minutos aprobados<input type="number" min="0" required value={amount} onChange={event => setAmount(event.target.value)} /></label><label>Motivo<input required value={reason} onChange={event => setReason(event.target.value)} /></label><button type="submit">Decidir extras</button></form>}
    {tab === 'Pagos' && <form className="operation-card" onSubmit={async event => { event.preventDefault(); await send('payment', { obligationId: selected, amountCop: Number(amount) }) }}><p>Pago documentado; no transferencia bancaria.</p><label>ID obligación<input required value={selected} onChange={event => setSelected(event.target.value)} /></label><label>COP pagados<input required type="number" min="0" value={amount} onChange={event => setAmount(event.target.value)} /></label><button type="submit">Registrar pago</button></form>}
    {tab === 'Liquidación' && <div className="operation-card"><p>PROYECCIÓN · requiere validación jurídica. Prima proporcional aun para contrato breve. Aprobada no se edita; una reversión crea versión nueva.</p><label>ID contrato<input value={selected} onChange={event => setSelected(event.target.value)} /></label><button type="button" onClick={() => send('draft', { contractId: selected, concepts: {} })}>Generar borrador</button><label>ID borrador<input value={reason} onChange={event => setReason(event.target.value)} /></label><button type="button" onClick={() => send('approve', { contractId: selected, targetId: reason })}>Aprobar versión</button><button type="button" onClick={() => send('reverse', { contractId: selected, reason: 'Revisión posterior' })}>Nueva versión de reversión</button></div>}
    {tab === 'Marca' && <form className="operation-card" onSubmit={async event => { event.preventDefault(); await send('brand', { key: 'brand', value: { name: brand }, validFrom: new Date().toISOString() }) }}><label>Nombre de marca<input value={brand} onChange={event => setBrand(event.target.value)} required /></label><button type="submit">Guardar marca en tenant</button></form>}
    {tab === 'Configuración' && <form className="operation-card" onSubmit={async event => { event.preventDefault(); await send('config', { key: selected, value: { label: reason }, validFrom: new Date().toISOString() }) }}><label>Clave de configuración<input value={selected} onChange={event => setSelected(event.target.value)} required /></label><label>Valor<input value={reason} onChange={event => setReason(event.target.value)} required /></label><button type="submit">Publicar versión</button></form>}
    {tab === 'Reportes' && <div className="operation-card"><p>CSV local con alcance del tenant y rol. PDF real: pendiente.</p><button type="button" onClick={csvDownload}>Descargar CSV de vista</button></div>}
    {!['Hoy', 'Excepciones', 'Decisiones', 'Pagos', 'Liquidación', 'Importación', 'Marca', 'Configuración', 'Reportes'].includes(tab) && <div className="operation-card"><p>Datos autorizados por rol. Sin registros: no se infiere ausencia.</p><table><thead><tr><th>ID</th><th>Estado</th></tr></thead><tbody>{rows.map(row => <tr key={row.id}><td>{row.id}</td><td>{row.state ?? 'Registrado'}</td></tr>)}</tbody></table></div>}
  </section>
}
