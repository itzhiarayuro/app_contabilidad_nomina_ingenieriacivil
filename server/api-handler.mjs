import { getAuth } from 'firebase-admin/auth'
import { claimMembershipByEmail } from './claim.mjs'
import { runCommand } from './commands.mjs'

/**
 * Shared HTTP handler for `/command` (or `/api/command`) and `/claim` (or `/api/claim`),
 * used by both local loopback server and Firebase Cloud Functions 2nd Gen.
 */
export async function handleApiRequest({ db, auth = getAuth(), clock = () => new Date().toISOString(), method, path, headers, body }) {
  if (method !== 'POST') throw new Error('Ruta inválida')
  const normalizedPath = String(path ?? '').replace(/^\/api/, '')
  const token = headers?.authorization?.match(/^Bearer (.+)$/)?.[1]
  if (!token) throw new Error('Auth requerida')
  const verified = await auth.verifyIdToken(token)

  if (normalizedPath === '/claim') {
    const companyId = body?.companyId
    return claimMembershipByEmail(db, companyId, { uid: verified.uid, email: verified.email }, clock)
  }

  if (normalizedPath === '/command') {
    const { command, payload } = body ?? {}
    if (!payload?.companyId) throw new Error('Empresa/comando/ID inválido')
    const member = (await db.doc(`tenants/${payload.companyId}/members/${verified.uid}`).get()).data()
    return runCommand(db, clock, { uid: verified.uid, role: member?.role, companyId: member?.companyId }, command, payload)
  }

  throw new Error('Ruta inválida')
}
