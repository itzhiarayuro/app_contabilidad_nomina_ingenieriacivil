import { lazy, Suspense, useCallback, useState, type CSSProperties } from 'react'
import './style.css'

const Operations = lazy(() => import('./Operations'))

const roles = ['Empleado', 'Supervisor', 'GH', 'Gerencia', 'Super Admin'] as const
type Role = (typeof roles)[number]

const views: Record<Role, {
  eyebrow: string
  title: string
  intro: string
  primary: string
  cards: { label: string; value: string; detail: string; state: string }[]
  queue: { title: string; detail: string; tag: string }[]
}> = {
  Empleado: {
    eyebrow: 'ESPACIO PERSONAL · HOY',
    title: 'Mi jornada',
    intro: 'Entiende tu estado y la siguiente acción, sin confundir un registro con una aprobación.',
    primary: 'Llegué',
    cards: [
      { label: 'Estado actual', value: 'No iniciada', detail: 'Jornada de demostración', state: 'Informativo' },
      { label: 'Próxima acción', value: 'Llegué', detail: 'Marcación no habilitada en esta demo', state: 'Demo' },
      { label: 'Mi semana', value: 'Sin registros', detail: 'No se almacena actividad', state: 'Sin datos' },
    ],
    queue: [
      { title: 'Antes de iniciar', detail: 'La marcación y el estado de ubicación llegarán en un corte posterior.', tag: 'Próximamente' },
      { title: 'Tus datos', detail: 'Aquí podrás revisar hechos, correcciones y sus estados.', tag: 'Privacidad' },
    ],
  },
  Supervisor: {
    eyebrow: 'OPERACIÓN · EQUIPO',
    title: 'Hoy en el equipo',
    intro: 'Prioriza hechos que necesitan contexto operativo, sin exponer salarios ni datos de salud.',
    primary: 'Excepciones asignadas',
    cards: [
      { label: 'Cobertura', value: 'Sin conexión', detail: 'No hay equipo real vinculado', state: 'Demo' },
      { label: 'Jornadas abiertas', value: '—', detail: 'Requiere datos autorizados', state: 'Sin datos' },
      { label: 'Casos por revisar', value: '2 ejemplos', detail: 'Solo escenarios anónimos', state: 'Ficticio' },
    ],
    queue: [
      { title: 'Evento fuera de secuencia', detail: 'Caso DEMO-01 · requiere explicación antes de decidir.', tag: 'Revisión' },
      { title: 'Trabajo externo declarado', detail: 'Caso DEMO-02 · verificar autorización operativa.', tag: 'Contexto' },
    ],
  },
  GH: {
    eyebrow: 'GESTIÓN HUMANA · BANDEJA',
    title: 'Novedades y cortes',
    intro: 'Distingue documentos pendientes, hechos registrados y decisiones por confirmar.',
    primary: 'Bandeja GH',
    cards: [
      { label: 'Documentos', value: '1 ejemplo', detail: 'Extracción no confirmada', state: 'Propuesto' },
      { label: 'Casos', value: '2 ejemplos', detail: 'Pendientes de revisión', state: 'Revisión' },
      { label: 'Corte', value: 'No disponible', detail: 'Sin cálculo ni contratos reales', state: 'Sin datos' },
    ],
    queue: [
      { title: 'Campo contractual sin confirmar', detail: 'Caso DEMO-03 · verificar contra documento fuente.', tag: 'Propuesto' },
      { title: 'Marcación durante incapacidad', detail: 'Caso DEMO-04 · no implica una decisión automática.', tag: 'Prioritario' },
    ],
  },
  Gerencia: {
    eyebrow: 'DIRECCIÓN · RESUMEN EJECUTIVO',
    title: 'Decisiones con contexto',
    intro: 'Lee riesgo y proyecciones por separado; ninguna cifra de esta demo es contable.',
    primary: 'Decisiones escaladas',
    cards: [
      { label: 'Costo por proyecto', value: 'No calculado', detail: 'Estimación pendiente de fuentes', state: 'Estimado' },
      { label: 'Excepciones críticas', value: '1 ejemplo', detail: 'Escenario ficticio', state: 'Revisión' },
      { label: 'Pagos documentados', value: 'Sin datos', detail: 'No es una conciliación', state: 'Sin datos' },
    ],
    queue: [
      { title: 'Proyecto ficticio · Norte', detail: 'Presupuesto y horas pendientes de fuente validada.', tag: 'Estimado' },
      { title: 'Pago diferido de extras', detail: 'La modalidad no modifica el vencimiento legal.', tag: 'Pendiente jurídico' },
    ],
  },
  'Super Admin': {
    eyebrow: 'PLATAFORMA · OPERACIÓN',
    title: 'Integridad del servicio',
    intro: 'Configura la experiencia de marca sin acceso automático a datos laborales de empresas.',
    primary: 'Configuración de marca',
    cards: [
      { label: 'Empresas', value: 'Demo local', detail: 'Sin multiempresa implementada', state: 'Demo' },
      { label: 'Catálogo global', value: 'Pendiente', detail: 'Sin normativa activa', state: 'Sin datos' },
      { label: 'Soporte', value: 'No disponible', detail: 'Requiere autorización y auditoría', state: 'Restringido' },
    ],
    queue: [
      { title: 'Marca de demostración', detail: 'Los cambios se pierden al recargar la página.', tag: 'En memoria' },
      { title: 'Aislamiento multiempresa', detail: 'Será verificado en un corte posterior.', tag: 'No implementado' },
    ],
  },
}

