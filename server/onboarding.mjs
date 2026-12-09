const tenantIdPattern = /^[a-z0-9-]{2,40}$/
const reservedTenantIds = new Set(['admin', 'api', 'platform', 'system', 'null', 'undefined', 'root'])
const eventIdPattern = /^[a-zA-Z0-9-]{1,100}$/

export async function selfServiceOnboard({ db, clock = () => new Date().toISOString(), uid, email, payload = {} }) {
  if (!uid) throw new Error('Usuario autenticado requerido')
  const companyId = String(payload.companyId ?? '').trim().toLowerCase()
  if (!tenantIdPattern.test(companyId) || reservedTenantIds.has(companyId)) {
    throw new Error('Código de empresa inválido o reservado (usa 2-40 caracteres: a-z, 0-9, guion)')
  }
  const companyName = String(payload.companyName ?? '').trim()
  if (!companyName || companyName.length < 2 || companyName.length > 120) {
    throw new Error('Nombre de empresa obligatorio (2-120 caracteres)')
  }
  const adminName = String(payload.adminName ?? email ?? uid).trim().slice(0, 120)
  const now = clock()
  if (!Number.isFinite(Date.parse(now))) throw new Error('Reloj explícito inválido')

  const tenantRef = db.doc(`tenants/${companyId}`)
  const existing = await tenantRef.get()
  const existingCols = await tenantRef.listCollections()
  if (existing.exists || existingCols.length > 0) {
    throw new Error('Ya existe una empresa con ese código; elige otro')
  }

  const mark = companyName.replace(/[^a-zA-Z0-9]/g, '').slice(0, 2).toUpperCase() || 'N'
  const brand = {
    name: companyName,
    mark,
    primary: '#175f60',
    accent: '#bd743d',
    tagline: 'Personas y operación',
    welcomeTitle: `Bienvenido a ${companyName}`,
    welcomeSubtitle: 'Tu jornada, tus horas y tus pagos en un solo lugar.',
    logoUrl: '',
  }

  const batch = db.batch()
  batch.set(tenantRef, {
    id: companyId,
    name: companyName,
    slug: companyId,
    status: 'active',
    onboardingMode: 'self-service',
    createdAt: now,
    updatedAt: now,
    createdBy: uid,
  })
  batch.set(db.doc(`tenants/${companyId}/settings/brand`), {
    companyId,
    value: brand,
    updatedAt: now,
  })
  batch.set(db.doc(`tenants/${companyId}/employers/principal`), {
    id: 'principal',
    companyId,
    label: companyName,
    description: 'Empresa principal',
    revision: 1,
    createdAt: now,
  })
  batch.set(db.doc(`tenants/${companyId}/members/${uid}`), {
    uid,
    companyId,
    role: 'Gerencia',
    label: adminName,
    email: String(email ?? '').trim().toLowerCase(),
    status: 'active',
    createdAt: now,
  })
  if (eventIdPattern.test(payload.eventId ?? '')) {
    batch.set(db.doc(`platformAudit/${payload.eventId}`), {
      id: payload.eventId,
      command: 'selfServiceOnboard',
      companyId,
      actorUid: uid,
      at: now,
      result: { companyId, name: companyName, role: 'Gerencia' },
    })
  }
  await batch.commit()

  return {
    companyId,
    slug: companyId,
    name: companyName,
    role: 'Gerencia',
    shareParam: `?empresa=${companyId}`,
    brand,
  }
}
