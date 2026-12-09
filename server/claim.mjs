const OWNER_SCOPED_AREAS = [
  'people',
  'pilotCases',
  'operationalFacts',
  'events',
  'anomalies',
  'consents',
  'payments',
  'medical',
  'contracts',
  'schedules',
  'obligations',
  'projectAssignments',
]

export const normalizeEmail = email => String(email ?? '').trim().toLowerCase()

/**
 * Binds a newly-created Firebase Auth user (by verified token email) to a pre-seeded
 * `tenants/{companyId}/emailBindings/{email}` record and re-points any legacy `ownerUid`.
 */
export async function claimMembershipByEmail(db, companyId, user, clock = () => new Date().toISOString()) {
  if (!/^[a-z0-9-]{1,40}$/.test(companyId ?? '')) throw new Error('Empresa inválida')
  const uid = String(user?.uid ?? '').trim()
  const email = normalizeEmail(user?.email)
  if (!uid || !email) throw new Error('Usuario sin correo válido')

  const now = clock()
  const memberRef = db.doc(`tenants/${companyId}/members/${uid}`)
  const bindingRef = db.doc(`tenants/${companyId}/emailBindings/${email}`)

  return db.runTransaction(async tx => {
    const existingMember = await tx.get(memberRef)
    if (existingMember.exists && existingMember.data()?.status === 'active') {
      return { claimed: false, alreadyMember: true, role: existingMember.data().role, companyId, uid }
    }

    const bindingSnap = await tx.get(bindingRef)
    if (!bindingSnap.exists || bindingSnap.data()?.status !== 'active') {
      return { claimed: false, reason: 'no_binding', companyId, uid }
    }

    const binding = bindingSnap.data()
    if (binding.claimedByUid && binding.claimedByUid !== uid) {
      throw new Error('Este correo ya fue vinculado a otra cuenta')
    }

    const refsToRelink = []
    if (binding.legacyOwnerUid) {
      for (const area of OWNER_SCOPED_AREAS) {
        const snap = await tx.get(db.collection(`tenants/${companyId}/${area}`).where('ownerUid', '==', binding.legacyOwnerUid))
        for (const item of snap.docs) refsToRelink.push(item.ref)
      }
    }
    if (binding.personId) {
      const personRef = db.doc(`tenants/${companyId}/people/${binding.personId}`)
      const personSnap = await tx.get(personRef)
      if (personSnap.exists && !refsToRelink.some(ref => ref.path === personRef.path)) {
        refsToRelink.push(personRef)
      }
    }

    const memberData = {
      uid,
      companyId,
      role: binding.role,
      label: binding.label ?? email,
      email,
      status: 'active',
      claimedAt: now,
    }
    if (binding.personId) memberData.personId = binding.personId
    if (binding.profileName) memberData.profileName = binding.profileName
    if (binding.allowedAreas) memberData.allowedAreas = binding.allowedAreas
    if (binding.allowedCommands) memberData.allowedCommands = binding.allowedCommands

    tx.set(memberRef, memberData)
    if (binding.isPlatformAdmin === true) {
      tx.set(db.doc(`platformAdmins/${uid}`), { uid, email, active: true, createdAt: now, updatedAt: now }, { merge: true })
    }
    for (const ref of refsToRelink) {
      tx.update(ref, { ownerUid: uid })
    }
    tx.update(bindingRef, { claimedByUid: uid, claimedAt: now })

    return { claimed: true, role: binding.role, companyId, uid, relinkedCount: refsToRelink.length }
  })
}
