const tenantIdPattern = /^[a-z0-9-]{2,40}$/
const eventIdPattern = /^[a-zA-Z0-9-]{1,100}$/
const BATCH_LIMIT = 400

const requireText = (value, label) => {
  if (typeof value !== 'string' || !value.trim() || value.length > 500) {
    throw new Error(`${label} obligatorio`)
  }
}

const requireTenantId = (value, label = 'ID de empresa') => {
  if (typeof value !== 'string' || !tenantIdPattern.test(value)) {
    throw new Error(`${label} inválido (usa 2-40 caracteres: a-z, 0-9, guion)`)
  }
  return value
}

export async function assertPlatformAdmin(db, uid) {
  if (!uid) throw new Error('Superadministrador de plataforma requerido')
  const snap = await db.doc(`platformAdmins/${uid}`).get()
  if (!snap.exists || snap.data()?.active !== true) {
    throw new Error('Requiere autorización de Superadministrador de plataforma (platformAdmins)')
  }
  return snap.data()
}

/**
 * Recursively collects all documents under `tenants/{companyId}` (including nested subcollections
 * such as `importBatches/{id}/rows` and `importFiles/{sha256}/chunks`).
 */
export async function walkTenantTree(db, companyId) {
  const rootRef = db.doc(`tenants/${companyId}`)
  const rootPrefix = `tenants/${companyId}/`
  const docs = []
  const areaCounts = new Map()

  async function walk(docRef) {
    const collections = await docRef.listCollections()
    for (const col of collections) {
      const docRefs = await col.listDocuments()
      for (const itemRef of docRefs) {
        const snap = await itemRef.get()
        if (snap.exists) {
          const relPath = itemRef.path.slice(rootPrefix.length)
          const area = relPath.split('/')[0]
          areaCounts.set(area, (areaCounts.get(area) ?? 0) + 1)
          docs.push({ relPath, area, data: snap.data(), ref: itemRef })
        }
        await walk(itemRef)
      }
    }
  }

  await walk(rootRef)
  return { docs, areaCounts }
}

async function commitInBatches(db, operations) {
  for (let offset = 0; offset < operations.length; offset += BATCH_LIMIT) {
    const batch = db.batch()
    for (const op of operations.slice(offset, offset + BATCH_LIMIT)) {
      if (op.type === 'set') batch.set(op.ref, op.data, op.options)
      else if (op.type === 'delete') batch.delete(op.ref)
    }
    await batch.commit()
  }
}

function rewriteCompanyId(data, targetCompanyId) {
  const next = structuredClone(data)
  if (next && typeof next === 'object' && 'companyId' in next) {
    next.companyId = targetCompanyId
  }
  return next
}

