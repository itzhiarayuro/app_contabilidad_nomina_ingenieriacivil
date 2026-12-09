import { lazy, Suspense, useCallback, useEffect, useState, type CSSProperties } from 'react'
import { isCloudEnvironment } from './localIdentity'
import './style.css'

const Operations = lazy(() => import('./Operations'))
type Brand = { name?: string; mark?: string; primary?: string; accent?: string; logoUrl?: string; tagline?: string; welcomeTitle?: string; welcomeSubtitle?: string; customDomain?: string }
export type Session = { uid: string; role: string; companyId: string; isPlatformAdmin?: boolean; profileName?: string; allowedAreas?: string[]; allowedCommands?: string[]; brand?: Brand }
type Row = { id: string; [key: string]: unknown }
type Gateway = {
  login: (company: string, email: string, password: string) => Promise<Session>
  logout: () => Promise<void>
  read: (session: Session, area: string) => Promise<Row[]>
  command: (name: string, payload: Record<string, unknown>) => Promise<unknown>
  platform?: (name: string, payload: Record<string, unknown>) => Promise<unknown>
  switchCompany?: (session: Session, targetCompanyId: string) => Promise<Session>
  registerCompany?: (input: { companyId: string; companyName: string; adminName?: string; email: string; password: string; useExistingAccount?: boolean }) => Promise<{ session: Session; shareParam: string }>
  resolveBrand?: (empresa?: string, domain?: string) => Promise<{ companyId: string | null; brand: Brand | null }>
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
  async platform(name, payload) { return (await import('./localIdentity')).localPlatformCommand(name, payload) },
  async switchCompany(_session, targetCompanyId) { return (await import('./localIdentity')).switchTenantSession(targetCompanyId) },
  async registerCompany(input) { return (await import('./localIdentity')).registerSelfServiceCompany(input) },
  async resolveBrand(empresa, domain) { return (await import('./localIdentity')).loadPublicBrand(empresa, domain) },
}
export const roleLabel = (role: string) => role === 'GH' ? 'Gestión Humana' : role

const suggestSlug = (name: string) => name.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)

const defaultBrand: Brand = { name: 'Gh_easy', mark: 'N', primary: '#175f60', accent: '#bd743d', tagline: 'Personas y operación', welcomeTitle: '', welcomeSubtitle: '', logoUrl: '' }
const queryCompany = () => {
  if (typeof window === 'undefined') return ''
  const param = new URLSearchParams(window.location.search).get('empresa')?.trim().toLowerCase() ?? ''
  return /^[a-z0-9-]{2,40}$/.test(param) ? param : ''
}

