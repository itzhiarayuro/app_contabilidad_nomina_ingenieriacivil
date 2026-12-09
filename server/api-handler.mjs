import { getAuth } from 'firebase-admin/auth'
import { claimMembershipByEmail } from './claim.mjs'
import { runCommand } from './commands.mjs'
import { runPlatformCommand } from './tenants.mjs'
import { selfServiceOnboard } from './onboarding.mjs'
import { resolvePublicBrand } from './brand.mjs'

/**
 * Shared HTTP handler for `/command`, `/claim`, `/platform`, `/onboard`, and `GET /brand`
 * (with or without `/api` prefix), used by both local loopback server and Firebase Cloud Functions 2nd Gen.
 */
export async function handleApiRequest({ db, auth, clock = () => new Date().toISOString(), method, path, headers, body }) {
  const parsedUrl = new URL(String(path ?? '/'), 'http://localhost')
  const normalizedPath = parsedUrl.pathname.replace(/^\/api/, '')

  if (method === 'GET' && normalizedPath === '/brand') {
    return resolvePublicBrand({
      db,
      empresa: parsedUrl.searchParams.get('empresa') ?? '',
      domain: parsedUrl.searchParams.get('domain') ?? '',
    })
  }

  if (method !== 'POST') throw new Error('Ruta inválida')
  const token = headers?.authorization?.match(/^Bearer (.+)$/)?.[1]
  if (!token) throw new Error('Auth requerida')
  const verified = await (auth ?? getAuth()).verifyIdToken(token)

  if (normalizedPath === '/claim') {
    const companyId = body?.companyId
    return claimMembershipByEmail(db, companyId, { uid: verified.uid, email: verified.email }, clock)
  }

  if (normalizedPath === '/platform') {
    const { command, payload } = body ?? {}
    return runPlatformCommand({ db, clock, uid: verified.uid, email: verified.email, command, payload })
  }

  if (normalizedPath === '/onboard') {
    return selfServiceOnboard({ db, clock, uid: verified.uid, email: verified.email, payload: body ?? {} })
  }

  if (normalizedPath === '/command') {
    const { command, payload } = body ?? {}
    if (!payload?.companyId) throw new Error('Empresa/comando/ID inválido')
    const member = (await db.doc(`tenants/${payload.companyId}/members/${verified.uid}`).get()).data()
    return runCommand(db, clock, { uid: verified.uid, role: member?.role, companyId: member?.companyId }, command, payload)
  }

  throw new Error('Ruta inválida')
}