export async function runPlatformCommand({ db, clock = () => new Date().toISOString(), uid, email, command, payload = {} }) {
  await assertPlatformAdmin(db, uid)
  const now = clock()
  if (!Number.isFinite(Date.parse(now))) throw new Error('Reloj explícito inválido')

  if (command === 'listTenants') {
    const refs = await db.collection('tenants').listDocuments()
    const tenants = await Promise.all(
      refs.map(async ref => {
        const snap = await ref.get()
        const data = snap.exists ? snap.data() : {}
        const membersSnap = await ref.collection('members').get()
        return {
          id: ref.id,
          name: data.name ?? ref.id,
          slug: data.slug ?? ref.id,
          status: data.status ?? 'active',
          notes: data.notes ?? '',
          hasMetadata: snap.exists,
          memberCount: membersSnap.size,
          createdAt: data.createdAt ?? null,
          updatedAt: data.updatedAt ?? null,
        }
      }),
    )
    tenants.sort((a, b) => a.id.localeCompare(b.id))
    return { tenants }
  }

  if (command === 'createTenant') {
    const companyId = requireTenantId(payload.companyId)
    requireText(payload.name, 'Nombre visible')
    const slug = payload.slug ? requireTenantId(payload.slug, 'Slug') : companyId
    const ref = db.doc(`tenants/${companyId}`)
    const existing = await ref.get()
    const existingCols = await ref.listCollections()
    if (existing.exists || existingCols.length > 0) {
      throw new Error('Ya existe una empresa con ese identificador')
    }
    const tenantDoc = {
      id: companyId,
      name: payload.name.trim(),
      slug,
      status: payload.status === 'archived' ? 'archived' : 'active',
      notes: String(payload.notes ?? '').trim().slice(0, 500),
      createdAt: now,
      updatedAt: now,
      createdBy: uid,
    }
    const brandValue = { name: tenantDoc.name, mark: tenantDoc.name.slice(0, 2).toUpperCase() || 'N', primary: '#175f60', accent: '#bd743d' }
    await commitInBatches(db, [
      { type: 'set', ref, data: tenantDoc },
      { type: 'set', ref: db.doc(`tenants/${companyId}/settings/brand`), data: { companyId, value: brandValue, updatedAt: now } },
      { type: 'set', ref: db.doc(`tenants/${companyId}/members/${uid}`), data: { uid, companyId, role: 'Superadministrador', label: email ?? uid, email: email ?? '', status: 'active', createdAt: now } },
    ])
    if (eventIdPattern.test(payload.eventId ?? '')) {
      await db.doc(`platformAudit/${payload.eventId}`).set({ id: payload.eventId, command, companyId, actorUid: uid, at: now, result: tenantDoc })
    }
    return tenantDoc
  }

  if (command === 'updateTenant') {
    const companyId = requireTenantId(payload.companyId)
    requireText(payload.name, 'Nombre visible')
    const slug = payload.slug ? requireTenantId(payload.slug, 'Slug') : companyId
    const status = payload.status === 'archived' ? 'archived' : 'active'
    const ref = db.doc(`tenants/${companyId}`)
    const snap = await ref.get()
    const cols = await ref.listCollections()
    if (!snap.exists && cols.length === 0) throw new Error('Empresa inexistente')
    const prev = snap.exists ? snap.data() : {}
    const updated = {
      id: companyId,
      name: payload.name.trim(),
      slug,
      status,
      notes: String(payload.notes ?? prev.notes ?? '').trim().slice(0, 500),
      createdAt: prev.createdAt ?? now,
      updatedAt: now,
      createdBy: prev.createdBy ?? uid,
    }
    const ops = [{ type: 'set', ref, data: updated, options: { merge: true } }]
    if (payload.syncBrandName) {
      const brandRef = db.doc(`tenants/${companyId}/settings/brand`)
      const brandSnap = await brandRef.get()
      const prevBrand = brandSnap.exists ? brandSnap.data().value ?? {} : {}
      ops.push({
        type: 'set',
        ref: brandRef,
        data: { companyId, value: { mark: 'N', primary: '#175f60', accent: '#bd743d', ...prevBrand, name: updated.name }, updatedAt: now },
        options: { merge: true },
      })
    }
    await commitInBatches(db, ops)
    if (eventIdPattern.test(payload.eventId ?? '')) {
      await db.doc(`platformAudit/${payload.eventId}`).set({ id: payload.eventId, command, companyId, actorUid: uid, at: now, result: updated })
    }
    return updated
  }

  if (command === 'previewTenantMigration') {
    const sourceCompanyId = requireTenantId(payload.sourceCompanyId, 'Empresa origen')
    const targetCompanyId = requireTenantId(payload.targetCompanyId, 'Empresa destino')
    if (sourceCompanyId === targetCompanyId) throw new Error('El origen y destino deben ser distintos')
    const sourceTree = await walkTenantTree(db, sourceCompanyId)
    const targetRef = db.doc(`tenants/${targetCompanyId}`)
    const targetSnap = await targetRef.get()
    const targetTree = await walkTenantTree(db, targetCompanyId)
    const targetPaths = new Set(targetTree.docs.map(d => d.relPath))

    const areas = new Set([...sourceTree.areaCounts.keys(), ...targetTree.areaCounts.keys()])
    const collections = [...areas]
      .sort((a, b) => a.localeCompare(b))
      .map(area => {
        const sourceDocs = sourceTree.docs.filter(d => d.area === area)
        const collisions = sourceDocs.filter(d => targetPaths.has(d.relPath)).length
        return {
          area,
          sourceCount: sourceTree.areaCounts.get(area) ?? 0,
          targetCount: targetTree.areaCounts.get(area) ?? 0,
          collisions,
        }
      })
    const totalCollisions = collections.reduce((sum, row) => sum + row.collisions, 0)
    return {
      sourceCompanyId,
      targetCompanyId,
      targetExists: targetSnap.exists || targetTree.docs.length > 0,
      totalDocs: sourceTree.docs.length,
      totalCollisions,
      canProceedWithoutOverwrite: totalCollisions === 0,
      collections,
    }
  }

  if (command === 'migrateTenant') {
    if (!eventIdPattern.test(payload.eventId ?? '')) throw new Error('eventId inválido')
    const auditRef = db.doc(`platformAudit/${payload.eventId}`)
    const existingAudit = await auditRef.get()
    if (existingAudit.exists) {
      if (existingAudit.data().actorUid !== uid || existingAudit.data().command !== command) {
        throw new Error('Identificador utilizado por otro actor u otro comando')
      }
      return existingAudit.data().result
    }

    const sourceCompanyId = requireTenantId(payload.sourceCompanyId, 'Empresa origen')
    const targetCompanyId = requireTenantId(payload.targetCompanyId, 'Empresa destino')
    if (sourceCompanyId === targetCompanyId) throw new Error('El origen y destino deben ser distintos')
    const mode = payload.mode === 'move' ? 'move' : 'copy'
    const conflictStrategy = ['fail', 'skip', 'overwrite'].includes(payload.conflictStrategy) ? payload.conflictStrategy : 'fail'
    requireText(payload.reason, 'Motivo de migración')

    const sourceTree = await walkTenantTree(db, sourceCompanyId)
    if (sourceTree.docs.length === 0) throw new Error('La empresa origen no tiene datos para migrar')

    const targetRef = db.doc(`tenants/${targetCompanyId}`)
    const targetSnap = await targetRef.get()
    const targetTree = await walkTenantTree(db, targetCompanyId)
    const targetPaths = new Set(targetTree.docs.map(d => d.relPath))
    const collisions = sourceTree.docs.filter(d => targetPaths.has(d.relPath))
    if (conflictStrategy === 'fail' && collisions.length > 0) {
      throw new Error(`Existen ${collisions.length} colisión(es) en ${targetCompanyId}; elige omitir o sobrescribir para continuar`)
    }

    const writeOps = []
    if (!targetSnap.exists) {
      const targetName = typeof payload.targetName === 'string' && payload.targetName.trim() ? payload.targetName.trim() : targetCompanyId
      writeOps.push({
        type: 'set',
        ref: targetRef,
        data: { id: targetCompanyId, name: targetName, slug: targetCompanyId, status: 'active', notes: `Migrada desde ${sourceCompanyId}`, createdAt: now, updatedAt: now, createdBy: uid },
      })
    }

    let migratedCount = 0
    let skippedCount = 0
    for (const item of sourceTree.docs) {
      if (conflictStrategy === 'skip' && targetPaths.has(item.relPath)) {
        skippedCount += 1
        continue
      }
      writeOps.push({
        type: 'set',
        ref: db.doc(`tenants/${targetCompanyId}/${item.relPath}`),
        data: rewriteCompanyId(item.data, targetCompanyId),
      })
      migratedCount += 1
    }

    const hasOperatorMember = sourceTree.docs.some(d => d.relPath === `members/${uid}`) || targetPaths.has(`members/${uid}`)
    if (!hasOperatorMember) {
      writeOps.push({
        type: 'set',
        ref: db.doc(`tenants/${targetCompanyId}/members/${uid}`),
        data: { uid, companyId: targetCompanyId, role: 'Superadministrador', label: email ?? uid, email: email ?? '', status: 'active', createdAt: now },
      })
    }

    await commitInBatches(db, writeOps)

    if (mode === 'move') {
      const verifyTree = await walkTenantTree(db, targetCompanyId)
      const verifyPaths = new Set(verifyTree.docs.map(d => d.relPath))
      for (const item of sourceTree.docs) {
        if (!verifyPaths.has(item.relPath)) {
          throw new Error(`Verificación fallida antes de limpiar origen: falta ${item.relPath} en destino`)
        }
      }
      const deleteOps = [...sourceTree.docs]
        .sort((a, b) => b.relPath.split('/').length - a.relPath.split('/').length)
        .map(item => ({ type: 'delete', ref: item.ref }))
      const srcMeta = await db.doc(`tenants/${sourceCompanyId}`).get()
      if (srcMeta.exists) deleteOps.push({ type: 'delete', ref: srcMeta.ref })
      await commitInBatches(db, deleteOps)
    }

    const result = {
      sourceCompanyId,
      targetCompanyId,
      mode,
      conflictStrategy,
      migratedCount,
      skippedCount,
      nextCompanyId: mode === 'move' ? targetCompanyId : sourceCompanyId,
    }
    await auditRef.set({ id: payload.eventId, command, sourceCompanyId, targetCompanyId, reason: payload.reason.trim(), actorUid: uid, at: now, result })
    return result
  }

  if (command === 'deleteTenant') {
    if (!eventIdPattern.test(payload.eventId ?? '')) throw new Error('eventId inválido')
    const companyId = requireTenantId(payload.companyId)
    if (payload.confirmCompanyId !== companyId) {
      throw new Error('Confirmación inválida: escribe exactamente el ID de la empresa a eliminar')
    }
    if (payload.activeCompanyId && payload.activeCompanyId === companyId) {
      throw new Error('No puedes eliminar la empresa de tu sesión activa actual')
    }
    requireText(payload.reason, 'Motivo de eliminación')
    const tree = await walkTenantTree(db, companyId)
    const ref = db.doc(`tenants/${companyId}`)
    const meta = await ref.get()
    if (!meta.exists && tree.docs.length === 0) throw new Error('Empresa inexistente')
    const deleteOps = [...tree.docs]
      .sort((a, b) => b.relPath.split('/').length - a.relPath.split('/').length)
      .map(item => ({ type: 'delete', ref: item.ref }))
    if (meta.exists) deleteOps.push({ type: 'delete', ref })
    await commitInBatches(db, deleteOps)
    const result = { deleted: true, companyId, removedDocs: tree.docs.length }
    await db.doc(`platformAudit/${payload.eventId}`).set({ id: payload.eventId, command, companyId, reason: payload.reason.trim(), actorUid: uid, at: now, result })
    return result
  }

  throw new Error('Comando de plataforma inválido')
}