export default function App({ gateway = localGateway }: { gateway?: Gateway }) {
  const isCloud = isCloudEnvironment()
  const [session, setSession] = useState<Session | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [companyInput, setCompanyInput] = useState(() => queryCompany() || (isCloud ? '' : 'alpha'))
  const [brand, setBrand] = useState<Brand>(defaultBrand)
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login')
  const [regName, setRegName] = useState('')
  const [regSlug, setRegSlug] = useState('')
  const [regExisting, setRegExisting] = useState(false)
  const [onboarded, setOnboarded] = useState<{ session: Session; shareParam: string } | null>(null)

  useEffect(() => {
    if (session || !gateway.resolveBrand) return
    const empresa = queryCompany()
    const domain = typeof window !== 'undefined' ? window.location.hostname : ''
    if (!empresa && (!domain || domain === 'localhost' || domain === '127.0.0.1')) return
    let active = true
    gateway.resolveBrand(empresa, domain).then(res => {
      if (!active) return
      if (res.companyId) setCompanyInput(res.companyId)
      if (res.brand) setBrand(current => ({ ...current, ...res.brand }))
    }).catch(() => {})
    return () => { active = false }
  }, [gateway, session])
  const read = useCallback(async (area: string) => session ? gateway.read(session, area) : [], [gateway, session])
  const command = useCallback((name: string, payload: Record<string, unknown>) => gateway.command(name, payload), [gateway])
  const platform = useCallback((name: string, payload: Record<string, unknown>) => gateway.platform ? gateway.platform(name, payload) : Promise.reject(new Error('Plataforma no disponible')), [gateway])
  const onSwitchCompany = useCallback(async (targetCompanyId: string) => {
    if (!session || !gateway.switchCompany) return
    const next = await gateway.switchCompany(session, targetCompanyId)
    setSession(next)
    setBrand(current => ({ name: 'Gh_easy', mark: 'N', primary: '#175f60', accent: '#bd743d', ...current, ...next.brand }))
  }, [gateway, session])

  const brandMark = brand.logoUrl
    ? <img className="brand-logo" src={brand.logoUrl} alt={`Logo ${brand.name ?? 'empresa'}`} />
    : <span className="brand-symbol">{brand.mark ?? 'N'}</span>

  if (!session) return <main className="login-layout" style={{ '--brand': brand.primary, '--accent': brand.accent } as CSSProperties}>
    <section className="login-story"><div className="brand-lockup">{brandMark}<strong>{brand.name ?? 'Gh_easy'}<span>{brand.tagline || 'Personas y operación'}</span></strong></div><div><span className="eyebrow">CADA DÍA, MÁS CLARO</span><h1>{brand.welcomeTitle || <>Tu operación,<br />en un solo lugar</>}</h1><p>{brand.welcomeSubtitle || <>Tu jornada, tus horas y tus pagos.<br />La información que necesitas, cuando la necesitas.</>}</p><div className="story-features"><span>◷ Jornada y asistencia</span><span>↗ Horas y costos</span><span>✓ Novedades y decisiones</span></div></div><small>Espacio privado de tu empresa</small></section>
    <section className="login-panel" aria-label="Acceso">{!isCloud && <span className="environment-tag">Entorno local</span>}<h2>{authMode === 'login' ? 'Bienvenido' : 'Crea tu empresa'}</h2><p>{authMode === 'login' ? 'Ingresa con tu cuenta para abrir tu espacio de trabajo.' : 'Registra tu espacio independiente y queda como Gerencia.'}</p>
      {authMode === 'login' ? <>
        <form className="login-form" onSubmit={async event => {
          event.preventDefault(); setBusy(true); setError('')
          const data = new FormData(event.currentTarget)
          try { const next = await gateway.login(String(data.get('company')).trim(), String(data.get('email')).trim(), String(data.get('password'))); setSession(next); setBrand(current => ({ ...current, ...next.brand })) }
          catch (failure) {
            const code = (failure as { code?: string }).code
            setError(code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found' ? 'El correo o la contraseña no son válidos. Usa la última clave de tu terminal.' : code === 'auth/network-request-failed' ? 'El servicio local no responde. Inicia npm run dev:local y vuelve a intentar.' : failure instanceof Error ? failure.message : 'No fue posible ingresar. Vuelve a intentar.')
          } finally { setBusy(false) }
        }}><label>Empresa<input name="company" value={companyInput} onChange={e => setCompanyInput(e.target.value)} onBlur={() => { if (gateway.resolveBrand && /^[a-z0-9-]{2,40}$/.test(companyInput.trim().toLowerCase())) { void gateway.resolveBrand(companyInput.trim().toLowerCase()).then(res => { if (res.brand) setBrand({ ...defaultBrand, ...res.brand }); else setBrand(defaultBrand) }).catch(() => {}) } }} placeholder="codigo-de-tu-empresa" autoComplete="organization" required /></label><label>Correo<input name="email" type="email" autoComplete="username" placeholder="tu.correo@empresa.com" required /></label><label>Contraseña<input name="password" type="password" autoComplete="current-password" required /></label>{error && <p className="alert error" role="alert">{error}</p>}<button className="primary-action" disabled={busy} type="submit">{busy ? 'Ingresando…' : 'Ingresar'}</button></form>
        {gateway.registerCompany && <button type="button" className="secondary-action" onClick={() => { setAuthMode('register'); setError(''); setOnboarded(null) }}>Crear espacio para mi empresa</button>}
      </> : onboarded ? <div className="login-form">
        <p className="alert" role="status">Espacio creado: <strong>{onboarded.session.companyId}</strong></p>
        <p>Enlace directo para tu equipo: <code>{`${typeof window !== 'undefined' ? window.location.origin : ''}/${onboarded.shareParam}`}</code></p>
        <button type="button" className="primary-action" onClick={() => { setSession(onboarded.session); setBrand(current => ({ ...current, ...onboarded.session.brand })); setAuthMode('login'); setOnboarded(null) }}>Entrar a mi espacio</button>
      </div> : <>
        <form className="login-form" onSubmit={async event => {
          event.preventDefault(); if (!gateway.registerCompany) return; setBusy(true); setError('')
          const data = new FormData(event.currentTarget)
          try {
            const created = await gateway.registerCompany({ companyName: regName.trim(), companyId: regSlug.trim().toLowerCase(), email: String(data.get('email')).trim(), password: String(data.get('password')), useExistingAccount: regExisting })
            setOnboarded(created)
          } catch (failure) {
            setError(failure instanceof Error ? failure.message : 'No fue posible crear tu empresa.')
          } finally { setBusy(false) }
        }}><label>Nombre de tu empresa<input required value={regName} onChange={e => { setRegName(e.target.value); if (!regSlug) setRegSlug(suggestSlug(e.target.value)) }} placeholder="Ej. Obras del Sur SAS" /></label><label>Código único (slug)<input required pattern="^[a-z0-9-]{2,40}$" value={regSlug} onChange={e => setRegSlug(e.target.value.toLowerCase())} placeholder="obras-sur" /></label><label>Correo del administrador<input name="email" type="email" required placeholder="gerencia@tuempresa.com" /></label><label>Contraseña<input name="password" type="password" required minLength={6} /></label><label className="check-label"><input type="checkbox" checked={regExisting} onChange={e => setRegExisting(e.target.checked)} /> Ya tengo una cuenta creada</label>{error && <p className="alert error" role="alert">{error}</p>}<button className="primary-action" disabled={busy} type="submit">{busy ? 'Creando espacio…' : 'Crear mi empresa'}</button></form>
        <button type="button" className="secondary-action" onClick={() => { setAuthMode('login'); setError('') }}>Ya tengo empresa, ingresar</button>
      </>}
      {!isCloud && <details className="quiet-details"><summary>Ayuda para ingresar en local</summary><p>Ejecuta <code>npm run dev:local</code> en la carpeta de la app. Usa el correo y la última clave que imprime la terminal. La empresa es alpha o beta según el correo.</p></details>}
    </section>
  </main>

  return <div className="app" style={{ '--brand': brand.primary, '--accent': brand.accent } as CSSProperties}><header className="topbar"><div className="brand-lockup">{brandMark}<strong>{brand.name ?? 'Gh_easy'}<span>{brand.tagline || 'Personas y operación'}</span></strong></div><div className="top-actions"><span className="environment-tag">{isCloud ? session.companyId : `Local · ${session.companyId}`}</span><span className="account-role">{session.profileName ?? roleLabel(session.role)}</span><button type="button" onClick={async () => { await gateway.logout(); setSession(null); setBrand(defaultBrand) }}>Cerrar sesión</button></div></header><main className="app-main"><Suspense fallback={<div className="empty-state">Abriendo tu espacio de trabajo…</div>}><Operations key={`${session.companyId}:${session.uid}`} {...session} command={command} read={read} platform={gateway.platform ? platform : undefined} onSwitchCompany={gateway.switchCompany ? onSwitchCompany : undefined} onBrandChange={value => setBrand(current => ({ ...current, ...value }))} /></Suspense></main></div>
}
