export const COMPANY_FIXTURE = {
  employerLabel: 'Ingeniería Civil y Ambiental',
  projectLabel: 'Marinilla',
  siteLabel: 'Oficina',
  sites: [
    ['oficina', 'Oficina'],
    ['gerencia-operaciones', 'Gerencia Operaciones'],
    ['campo', 'Campo']
  ]
}

export async function ensureCompanyFixture(db, companyId) {
  const now = new Date().toISOString()
  const employerLabel = COMPANY_FIXTURE.employerLabel
  const employers = await db.collection(`tenants/${companyId}/employers`).where('label', '==', employerLabel).limit(1).get()
  if (employers.empty) {
    await db.doc(`tenants/${companyId}/employers/ingenieria-civil-y-ambiental`).set({ id: 'ingenieria-civil-y-ambiental', companyId, label: employerLabel, description: '', revision: 0, createdAt: now })
  }
  const projectId = 'marinilla'
  if (!(await db.doc(`tenants/${companyId}/projects/${projectId}`).get()).exists) {
    await db.doc(`tenants/${companyId}/projects/${projectId}`).set({ id: projectId, companyId, label: COMPANY_FIXTURE.projectLabel, description: 'Proyecto Marinilla', revision: 0, createdAt: now })
  }
  for (const [id, label] of COMPANY_FIXTURE.sites) {
    if (!(await db.doc(`tenants/${companyId}/sites/${id}`).get()).exists) {
      await db.doc(`tenants/${companyId}/sites/${id}`).set({ id, companyId, label, description: '', revision: 0, createdAt: now })
    }
  }
  return COMPANY_FIXTURE
}
