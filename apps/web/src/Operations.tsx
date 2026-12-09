import { useEffect, useState } from 'react'
import { nextAction, previewImport, type EventType } from './domain'
import PilotCase, { attachJonathanComparison, duration, money, type Pilot } from './PilotCase'
import Profiles from './Profiles'
import Rules from './Rules'
import PayrollWorkspace from './PayrollWorkspace'
import { commandRoles } from '../../../shared/access.mjs'

type RecordRow = { id: string; kind?: string; state?: string; ownerUid?: string; [key: string]: unknown }
type Props = {
  companyId: string; role: string; uid: string; isPlatformAdmin?: boolean
  command: (name: string, payload: Record<string, unknown>) => Promise<unknown>
  read: (area: string) => Promise<RecordRow[]>
  platform?: (name: string, payload: Record<string, unknown>) => Promise<unknown>
  onSwitchCompany?: (companyId: string) => Promise<void>
  allowedAreas?: string[]; allowedCommands?: string[]
  onBrandChange?: (value: { name: string; mark?: string; primary?: string; accent?: string }) => void
}
const labels: Record<EventType, string> = { ARRIVAL: 'Llegué', LUNCH_OUT: 'Salí a almuerzo', LUNCH_IN: 'Regresé de almuerzo', DEPARTURE: 'Terminar jornada' }
const sectionLabel = (section: string) => section === 'Configuración' ? 'Reglas y configuración' : section
const sections = ['Hoy', 'Mi semana', 'Personas', 'Contratos', 'Horarios', 'Sedes', 'Proyectos', 'Excepciones', 'Ausencias', 'Decisiones', 'Cálculo', 'Pagos', 'Reportes', 'Importación', 'Liquidación', 'Marca', 'Configuración']
const sectionArea: Record<string, string> = { Hoy: 'events', 'Mi semana': 'events', 'Mi pago': 'obligations', Expediente: 'pilotCases', Personas: 'people', Contratos: 'contracts', Horarios: 'schedules', Sedes: 'sites', Proyectos: 'projects', Excepciones: 'anomalies', Decisiones: 'decisions', Cálculo: 'calculationRuns', Pagos: 'payments', Reportes: 'events', Importación: 'imports', Liquidación: 'settlements', Marca: 'settings', Configuración: 'versions', Perfiles: 'roleProfiles' }
const localKey = (company: string, uid: string) => `factory-pending:${company}:${uid}`
sectionArea.Ausencias = 'medical'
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

export default function Operations({ companyId, role, uid, isPlatformAdmin, command, read, platform, onSwitchCompany, allowedAreas, allowedCommands, onBrandChange }: Props) {
  if (['GH', 'Gerencia', 'Superadministrador'].includes(role)) return <PayrollWorkspace companyId={companyId} role={role} uid={uid} isPlatformAdmin={isPlatformAdmin} command={command} read={read} platform={platform} onSwitchCompany={onSwitchCompany} allowedAreas={allowedAreas} allowedCommands={allowedCommands} onBrandChange={onBrandChange} />
  return <LegacyOperations companyId={companyId} role={role} uid={uid} command={command} read={read} allowedAreas={allowedAreas} allowedCommands={allowedCommands} onBrandChange={onBrandChange} />
}