export default function App() {
  const [role, setRole] = useState<Role>('Empleado')
  const [accessOpen, setAccessOpen] = useState(false)
  const [demoIdentity, setDemoIdentity] = useState<Role | null>(null)
  const [localAccess, setLocalAccess] = useState('')
  const [localSession, setLocalSession] = useState(false)
  const [activeIdentity, setActiveIdentity] = useState<{ uid: string; role: string; companyId: string } | null>(null)
  const readOperation = useCallback(async (area: string) => activeIdentity ? (await import('./localIdentity')).localRead(activeIdentity.companyId, activeIdentity.role, activeIdentity.uid, area) : [], [activeIdentity])
  const sendOperation = useCallback(async (command: string, payload: Record<string, unknown>) => (await import('./localIdentity')).localCommand(command, payload), [])
  const [brand, setBrand] = useState({ name: 'Nexo Operación', mark: 'N', primary: '#174e52', accent: '#c27c43' })
  const [settingsOpen, setSettingsOpen] = useState(false)
  const view = views[role]
  const theme = { '--brand': brand.primary, '--accent': brand.accent } as CSSProperties

  return (
    <div className="app" style={theme}>
      <aside className="sidebar" aria-label="Navegación principal">
        <div className="identity"><span className="identity-mark" aria-hidden="true">{brand.mark || 'N'}</span><div><strong>{brand.name || 'Sin nombre'}</strong><small>Operación verificable</small></div></div>
        <div className="sidebar-label">ENTORNO DE DEMOSTRACIÓN</div>
        <div className="nav-label">ESPACIOS DE TRABAJO</div>
        <nav aria-label="Roles de demostración">
          {roles.map((item) => <button type="button" className={`role-button ${role === item ? 'active' : ''}`} aria-current={role === item ? 'page' : undefined} key={item} onClick={() => setRole(item)}><span className="role-glyph" aria-hidden="true">{item === 'Super Admin' ? '✳' : item.charAt(0)}</span>{item}<span className="role-arrow" aria-hidden="true">↗</span></button>)}
        </nav>
        <div className="sidebar-bottom"><span className="status-dot" /> Emulador local · Sin sesión real<br /><small>El selector DEMO no otorga permisos.</small></div>
      </aside>
      <div className="workspace">
        <header className="topbar"><div className="mobile-identity"><span className="identity-mark" aria-hidden="true">{brand.mark || 'N'}</span><strong>{brand.name || 'Sin nombre'}</strong></div><div className="crumb">{brand.name || 'Sin nombre'} <span>/</span> {role}</div><div className="top-actions"><span className="demo-pill">● EMULADOR LOCAL · DEMO</span><button className="settings-trigger" type="button" onClick={() => setAccessOpen(!accessOpen)} aria-expanded={accessOpen} aria-controls="access-panel">Acceso e invitación</button><button className="settings-trigger" type="button" onClick={() => setSettingsOpen(!settingsOpen)} aria-expanded={settingsOpen} aria-controls="brand-panel">Configurar marca</button></div></header>
        <main>
          <div className="notice" role="note"><strong>Entorno de demostración</strong><span>{activeIdentity ? 'Sesión ficticia en emulador local; operaciones disponibles abajo. La vista por rol DEMO sigue siendo simulada.' : 'Datos ficticios y anónimos. Sin marcaciones, cálculos, pagos ni ubicación reales.'}</span></div>
          {accessOpen && <section id="access-panel" className="brand-panel access-panel" aria-label="Acceso e invitaciones"><h2>Acceso e invitaciones</h2><p>Emulador local: la invitación requiere correo verificado y alta por servidor. Esta pantalla no envía invitaciones ni crea cuentas. Usa únicamente credenciales ficticias creadas en Auth Emulator. La vista DEMO no representa permisos.</p><form className="brand-fields" onSubmit={async (event) => {
            event.preventDefault()
            const data = new FormData(event.currentTarget)
            try {
              const { inspectLocalIdentity } = await import('./localIdentity')
              const result = await inspectLocalIdentity(String(data.get('company')), String(data.get('email')), String(data.get('password')), String(data.get('invitation')))
              setLocalSession(true)
              if (result.role && ['Empleado', 'Supervisor', 'GH', 'Gerencia'].includes(result.role)) setActiveIdentity({ uid: result.uid, role: result.role, companyId: String(data.get('company')) })
              setLocalAccess(`Auth Emulator: sesión ${result.uid}. Membresía: ${result.role ?? 'ninguna'}. Invitación: ${result.invitation ? 'visible' : 'no disponible'}. La vista continúa en DEMO.`)
            } catch {
              setLocalAccess('No se pudo verificar el acceso local. Revisa emuladores, credenciales ficticias y empresa.')
            }
          }}><label>Empresa DEMO<input name="company" required defaultValue="alpha" autoComplete="off" /></label><label>Correo ficticio<input name="email" required type="email" autoComplete="username" /></label><label>Contraseña local<input name="password" required type="password" autoComplete="current-password" /></label><label>ID de invitación (opcional)<input name="invitation" autoComplete="off" /></label><button className="settings-trigger" type="submit">Entrar en Auth Emulator</button></form>{localSession && <button className="settings-trigger" type="button" onClick={async () => { const { leaveLocalIdentity } = await import('./localIdentity'); await leaveLocalIdentity(); setLocalSession(false); setActiveIdentity(null); setLocalAccess('Sesión local cerrada.') }}>Cerrar sesión local</button>}<div className="identity-options">{roles.map((item) => <button key={item} type="button" className="settings-trigger" onClick={() => { setDemoIdentity(item); setRole(item) }}>Identidad DEMO {item}</button>)}</div>{demoIdentity && <p role="status">Identidad simulada: {demoIdentity}. Sin acceso real a Firestore.</p>}{localAccess && <p role="status">{localAccess}</p>}</section>}
          {activeIdentity && <Suspense fallback={<p>Abriendo módulos locales…</p>}><Operations key={`${activeIdentity.companyId}:${activeIdentity.uid}`} companyId={activeIdentity.companyId} role={activeIdentity.role} uid={activeIdentity.uid} command={sendOperation} read={readOperation} /></Suspense>}
          {settingsOpen && <section id="brand-panel" className="brand-panel" aria-label="Configuración de marca"><div><h2>Identidad de la empresa</h2><p>Personalización temporal de esta sesión. Los estados conservan su significado.</p></div><div className="brand-fields"><label>Nombre de empresa<input value={brand.name} maxLength={40} onChange={(event) => setBrand({ ...brand, name: event.target.value })} /></label><label>Logo textual<input value={brand.mark} maxLength={3} onChange={(event) => setBrand({ ...brand, mark: event.target.value })} /></label><label>Color principal<input type="color" value={brand.primary} onChange={(event) => setBrand({ ...brand, primary: event.target.value })} /></label><label>Color de acento<input type="color" value={brand.accent} onChange={(event) => setBrand({ ...brand, accent: event.target.value })} /></label></div></section>}
          <section className="hero" aria-labelledby="page-title"><div><div className="eyebrow"><span className="eyebrow-line" />{view.eyebrow}</div><h1 id="page-title">{view.title}</h1><p>{view.intro}</p><div className="hero-meta"><span>ROL ACTIVO <strong>{role}</strong></span><span>CONTEXTO <strong>{brand.name || 'Sin nombre'}</strong></span></div></div><div className="hero-art" aria-hidden="true"><span className="art-ring ring-one" /><span className="art-ring ring-two" /><span className="art-center">{brand.mark || 'N'}</span><span className="art-cross">+</span></div></section>
          <div className="section-heading"><div><span className="section-index">01 / PANORAMA</span><h2>Lo importante, a primera vista</h2></div><span className="section-aside">Ejemplo de interfaz · {role}</span></div>
          <div className="metrics">{view.cards.map((card) => <article className="metric" key={card.label}><div className="metric-top"><span>{card.label}</span><span className="metric-icon" aria-hidden="true">↗</span></div><strong>{card.value}</strong><p>{card.detail}</p><span className="state">{card.state}</span></article>)}</div>
          <div className="lower-grid"><section className="queue" aria-labelledby="queue-title"><div className="panel-header"><div><span className="section-index">02 / SIGUIENTE PASO</span><h2 id="queue-title">{view.primary}</h2></div><span className="panel-badge">VISTA DEMO</span></div><div className="queue-list">{view.queue.map((item, index) => <div className="queue-item" key={item.title}><span className="queue-number">0{index + 1}</span><div><strong>{item.title}</strong><p>{item.detail}</p></div><span className="tag">{item.tag}</span></div>)}</div></section><aside className="principle"><div className="principle-icon" aria-hidden="true">◎</div><span className="section-index">CRITERIO DE PRODUCTO</span><h2>Un dato no es una decisión.</h2><p>Hechos registrados, propuestas, confirmaciones y estimaciones se presentan por separado. Esta demo no realiza acciones laborales.</p><div className="principle-footer">DISEÑADO PARA EXPLICAR <span>↗</span></div></aside></div>
          <footer>© {brand.name || 'Sin nombre'} · Demostración local <span>Operación verificable / Corte 02</span></footer>
        </main>
      </div>
    </div>
  )
}
