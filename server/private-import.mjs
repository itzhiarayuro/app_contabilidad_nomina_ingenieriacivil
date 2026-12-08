/** Additive import: startup never replaces a reviewed record. */
export async function ensurePrivateCase(db, companyId, data, documents) {
  return db.runTransaction(async tx => {
    const ref = db.doc(`tenants/${companyId}/pilotCases/${data.id}`)
    const existing = await tx.get(ref)
    const refs = documents.map(document => db.doc(`tenants/${companyId}/pilotDocuments/${document.sourceId}`))
    const snapshots = []
    for (const ref of refs) snapshots.push(await tx.get(ref))
    if (!existing.exists) tx.create(ref, { ...data, companyId })
    else if (data.method === 'punch-recalculation-v2' && !existing.data().revision && !existing.data().updatedAt) {
      tx.update(ref, { days: data.days, method: data.method })
    }
    for (const [index, document] of documents.entries()) if (!snapshots[index].exists) tx.create(refs[index], { ...document, companyId, caseId: data.id, ownerUid: data.ownerUid })
    return existing.exists ? existing.data() : data
  })
}
