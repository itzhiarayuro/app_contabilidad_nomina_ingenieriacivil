import { useEffect, useState } from 'react'
import { commandRoles, profileAreas } from '../../../shared/access.mjs'

type Row = { id: string; [key: string]: unknown }
const names: Record<string, string> = { consent: 'Aceptar política', punch: 'Registrar jornada', correction: 'Solicitar corrección', resolve: 'Resolver novedades', config: 'Configurar políticas', extras: 'Decidir horas extras', payment: 'Documentar pagos', draft: 'Preparar liquidación', approve: 'Aprobar liquidación', reverse: 'Revertir con nueva versión', import: 'Importar datos', confirmImport: 'Confirmar importación', brand: 'Personalizar marca', upsertPerson: 'Gestionar personas', upsertContract: 'Gestionar contratos', upsertSchedule: 'Gestionar horarios', upsertSite: 'Gestionar sedes', upsertProject: 'Gestionar proyectos', assignProject: 'Asignar proyectos', archiveEntity: 'Archivar versiones', calculateRun: 'Calcular horas', report: 'Exportar reportes', saveProfile: 'Crear perfiles', assignProfile: 'Asignar perfiles', listAccounts: 'Consultar cuentas', pilotPayroll: 'Documentar salario del expediente' }
const areaNames: Record<string, string> = { events: 'Marcaciones', anomalies: 'Novedades', consents: 'Consentimientos', decisions: 'Decisiones', payments: 'Pagos', settlements: 'Liquidaciones', settings: 'Marca', operationalFacts: 'Asistencia', people: 'Personas', contracts: 'Contratos', schedules: 'Horarios', sites: 'Sedes', projects: 'Proyectos', projectAssignments: 'Asignaciones', calculationRuns: 'Cálculos', imports: 'Importaciones', obligations: 'Obligaciones', pilotCases: 'Expedientes', pilotDocuments: 'Documentos privados (solo GH)', roleProfiles: 'Perfiles', compensation: 'Compensaciones', medical: 'Salud (solo GH)', versions: 'Reglas', openingBalances: 'Saldos iniciales' }

names.absence = 'Informar una ausencia'
names.reviewAbsence = 'Revisar soportes de ausencias'

export default function Profiles({ command, read, companyId }: { companyId: string; command: (name: string, payload: Record<string, unknown>) => Promise<unknown>; read: (area: string) => Promise<Row[]> }) {
  const [label, setLabel] = useState('')
  const [baseRole, setBaseRole] = useState('Empleado')
  const [commands, setCommands] = useState<string[]>([])
  const [areas, setAreas] = useState<string[]>([])
  const [profiles, setProfiles] = useState<Row[]>([])
  const [accounts, setAccounts] = useState<Row[]>([])
  const [targetUid, setTargetUid] = useState('')
  const [profileId, setProfileId] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { read('roleProfiles').then(setProfiles).catch(() => setStatus('No fue posible consultar perfiles.')) }, [read])
  const send = async (name: string, payload: Record<string, unknown>) => {
    setBusy(true)
    try { const result = await command(name, { companyId, eventId: crypto.randomUUID(), ...payload }); setStatus('Cambios guardados. La cuenta aplicará su nuevo perfil al ingresar de nuevo.'); return result }
    catch (error) { setStatus(error instanceof Error ? error.message : 'No fue posible guardar.') }
    finally { setBusy(false) }
  }
  const toggle = (list: string[], key: string) => list.includes(key) ? list.filter(value => value !== key) : [...list, key]
  return <div><div className="context-note"><strong>Perfiles de esta empresa</strong><p>Los tres perfiles iniciales son Empleado, Gestión Humana y Gerencia. Crea variantes con alcances menores. El rol base fija el máximo permitido; un permiso marcado nunca concede acceso por encima de ese rol.</p></div>{status && <p role="status" className="alert">{status}</p>}
    <form className="surface form-grid" onSubmit={async event => { event.preventDefault(); const id = label.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60); if (await send('saveProfile', { id, label, baseRole, commands, areas })) setProfiles(await read('roleProfiles')) }}><h3 className="wide">Crear o actualizar un perfil</h3><label>Nombre del perfil<input value={label} onChange={event => setLabel(event.target.value)} required maxLength={60} placeholder="Por ejemplo: consulta de asistencia" /></label><label>Rol base<select value={baseRole} onChange={event => { setBaseRole(event.target.value); setCommands([]); setAreas([]) }}><option>Empleado</option><option value="GH">Gestión Humana</option><option>Gerencia</option></select></label><fieldset className="wide permission-grid"><legend>Acciones permitidas</legend>{Object.entries(commandRoles).filter(([, roles]) => roles.includes(baseRole)).map(([name]) => <label className="check-label" key={name}><input type="checkbox" checked={commands.includes(name)} onChange={() => setCommands(toggle(commands, name))} />{names[name]}</label>)}</fieldset><fieldset className="wide permission-grid"><legend>Información consultable</legend>{profileAreas.map(area => <label className="check-label" key={area}><input type="checkbox" checked={areas.includes(area)} onChange={() => setAreas(toggle(areas, area))} />{areaNames[area]}</label>)}</fieldset><button type="submit" disabled={busy}>Guardar perfil</button></form>
    <section className="surface"><h3>Asignar un perfil a una cuenta</h3><button type="button" disabled={busy} onClick={async () => { const result = await send('listAccounts', {}); if (Array.isArray(result)) setAccounts(result) }}>Cargar cuentas de la empresa</button><form className="form-grid" onSubmit={async event => { event.preventDefault(); await send('assignProfile', { targetUid, profileId }) }}><label>Cuenta<select required value={targetUid} onChange={event => setTargetUid(event.target.value)}><option value="">Selecciona una cuenta</option>{accounts.map(account => <option key={account.id} value={account.id}>{String(account.label)} · {String(account.profileName ?? account.role)}</option>)}</select></label><label>Perfil<select required value={profileId} onChange={event => setProfileId(event.target.value)}><option value="">Selecciona un perfil</option>{profiles.map(profile => <option key={profile.id} value={profile.id}>{String(profile.label)}</option>)}</select></label><button type="submit" disabled={busy || !targetUid || !profileId}>Asignar perfil</button></form><p className="muted">Tu propio perfil permanece protegido para conservar la administración de la empresa.</p></section></div>
}
