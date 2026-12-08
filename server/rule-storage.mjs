import { baselinePolicy, pendingRules } from '../shared/rules.mjs'

export async function ensureEnginePolicy(db, companyId, now) {
  const ref = db.doc(`tenants/${companyId}/versions/baseline-engine-policy`)
  const pending = db.doc(`tenants/${companyId}/versions/baseline-pending-rules`)
  await db.runTransaction(async tx => {
    const engineExists = (await tx.get(ref)).exists
    const pendingExists = (await tx.get(pending)).exists
    if (!engineExists) tx.create(ref, { id: ref.id, companyId, key: 'enginePolicy', value: baselinePolicy, validFrom: '0001-01-01', createdAt: now, actorUid: 'migration-existing-code', actorLabel: 'Migración del código existente', state: 'Pendiente de validación legal', source: 'shared/calculation.mjs@52f9fb5', reason: 'Traslado literal de parámetros existentes; no constituye aprobación jurídica.' })
    if (!pendingExists) tx.create(pending, { id: pending.id, companyId, key: 'pendingRules', value: pendingRules, validFrom: '0001-01-01', createdAt: now, actorUid: 'migration-missing-rules', state: 'Pendiente de validación legal', reason: 'Reglas ausentes: sin valores inventados ni aplicación en cálculos.' })
  })
}
