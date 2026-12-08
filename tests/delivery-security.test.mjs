import { before, after, test } from 'node:test'
import { readFileSync } from 'node:fs'
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { getDoc, getDocs, setDoc, collection, doc, query, where } from 'firebase/firestore'
let env
const path = (company, area, id) => `tenants/${company}/${area}/${id}`
before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-delivery-permissions', firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 } })
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore()
    for (const role of ['Empleado', 'GH', 'Gerencia', 'Superadministrador', 'Abogado', 'Supervisor']) await setDoc(doc(db, path('alpha', 'members', role)), { uid: role, role, companyId: 'alpha', status: 'active' })
    for (const company of ['alpha', 'beta']) for (const area of ['versions', 'ruleProposals', 'ruleReviews', 'pilotCases', 'pilotDocuments']) await setDoc(doc(db, path(company, area, 'sample')), { companyId: company, ownerUid: 'other', value: 19 })
  })
})
after(async () => { await env?.cleanup() })
test('reglas: solo personal autorizado lee; nadie escribe directamente y abogado no lee expedientes', async () => {
  for (const role of ['GH', 'Gerencia', 'Superadministrador', 'Abogado']) {
    const db = env.authenticatedContext(role).firestore()
    for (const area of ['versions', 'ruleProposals', 'ruleReviews']) {
      await assertSucceeds(getDocs(query(collection(db, 'tenants/alpha', area), where('companyId', '==', 'alpha'))))
      await assertFails(setDoc(doc(db, path('alpha', area, 'forged')), { companyId: 'alpha' }))
    }
    await assertFails(getDoc(doc(db, path('beta', 'versions', 'sample'))))
  }
  for (const role of ['Empleado', 'Supervisor']) await assertFails(getDoc(doc(env.authenticatedContext(role).firestore(), path('alpha', 'versions', 'sample'))))
  await assertFails(getDoc(doc(env.authenticatedContext('Abogado').firestore(), path('alpha', 'pilotCases', 'sample'))))
  await assertSucceeds(getDoc(doc(env.authenticatedContext('Superadministrador').firestore(), path('alpha', 'pilotCases', 'sample'))))
  await assertFails(getDoc(doc(env.authenticatedContext('Superadministrador').firestore(), path('alpha', 'pilotDocuments', 'sample'))))
})