export function LegacyOperations({ companyId, role, uid, command, read, allowedAreas, allowedCommands, onBrandChange }: Props) {
  const [tab, setTab] = useState(role === 'Empleado' ? 'Hoy' : role === 'Abogado' ? 'Configuración' : 'Resumen')
  const [menuOpen, setMenuOpen] = useState(false)
  const [events, setEvents] = useState<EventType[]>([])
  const [consented, setConsented] = useState(false)
  const [policyChecked, setPolicyChecked] = useState(false)
  const [confirmExit, setConfirmExit] = useState(false)
  const [confirmAction, setConfirmAction] = useState<EventType | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [queue, setQueue] = useState<Pending[]>(() => storedQueue(companyId, uid))
  const [rows, setRows] = useState<RecordRow[]>([])
  const [pilot, setPilot] = useState<Pilot | null>(null)
  const [pilots, setPilots] = useState<Pilot[]>([])
  const [documents, setDocuments] = useState<RecordRow[]>([])
  const [entities, setEntities] = useState<Record<string, RecordRow[]>>({})
  const [accounts, setAccounts] = useState<RecordRow[]>([])
  const [refresh, setRefresh] = useState(0)
  const [selected, setSelected] = useState('')
  const [reason, setReason] = useState('')
  const [amount, setAmount] = useState('')
  const [csv, setCsv] = useState('')
  const [preview, setPreview] = useState<ReturnType<typeof previewImport> | null>(null)
  const [location, setLocation] = useState('Ubicación no verificable')
  const [brand, setBrand] = useState('')
  const [appearance, setAppearance] = useState({ mark: 'N', primary: '#175f60', accent: '#bd743d' })
  const [form, setForm] = useState<Record<string, string>>({})
  const [previewId, setPreviewId] = useState('')
  const [reportType, setReportType] = useState('attendance')
  const [assignment, setAssignment] = useState({ personId: '', projectId: '', percent: '', validFrom: '' })
  const [archive, setArchive] = useState({ id: '', validFrom: '', reason: '' })
  const [absence, setAbsence] = useState({ kind: 'Incapacidad', validFrom: '', validTo: '', reason: '', ownerUid: '' })
  const isEmployee = role === 'Empleado'
  const isAdmin = role === 'Superadministrador'
  const [inventory, setInventory] = useState<{ area: string; count: number }[]>([])
  const canRun = (name: string) => Boolean(commandRoles[name]?.includes(role) && (!allowedCommands || allowedCommands.includes(name)))

  useEffect(() => {
    if (!['GH', 'Gerencia', 'Superadministrador'].includes(role) || (allowedCommands && !allowedCommands.includes('listAccounts'))) return
    let active = true
    command('listAccounts', { companyId, eventId: crypto.randomUUID() }).then(result => { if (active && Array.isArray(result)) setAccounts(result) }).catch(() => { if (active) setStatus('No se pudo cargar la lista de cuentas.') })
    return () => { active = false }
  }, [command, companyId, role, allowedCommands])

  const optionsFor = (key: string): RecordRow[] | null => {
    if (key === 'ownerUid') return accounts
    const area = ({ personId: 'people', contractId: 'contracts', projectId: 'projects', obligationId: 'obligations' } as Record<string, string>)[key]
    if (!area) return null
    const latest = new Map<string, RecordRow>()
    for (const row of entities[area] ?? []) {
      const id = String(row.entityId ?? row.id)
      if (!latest.has(id) || String(row.validFrom) > String(latest.get(id)?.validFrom)) latest.set(id, row)
    }
    return [...latest].map(([id, row]) => ({ ...row, id }))
  }
  const entityLabel = (row: RecordRow) => String(row.label ?? (entities.people ?? []).find(person => person.entityId === row.personId)?.label ?? row.entityId ?? row.id)
  const choose = (label: string, options: RecordRow[], value: string, update: (value: string) => void) => <label>{label}<select required value={value} onChange={event => update(event.target.value)}><option value="">Selecciona una opción</option>{options.map(row => <option key={row.id} value={row.id}>{entityLabel(row)}{row.amountCop !== undefined ? ` · ${money(Number(row.amountCop))}` : ''}</option>)}</select></label>

  useEffect(() => {
    let active = true
    const areas = role === 'Abogado' ? [] : ['pilotCases', 'people', 'contracts', 'schedules', 'projects', 'obligations', 'payments', 'calculationRuns', 'anomalies', 'events', ...(['GH', 'Superadministrador'].includes(role) ? ['pilotDocuments'] : [])]
    Promise.all(areas.filter(area => !allowedAreas || allowedAreas.includes(area)).map(async area => {
      // Account scope is also enforced by Firestore rules and localRead's owner query.
      if (isEmployee && !['pilotCases', 'people', 'contracts', 'obligations', 'payments', 'events'].includes(area)) return [area, []] as const
      try { return [area, await read(area)] as const }
      catch { if (active) setStatus(`No se pudo consultar ${area}. Las demás colecciones siguen disponibles.`); return [area, []] as const }
    })).then(entries => {
      if (!active) return
      const loaded = Object.fromEntries(entries)
      setEntities(loaded)
      const available = attachJonathanComparison((loaded.pilotCases ?? []) as unknown as Pilot[])
      setPilots(available)
      setPilot(current => available.find(item => item.id === current?.id) ?? available[0] ?? null)
      setDocuments(loaded.pilotDocuments ?? [])
    }).catch(() => { if (active) setStatus('No se pudo cargar el resumen. Vuelve a abrir el módulo para reintentar.') })
    return () => { active = false }
  }, [read, isEmployee, role, allowedAreas, refresh])

  useEffect(() => {
    if (isEmployee) {
      read('consents').then(list => setConsented(list.some(row => row.ownerUid === uid))).catch(() => {})
      read('events').then(list => setEvents(list.sort((a, b) => String(a.receivedAt).localeCompare(String(b.receivedAt))).filter(row => !row.exceptional || row.type === 'DEPARTURE').map(row => row.type as EventType))).catch(() => {})
    }
  }, [companyId, uid, isEmployee, read])
  useEffect(() => {
    const area = sectionArea[tab]
    if (!area || (allowedAreas && !allowedAreas.includes(area))) return
    let active = true
    read(area).then(list => { if (active) setRows(list) }).catch(() => { if (active) { setRows([]); setStatus('No se pudo cargar este módulo. Comprueba tu conexión y permisos.') } })
    return () => { active = false }
  }, [tab, read, allowedAreas, refresh])
  useEffect(() => { localStorage.setItem(localKey(companyId, uid), JSON.stringify(queue)) }, [queue, companyId, uid])
  useEffect(() => {
    if (!isEmployee || !consented || !['ARRIVAL', 'LUNCH_IN'].includes(events.at(-1) ?? '') || !navigator.geolocation) {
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
    if (allowedCommands && !allowedCommands.includes(name)) { setStatus('Tu perfil permite consultar este módulo, pero no realizar esta acción.'); return false }
    const payload: Record<string, unknown> = { companyId, eventId: crypto.randomUUID(), ...data }
    try {
      const result = await command(name, payload)
      const exceptional = Boolean(result && typeof result === 'object' && 'exceptional' in result && result.exceptional)
      setStatus(name === 'punch' ? exceptional ? 'Marcación conservada para revisión. El estado de tu jornada no cambió.' : 'Marcación registrada.' : 'Cambios guardados correctamente.')
      if (name === 'punch' && !exceptional) setEvents(current => [...current, data.type as EventType])
      if (name === 'brand') onBrandChange?.(data.value as { name: string })
      setRefresh(value => value + 1)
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
    void ok
    setBusy(false)
    setConfirmExit(false)
    setConfirmAction(null)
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
  const visible = (isAdmin ? ['Resumen', 'Expediente', ...sections.filter(s => !['Hoy', 'Mi semana'].includes(s)), 'Perfiles', 'Auditoría de datos'] : role === 'Abogado' ? ['Configuración'] : isEmployee ? ['Hoy', 'Mi semana', 'Mi pago', 'Excepciones', 'Ausencias', 'Expediente'] : role === 'Supervisor' ? ['Hoy', 'Mi semana', 'Excepciones'] : role === 'Gerencia' ? ['Resumen', 'Expediente', ...sections.filter(s => !['Hoy', 'Mi semana', 'Ausencias', 'Importación', 'Liquidación'].includes(s)), 'Perfiles'] : role === 'GH' ? ['Resumen', 'Expediente', ...sections.filter(s => !['Hoy', 'Mi semana', 'Marca'].includes(s))] : []).filter(section => section === 'Resumen' || !allowedAreas || allowedAreas.includes(sectionArea[section]))
  const groups = isEmployee ? [{ title: 'MI ESPACIO', items: visible }] : [
    { title: 'PRINCIPAL', items: ['Resumen', 'Expediente', 'Excepciones', 'Ausencias', 'Decisiones', 'Reportes'] },
    { title: 'EQUIPO Y PLANIFICACIÓN', items: ['Personas', 'Contratos', 'Horarios', 'Sedes', 'Proyectos'] },
    { title: 'HORAS Y PAGOS', items: ['Cálculo', 'Pagos', 'Liquidación', 'Hoy', 'Mi semana'] },
    { title: 'ADMINISTRACIÓN', items: ['Importación', 'Marca', 'Configuración', 'Perfiles', 'Auditoría de datos'] },
  ]
  const navigate = (section: string) => { setTab(section); setMenuOpen(false); setRows([]); setSelected(''); setReason(''); setAmount(''); setStatus(''); setForm({}) }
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
    <button className="mobile-menu-toggle" type="button" aria-expanded={menuOpen} aria-controls="operation-menu" onClick={() => setMenuOpen(value => !value)}><span>{tab === 'Excepciones' && isEmployee ? 'Mis solicitudes' : sectionLabel(tab)}</span><span>{menuOpen ? 'Cerrar menú ↑' : 'Cambiar módulo ↓'}</span></button>
    <nav id="operation-menu" className={`module-nav ${menuOpen ? "is-open" : ""}`} aria-label="Módulos operativos">{groups.map(group => group.items.some(section => visible.includes(section)) && <div className="nav-group" key={group.title}><span>{group.title}</span>{group.items.filter(section => visible.includes(section)).map(section => <button className={tab === section ? 'active' : ''} aria-current={tab === section ? 'page' : undefined} key={section} type="button" onClick={() => navigate(section)}>{isEmployee && section === 'Excepciones' ? 'Mis solicitudes' : section === 'Expediente' ? (isEmployee ? 'Mi expediente' : 'Expediente') : sectionLabel(section)}</button>)}</div>)}<div className="sidebar-caption">{role === 'GH' ? 'Gestión Humana' : role}<small>Espacio de {companyId}</small></div></nav>
    <div className="operation-content">
    {tab !== 'Expediente' && <header className="page-heading"><div><span className="eyebrow">{role === 'GH' ? 'GESTIÓN HUMANA' : role.toUpperCase()}</span><h1>{isEmployee && tab === 'Hoy' ? 'Mi jornada' : isEmployee && tab === 'Excepciones' ? 'Mis solicitudes' : sectionLabel(tab)}</h1><p>{tab === 'Hoy' ? 'Registra lo que ocurre en tu día.' : tab === 'Resumen' ? 'Lo que necesitas atender, a primera vista.' : 'Consulta la información y abre el detalle que necesitas.'}</p></div><span className="badge">{new Intl.DateTimeFormat('es-CO', { dateStyle: 'long' }).format(new Date())}</span></header>}
    {status && <p className="alert" role="status">{status}</p>}
    {['Pagos', 'Decisiones'].includes(tab) && <section className="surface"><h2>{tab === 'Pagos' ? 'Pagos registrados' : 'Decisiones registradas'}</h2><p>{rows.length} registro{rows.length === 1 ? '' : 's'} conservado{rows.length === 1 ? '' : 's'} en esta empresa.</p>{rows.map(row => <article key={row.id} className="context-note"><strong>{tab === 'Pagos' ? row.amountCop === null || row.amountCop === undefined ? 'Importe sin documentar' : money(Number(row.amountCop)) : String(row.outcome ?? 'Decisión de extras documentada')}</strong>{row.approvedMinutes !== undefined && <p>Minutos aprobados: {String(row.approvedMinutes)}</p>}<p>{String(row.reason ?? (tab === 'Pagos' ? 'Pago documentado en la plataforma' : 'Motivo no registrado'))}</p><p className="muted">{Number.isFinite(Date.parse(String(row.at ?? row.decidedAt ?? ''))) ? new Date(String(row.at ?? row.decidedAt)).toLocaleString('es-CO') : 'Fecha no registrada'}</p><details><summary>Referencia del registro</summary><p>{row.id}{row.obligationId ? ` · Obligación: ${String(row.obligationId)}` : ''}</p></details></article>)}{!rows.length && <p>No hay registros disponibles para este perfil.</p>}</section>}
    {tab === 'Cálculo' && <p className="alert" role="alert">Revisión de cálculo pendiente: una semana sin exceso puede aparecer completamente como extra. Verifica el resultado contra el horario antes de usarlo para confirmar un pago.</p>}
    {tab === 'Auditoría de datos' && isAdmin && <section className="surface"><h2>Datos de esta empresa</h2><p>Los expedientes importados se consultan en Expediente. Marcaciones muestra únicamente eventos registrados en la app. Las versiones y punteros internos no son personas duplicadas.</p><button type="button" onClick={async () => { try { setInventory(await command('dataInventory', { companyId, eventId: crypto.randomUUID() }) as { area: string; count: number }[]) } catch (error) { setStatus(error instanceof Error ? error.message : 'No se pudo consultar el inventario.') } }}>Actualizar inventario</button><div className="table-scroll"><table><thead><tr><th>Colección</th><th>Registros</th></tr></thead><tbody>{inventory.map(row => <tr key={row.area}><td>{row.area}</td><td>{row.count}</td></tr>)}</tbody></table></div></section>}
    {tab === 'Resumen' && <><div className="stat-grid"><article><span>Personas registradas</span><strong>{new Set((entities.people ?? []).map(row => row.entityId ?? row.id)).size}</strong><small>Con información disponible</small></article><article><span>Casos abiertos</span><strong>{(entities.anomalies ?? []).filter(row => row.state === 'Abierta').length}</strong><button type="button" className="text-button" onClick={() => navigate('Excepciones')}>Revisar novedades →</button></article><article><span>Corridas de horas</span><strong>{entities.calculationRuns?.length ?? 0}</strong><button type="button" className="text-button" onClick={() => navigate('Cálculo')}>Consultar cálculos →</button></article></div>{pilot && <section className="surface pilot-summary"><div><span className="eyebrow">CASO PARA REVISIÓN</span><h2>{pilot.name}</h2><p>Marcaciones del archivo original, diferencias por fecha y fuentes consultables.</p></div><button className="primary-action" type="button" onClick={() => navigate('Expediente')}>Abrir expediente</button></section>}<section className="surface"><h3>Tu trabajo de hoy</h3><div className="quick-actions"><button type="button" onClick={() => navigate('Excepciones')}>Revisar novedades de asistencia</button><button type="button" onClick={() => navigate('Reportes')}>Consultar y descargar reportes</button>{role === 'GH' && <button type="button" onClick={() => navigate('Personas')}>Gestionar personas y contratos</button>}</div></section></>}
    {tab === 'Expediente' && (pilot ? <><div className="toolbar case-selector"><label>Persona del expediente<select value={pilot.id} onChange={event => setPilot(pilots.find(item => item.id === event.target.value) ?? pilot)}>{pilots.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label><span className="badge">{pilots.length} expediente{pilots.length === 1 ? '' : 's'} privado{pilots.length === 1 ? '' : 's'}</span></div><PilotCase userId={uid} data={pilot} role={role} documents={documents} save={send} /></> : <div className="empty-state"><h2>No hay un expediente cargado</h2><p>La importación local se realiza al iniciar la app cuando están disponibles los archivos privados.</p></div>)}
    {tab === 'Mi pago' && <section className="surface"><h2>Mis horas y mi pago</h2><p>Consulta importes documentados y distingue lo pendiente de confirmar.</p><div className="stat-grid compact"><article><span>Salario mensual documentado</span><strong>{money(pilot?.payroll.salaryCop ?? null)}</strong></article><article><span>Importe proyectado de extras</span><strong>{entities.obligations?.length ? money(entities.obligations.reduce((total, row) => total + Number(row.amountCop ?? 0), 0)) : 'Pendiente de cálculo'}</strong></article><article><span>Pagos documentados</span><strong>{entities.payments?.length ? money(entities.payments.reduce((total, row) => total + Number(row.amountCop ?? 0), 0)) : 'Sin comprobantes'}</strong></article></div><p className="context-note">Sin información de nómina confirmada</p><p>El neto requiere salario vigente, conceptos, deducciones y pagos conciliados. El expediente permite revisar las horas que alimentan esa revisión.</p><button type="button" onClick={() => navigate('Expediente')}>Consultar mis horas y diferencias</button></section>}
    {tab === 'Perfiles' && ['Gerencia', 'Superadministrador'].includes(role) && <Profiles companyId={companyId} role={role} command={command} read={read} />}
    {tab === 'Ausencias' && <><form className="operation-card" onSubmit={async event => { event.preventDefault(); if (await send('absence', { ...absence, ownerUid: isEmployee ? uid : absence.ownerUid })) setAbsence({ kind: 'Incapacidad', validFrom: '', validTo: '', reason: '', ownerUid: '' }) }}><h3>Informar una novedad</h3><p>Registra el período y una referencia del soporte, sin incluir diagnósticos. Gestión Humana revisará la solicitud.</p>{!isEmployee && <label>Cuenta del empleado<select value={absence.ownerUid} required onChange={event => setAbsence(current => ({ ...current, ownerUid: event.target.value }))}><option value="">Selecciona una cuenta</option>{accounts.map(account => <option key={account.id} value={account.id}>{entityLabel(account)}</option>)}</select></label>}<label>Tipo<select value={absence.kind} onChange={event => setAbsence(current => ({ ...current, kind: event.target.value }))}><option>Incapacidad</option><option>Permiso</option><option>Vacaciones</option></select></label><label>Desde<input type="date" required value={absence.validFrom} onChange={event => setAbsence(current => ({ ...current, validFrom: event.target.value }))} /></label><label>Hasta<input type="date" required min={absence.validFrom} value={absence.validTo} onChange={event => setAbsence(current => ({ ...current, validTo: event.target.value }))} /></label><label className="wide">Referencia del soporte o motivo<input required value={absence.reason} onChange={event => setAbsence(current => ({ ...current, reason: event.target.value }))} /></label><button type="submit">Enviar a revisión</button></form><section className="surface"><h3>Novedades registradas</h3>{!rows.length && <p>No hay novedades registradas.</p>}{rows.map(row => <article key={row.id} className="context-note"><strong>{String(row.kind)} · {String(row.validFrom)} a {String(row.validTo)}</strong><p>{String(row.state)} · {String(row.reason)}</p>{role === 'GH' && <button type="button" onClick={() => setSelected(row.id)}>Revisar novedad</button>}</article>)}{role === 'GH' && selected && <form className="form-grid" onSubmit={async event => { event.preventDefault(); if (await send('reviewAbsence', { targetId: selected, reason, outcome: 'Confirmada' })) { setSelected(''); setReason('') } }}><label>Justificación de la revisión<input required value={reason} onChange={event => setReason(event.target.value)} /></label><button type="submit">Confirmar soporte revisado</button></form>}</section></>}
    {isEmployee && tab === 'Hoy' && <div className="operation-card">
      {!consented && <><label><input type="checkbox" checked={policyChecked} onChange={event => setPolicyChecked(event.target.checked)} /> Acepto política ficticia demo-v1 para capturar ubicación solo durante bloques laborales</label><button type="button" disabled={!policyChecked || busy} onClick={async () => { if (await send('consent', { policyVersion: 'demo-v1' })) setConsented(true) }}>Confirmar consentimiento</button></>}
      <div className="shift-status"><span className="eyebrow">TU JORNADA</span><h3>{events.length ? ({ ARRIVAL: 'Jornada en curso', LUNCH_OUT: 'En almuerzo', LUNCH_IN: 'Jornada en curso', DEPARTURE: 'Jornada finalizada' })[events.at(-1) ?? 'DEPARTURE'] : 'Aún no has iniciado'}</h3><p>{events.length ? 'Elige la acción que corresponda a lo que vas a hacer.' : 'Marca tu llegada cuando comiences a trabajar.'}</p></div>
      <div className="punch-grid">{(['ARRIVAL', 'LUNCH_OUT', 'LUNCH_IN', 'DEPARTURE'] as const).map(type => <button className={action === type ? 'primary-action' : 'secondary-action'} type="button" key={type} disabled={!consented || busy} onClick={() => type === 'DEPARTURE' ? setConfirmExit(true) : type !== action ? setConfirmAction(type) : punch(type)}>{labels[type]}</button>)}</div>
      {confirmExit && <div className="confirmation" role="dialog" aria-label="Confirmar salida final"><h3>¿Terminar tu jornada?</h3><p>Se registrará tu salida y se detendrá la ubicación. {events.at(-1) === 'ARRIVAL' && 'No registraste almuerzo; quedará una alerta para revisión.'}</p><button type="button" disabled={busy} onClick={() => punch('DEPARTURE')}>Confirmar salida definitiva</button><button type="button" onClick={() => setConfirmExit(false)}>Cancelar</button></div>}
      {confirmAction && <div className="confirmation" role="dialog" aria-label="Confirmar marcación atípica"><h3>Esta marcación necesita revisión</h3><p>Se conservará lo que declares y se abrirá una alerta. No se reemplazarán tus registros anteriores.</p><button type="button" disabled={busy} onClick={() => punch(confirmAction)}>Registrar de todos modos</button><button type="button" onClick={() => setConfirmAction(null)}>Cancelar</button></div>}
      <details className="quiet-details"><summary>Ubicación y sincronización</summary><p>{location}. La ubicación se pausa en el almuerzo y al terminar.</p>
      <p>Cola local: {queue.filter(item => item.expiresAt > Date.now()).length} pendiente(s). Solo IDs, tipo y horas; sin coordenadas. Expira a las 24 h. La hora oficial se asigna al recibir en servidor.</p><button type="button" disabled={busy || !queue.length} onClick={sync}>Sincronizar pendientes</button>
      </details>
    </div>}
    {tab === 'Excepciones' && <div className="operation-card">
      <label>Filtro estado<select onChange={event => setSelected(event.target.value)}><option value="">Todos</option><option>Abierta</option><option>En revisión</option><option>Resuelta</option></select></label>
      <table><thead><tr><th>Id</th><th>Causa</th><th>Estado</th><th>Acción</th></tr></thead><tbody>{rows.filter(row => !selected || selected === row.state).map(row => <tr key={row.id}><td>{row.id}</td><td>{row.kind}</td><td>{row.state}</td><td><button type="button" onClick={() => setSelected(row.id)}>Revisar {row.id}</button></td></tr>)}</tbody></table>
      {rows.some(row => row.id === selected) && !isEmployee && <form onSubmit={async event => { event.preventDefault(); if (await send('resolve', { targetId: selected, reason, outcome: 'Resuelta' })) { setSelected(''); setReason('') } }}><label>Justificación<input value={reason} required onChange={event => setReason(event.target.value)} /></label><button type="submit">Resolver caso</button></form>}
      {isEmployee && <form onSubmit={async event => { event.preventDefault(); await send('correction', { targetId: selected, reason }) }}>{choose("Marcación a corregir", (entities.events ?? []).map(row => ({ ...row, label: `${labels[row.type as EventType] ?? "Marcación"} · ${row.receivedAt ? new Date(String(row.receivedAt)).toLocaleString("es-CO") : "Hora pendiente"}` })), selected, setSelected)}<label>Justificación<input value={reason} onChange={event => setReason(event.target.value)} required /></label><button type="submit">Proponer corrección</button></form>}
    </div>}
    {formFields[tab] && !canRun(formFields[tab].command) && <section className="surface"><h3>Fichas disponibles</h3><p>Consulta de información. Los cambios los realiza el perfil con permiso de gestión.</p><ul>{rows.map(row => <li key={row.id}>{entityLabel(row)} · {String(row.validFrom ?? 'Sin fecha')}</li>)}</ul>{!rows.length && <p>No hay fichas registradas.</p>}</section>}
    {formFields[tab] && canRun(formFields[tab].command) && <form className="operation-card" onSubmit={async event => {
      event.preventDefault()
      const fields = formFields[tab].fields
      const data = Object.fromEntries(fields.map(([key, , type]) => [key, key === 'id' ? form.id || crypto.randomUUID() : type === 'number' ? Number(form[key]) : form[key]]))
      if (await send(formFields[tab].command, data)) { setForm({}); read(tab === 'Personas' ? 'people' : tab === 'Contratos' ? 'contracts' : tab === 'Horarios' ? 'schedules' : tab === 'Sedes' ? 'sites' : 'projects').then(setRows) }
    }}><h3 className="wide">{form.id ? 'Actualizar ficha' : 'Crear ficha'}</h3><label className="wide">Ficha<select value={form.id ?? ''} onChange={event => setForm({ id: event.target.value })}><option value="">Crear nueva ficha</option>{[...new Map(rows.map(row => [String(row.entityId ?? row.id), row])).entries()].map(([id, row]) => <option key={id} value={id}>{entityLabel(row)}</option>)}</select></label>{formFields[tab].fields.filter(([key]) => key !== 'id').map(([key, label, type]) => <label key={key}>{({ personId: 'Persona', contractId: 'Contrato', ownerUid: 'Cuenta del empleado', mode: 'Frecuencia de pago' } as Record<string, string>)[key] ?? label}{optionsFor(key) ? <select required value={form[key] ?? ''} onChange={event => setForm(current => ({ ...current, [key]: event.target.value }))}><option value="">Selecciona una opción</option>{optionsFor(key)!.map(row => <option key={row.id} value={row.id}>{entityLabel(row)}</option>)}</select> : key === 'mode' ? <select required value={form[key] ?? ''} onChange={event => setForm(current => ({ ...current, [key]: event.target.value }))}><option value="">Selecciona frecuencia</option><option value="QUINCENAL">Quincenal</option><option value="MENSUAL">Mensual</option><option value="FIN_CONTRATO">Al finalizar el contrato</option></select> : <input required type={type ?? 'text'} step={type === 'number' ? 'any' : undefined} value={form[key] ?? ''} onChange={event => setForm(current => ({ ...current, [key]: event.target.value }))} />}</label>)}<button type="submit">Guardar {tab === 'Personas' ? 'persona' : tab === 'Contratos' ? 'contrato' : tab === 'Horarios' ? 'horario' : tab === 'Sedes' ? 'sede' : 'proyecto'}</button><ul>{rows.map(row => <li key={row.id}>{entityLabel(row)} · vigente desde {String(row.validFrom ?? 'Sin fecha')}</li>)}</ul></form>}
    {formFields[tab] && canRun('archiveEntity') && (role === 'GH' || ['Sedes', 'Proyectos'].includes(tab)) && <form className="operation-card" onSubmit={async event => { event.preventDefault(); await send('archiveEntity', { area: ({ Personas: 'people', Contratos: 'contracts', Horarios: 'schedules', Sedes: 'sites', Proyectos: 'projects' } as Record<string, string>)[tab], ...archive }) }}><h3>Archivar sin borrar historial</h3>{choose("Ficha a archivar", [...new Map(rows.map(row => [String(row.entityId ?? row.id), { ...row, id: String(row.entityId ?? row.id) }])).values()], archive.id, value => setArchive(current => ({ ...current, id: value })))}<label>Archivado desde<input required type="date" value={archive.validFrom} onChange={event => setArchive(current => ({ ...current, validFrom: event.target.value }))} /></label><label>Justificación<input required value={archive.reason} onChange={event => setArchive(current => ({ ...current, reason: event.target.value }))} /></label><button type="submit">Archivar versión</button></form>}
    {tab === 'Proyectos' && <form className="operation-card" onSubmit={async event => { event.preventDefault(); await send('assignProject', { ...assignment, percent: Number(assignment.percent) }) }}><h3>Asignar costo por persona</h3>{(['personId', 'projectId', 'percent', 'validFrom'] as const).map(key => <label key={key}>{({ personId: 'Persona', projectId: 'Proyecto', percent: 'Porcentaje asignado', validFrom: 'Asignación desde' })[key]}{optionsFor(key) ? <select required value={assignment[key]} onChange={event => setAssignment(current => ({ ...current, [key]: event.target.value }))}><option value="">Selecciona una opción</option>{optionsFor(key)!.map(row => <option key={row.id} value={row.id}>{entityLabel(row)}</option>)}</select> : <input required type={key === "percent" ? "number" : "date"} value={assignment[key]} onChange={event => setAssignment(current => ({ ...current, [key]: event.target.value }))} />}</label>)}<button type="submit" disabled={!canRun('assignProject')}>Guardar asignación</button></form>}
    {tab === 'Importación' && <div className="operation-card"><p>CSV personId,amountCop o JSON de objetos anónimos (IDs anon-*). No Excel/PDF.</p><label>CSV o JSON anónimo<textarea value={csv} onChange={event => setCsv(event.target.value)} /></label><button type="button" onClick={() => { try { setPreview(previewImport(csv)) } catch (error) { setStatus(String(error)) } }}>Previsualizar</button>{preview && <><p>{preview.rows.length} filas válidas; {preview.errors.length} errores: {preview.errors.map(e => e.row).join(', ')}</p><button type="button" disabled={!!preview.errors.length} onClick={async () => { const id = crypto.randomUUID(); if (await send('import', { eventId: id, rows: preview.rows })) setPreviewId(id) }}>Guardar preview en servidor</button></>}<label>ID preview guardado<input value={previewId} onChange={event => setPreviewId(event.target.value)} /></label><button type="button" disabled={!previewId} onClick={() => send('confirmImport', { targetId: previewId })}>Confirmar preview</button></div>}
    {tab === 'Decisiones' && <form className="operation-card" onSubmit={async event => { event.preventDefault(); await send('extras', { targetId: selected, approvedMinutes: Number(amount), reason }) }}><p>Extras propuestas requieren decisión humana; no autoaprobación.</p>{choose("Cálculo a revisar", (entities.calculationRuns ?? []).map(row => ({ ...row, label: `${String(row.registeredMinutes)} minutos registrados` })), selected, setSelected)}<label>Minutos aprobados<input type="number" min="0" required value={amount} onChange={event => setAmount(event.target.value)} /></label><label>Motivo<input required value={reason} onChange={event => setReason(event.target.value)} /></label><button type="submit" disabled={!canRun('extras')}>Decidir extras</button></form>}
    {tab === 'Pagos' && <form className="operation-card" onSubmit={async event => { event.preventDefault(); await send('payment', { obligationId: selected, amountCop: Number(amount) }) }}><p>Pago documentado; no transferencia bancaria.</p>{choose("Obligación a pagar", (entities.obligations ?? []).map(row => ({ ...row, label: `Vence ${String(row.dueAt ?? "por definir")}` })), selected, setSelected)}<label>COP pagados<input required type="number" min="0" value={amount} onChange={event => setAmount(event.target.value)} /></label><button type="submit" disabled={!canRun('payment')}>Registrar pago</button></form>}
    {tab === 'Cálculo' && <div className="operation-card">{choose("Contrato", optionsFor("contractId") ?? [], selected, setSelected)}<button type="button" disabled={!selected || !canRun('calculateRun')} onClick={() => send('calculateRun', { contractId: selected })}>Calcular jornada</button><ul>{rows.map(row => <li key={row.id}>{row.id} · {String(row.registeredMinutes)} min · COP {String(row.amountCop)}</li>)}</ul></div>}
    {tab === 'Liquidación' && <div className="operation-card"><p>PROYECCIÓN · requiere validación jurídica. Prima proporcional aun para contrato breve. Aprobada no se edita; una reversión crea versión nueva.</p>{choose("Contrato", optionsFor("contractId") ?? [], selected, setSelected)}<button type="button" onClick={() => send('draft', { contractId: selected })}>Generar borrador</button>{choose("Borrador a aprobar", rows.filter(row => row.state === "PROYECCIÓN").map(row => ({ ...row, label: `Borrador · ${String(row.createdAt ?? row.at ?? "sin fecha")}` })), reason, setReason)}<button type="button" onClick={() => send('approve', { contractId: selected, targetId: reason })}>Aprobar versión (otro actor)</button><label>Justificación de reversión<input value={amount} onChange={event => setAmount(event.target.value)} /></label><button type="button" disabled={!amount} onClick={() => send('reverse', { contractId: selected, reason: amount })}>Nueva versión de reversión</button><ul>{rows.map(row => <li key={row.id}>{row.id} · {row.state} · {JSON.stringify(row.concepts)}</li>)}</ul></div>}
    {tab === 'Marca' && <form className="operation-card" onSubmit={async event => { event.preventDefault(); await send('brand', { key: 'brand', value: { name: brand, ...appearance }, validFrom: new Date().toISOString() }) }}><h3>Identidad de tu empresa</h3><label>Nombre de marca<input value={brand} onChange={event => setBrand(event.target.value)} required maxLength={60} /></label><label>Iniciales del logo<input required maxLength={3} value={appearance.mark} onChange={event => setAppearance(current => ({ ...current, mark: event.target.value }))} /></label><label>Color principal<input type="color" value={appearance.primary} onChange={event => setAppearance(current => ({ ...current, primary: event.target.value }))} /></label><label>Color de acento<input type="color" value={appearance.accent} onChange={event => setAppearance(current => ({ ...current, accent: event.target.value }))} /></label><button type="submit" disabled={!canRun('brand')}>Guardar identidad de empresa</button></form>}
    {tab === 'Configuración' && ['GH', 'Gerencia', 'Superadministrador', 'Abogado'].includes(role) && <Rules companyId={companyId} role={role} command={command} />}
    {tab === 'Reportes' && <div className="operation-card"><p>CSV generado en servidor con hash SHA-256. PDF fuera de alcance.</p><label>Tipo de reporte<select value={reportType} onChange={event => setReportType(event.target.value)}><option value="attendance">Asistencia</option><option value="extras">Extras y saldos</option><option value="projectCosts">Costos por proyecto</option><option value="evidence">Evidencia</option></select></label><button type="button" onClick={() => { void csvDownload().catch(error => setStatus(error instanceof Error ? error.message : "No fue posible descargar el reporte.")) }}>Descargar CSV</button></div>}
    {tab === 'Mi semana' && <div className="operation-card"><h2>Mis marcaciones</h2><p>Registros de esta cuenta, ordenados por recepción.</p><ol className="event-list">{rows.sort((a, b) => String(b.receivedAt).localeCompare(String(a.receivedAt))).map(row => <li key={row.id}><strong>{labels[row.type as EventType] ?? 'Registro'}</strong><span>{row.receivedAt ? new Date(String(row.receivedAt)).toLocaleString('es-CO') : 'Hora pendiente'}</span></li>)}</ol>{!rows.length && <div className="empty-state">Aún no tienes marcaciones en la plataforma.</div>}{pilot && <button type="button" onClick={() => navigate('Expediente')}>Ver horas importadas · {duration(pilot.days.filter(day => day.hasPunch).reduce((total, day) => total + (day.workedMinutes ?? 0), 0))}</button>}</div>}
    </div>
  </section>
}
