import { lazy, Suspense, useCallback, useState, type CSSProperties } from 'react'
import './style.css'

const Operations = lazy(() => import('./Operations'))
type Brand = { name?: string; mark?: string; primary?: string; accent?: string }
export type Session = { uid: string; role: string; companyId: string; profileName?: string; allowedAreas?: string[]; allowedCommands?: string[]; brand?: Brand }
type Row = { id: string; [key: string]: unknown }
type Gateway = {
  login: (company: string, email: string, password: string) => Promise<Session>
  logout: () => Promise<void>
  read: (session: Session, area: string) => Promise<Row[]>
  command: (name: string, payload: Record<string, unknown>) => Promise<unknown>
}
const localGateway: Gateway = {
  async login(companyId, email, password) {
    const result = await (await import('./localIdentity')).inspectLocalIdentity(companyId, email, password, '')
    if (!result.role) throw new Error('Tu cuenta no tiene acceso a esta empresa. Revisa el código de empresa.')
    return { ...result, role: result.role, companyId }
  },
  async logout() { await (await import('./localIdentity')).leaveLocalIdentity() },
  async read(session, area) {
    if (session.allowedAreas && !session.allowedAreas.includes(area)) return []
    return (await import('./localIdentity')).localRead(session.companyId, session.role, session.uid, area)
  },
  async command(name, payload) { return (await import('./localIdentity')).localCommand(name, payload) },
}
export const roleLabel = (role: string) => role === 'GH' ? 'Gestión Humana' : role

export default function App({ gateway = localGateway }: { gateway?: Gateway }) {
  const [session, setSession] = useState<Session | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [brand, setBrand] = useState<Brand>({ name: 'Gh_easy', mark: 'N', primary: '#175f60', accent: '#bd743d' })
  const read = useCallback(async (area: string) => session ? gateway.read(session, area) : [], [gateway, session])
  const command = useCallback((name: string, payload: Record<string, unknown>) => gateway.command(name, payload), [gateway])

  if (!session) return <main className="login-layout">
    <section className="login-story"><div className="brand-lockup"><span className="brand-symbol">N</span><strong>Gh_easy<span>Personas y operación</span></strong></div><div><span className="eyebrow">CADA DÍA, MÁS CLARO</span><h1>Tu operación,<br />en un solo lugar</h1><p>Tu jornada, tus horas y tus pagos.<br />La información que necesitas, cuando la necesitas.</p><div className="story-features"><span>◷ Jornada y asistencia</span><span>↗ Horas y costos</span><span>✓ Novedades y decisiones</span></div></div><small>Espacio privado de tu empresa</small></section>
    <section className="login-panel" aria-label="Acceso"><span className="environment-tag">Entorno local</span><h2>Bienvenido</h2><p>Ingresa con tu cuenta para abrir tu espacio de trabajo.</p>
      <form className="login-form" onSubmit={async event => {
        event.preventDefault(); setBusy(true); setError('')
        const data = new FormData(event.currentTarget)
        try { const next = await gateway.login(String(data.get('company')).trim(), String(data.get('email')).trim(), String(data.get('password'))); setSession(next); setBrand(current => ({ ...current, ...next.brand })) }
        catch (failure) {
          const code = (failure as { code?: string }).code
          setError(code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found' ? 'El correo o la contraseña no son válidos. Usa la última clave de tu terminal.' : code === 'auth/network-request-failed' ? 'El servicio local no responde. Inicia npm run dev:local y vuelve a intentar.' : failure instanceof Error ? failure.message : 'No fue posible ingresar. Vuelve a intentar.')
        } finally { setBusy(false) }
      }}><label>Empresa<input name="company" defaultValue="alpha" autoComplete="organization" required /></label><label>Correo<input name="email" type="email" autoComplete="username" placeholder="tu.correo@empresa.com" required /></label><label>Contraseña<input name="password" type="password" autoComplete="current-password" required /></label>{error && <p className="alert error" role="alert">{error}</p>}<button className="primary-action" disabled={busy} type="submit">{busy ? 'Ingresando…' : 'Ingresar'}</button></form>
      <details className="quiet-details"><summary>Ayuda para ingresar en local</summary><p>Ejecuta <code>npm run dev:local</code> en la carpeta de la app. Usa el correo y la última clave que imprime la terminal. La empresa es alpha o beta según el correo.</p></details>
    </section>
  </main>

  return <div className="app" style={{ '--brand': brand.primary, '--accent': brand.accent } as CSSProperties}><header className="topbar"><div className="brand-lockup"><span className="brand-symbol">{brand.mark ?? 'N'}</span><strong>{brand.name ?? 'Gh_easy'}<span>Personas y operación</span></strong></div><div className="top-actions"><span className="environment-tag">Local · {session.companyId}</span><span className="account-role">{session.profileName ?? roleLabel(session.role)}</span><button type="button" onClick={async () => { await gateway.logout(); setSession(null); setBrand({ name: 'Gh_easy', mark: 'N', primary: '#175f60', accent: '#bd743d' }) }}>Cerrar sesión</button></div></header><main className="app-main"><Suspense fallback={<div className="empty-state">Abriendo tu espacio de trabajo…</div>}><Operations key={`${session.companyId}:${session.uid}`} {...session} command={command} read={read} onBrandChange={value => setBrand(current => ({ ...current, ...value }))} /></Suspense></main></div>
}
