import { createHash } from 'node:crypto'

export const officialSources = [
  { key: 'ley2101', title: 'Ley 2101 de 2021', url: 'https://www1.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=166506' },
  { key: 'ley2466', title: 'Ley 2466 de 2025', url: 'https://normograma.sena.edu.co/compilacion/docs/ley_2466_2025.htm' },
  { key: 'publicaciones', title: 'Publicaciones normativas de Presidencia', url: 'https://dapre.presidencia.gov.co/normativa/Paginas/decretos.aspx' },
]

export async function checkOfficialSources(previous = [], fetcher = fetch) {
  return Promise.all(officialSources.map(async source => {
    const old = previous.find(s => s.key === source.key)
    try {
      const response = await fetcher(source.url, { signal: AbortSignal.timeout(12000) })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const html = await response.text()
      if (html.length < 500) throw new Error('Contenido incompleto')
      const content = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
      const hash = createHash('sha256').update(content).digest('hex')
      return { ...source, hash, state: old?.hash && old.hash !== hash ? 'Publicación modificada: revisión técnica pendiente' : old?.state?.startsWith('Publicación modificada') ? old.state : 'Fuente comprobada', previousHash: old?.hash ?? null }
    } catch (error) { return { ...source, hash: old?.hash ?? null, state: 'No se pudo comprobar; se conservan las vigencias verificadas', error: String(error.message) } }
  }))
}

/** Catch-up on startup, then check once per Bogotá calendar day while running. */
export function startNormativeMonitor(db) {
  let running = false
  let first = true
  const check = async () => {
    if (running) return
    running = true
    try {
      const catchUp = first
      first = false
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
      const tenants = await db.collection('tenants').listDocuments()
      const pending = []
      for (const tenant of tenants) {
        const target = tenant.collection('settings').doc('normativeMonitor')
        const old = (await target.get()).data()
        if (old?.checkedDay !== today || old?.sources?.some(s => s.error) && (catchUp || Date.now() - Date.parse(old.checkedAt) >= 3600000)) pending.push({ target, old, companyId: tenant.id })
      }
      if (!pending.length) return
      const sources = await checkOfficialSources(pending[0].old?.sources ?? [])
      for (const { target, companyId, old } of pending) {
        const tenantSources = sources.map(source => {
          const prior = old?.sources?.find(s => s.key === source.key)
          return { ...source, hash: source.error ? prior?.hash ?? null : source.hash, previousHash: prior?.hash ?? null, state: source.error ? source.state : prior?.hash && prior.hash !== source.hash || prior?.state?.includes('pendiente') ? 'Publicación modificada: revisión técnica pendiente' : 'Fuente comprobada' }
        })
        await target.set({ companyId, checkedDay: today, checkedAt: new Date().toISOString(), sources: tenantSources, state: tenantSources.some(s => s.state.includes('pendiente')) ? 'Hay publicaciones para revisión técnica' : tenantSources.some(s => s.error) ? 'Comprobación parcial' : 'Fuentes comprobadas; vigencias programadas activas' })
      }
    } catch (error) { console.error('[normas] No se completó la comprobación:', error.message) }
    finally { running = false }
  }
  void check()
  const timer = setInterval(() => { void check() }, 60_000)
  timer.unref()
  return () => clearInterval(timer)
}
