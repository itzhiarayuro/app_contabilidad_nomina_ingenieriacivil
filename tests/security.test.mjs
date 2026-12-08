import { readFileSync } from 'node:fs'
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { doc, getDoc, getDocs, collection, query, where, setDoc, updateDoc, deleteDoc } from 'firebase/firestore'

let env
const projectId = 'demo-identity-corte-02'
const firestorePort = Number(process.env.FIRESTORE_TEST_PORT ?? 8080)
const tenant = (company, area, id) => `tenants/${company}/${area}/${id}`
const client = (uid, email = `${uid}@example.invalid`) =>
  env.authenticatedContext(uid, { email, email_verified: true }).firestore()

test('Auth Emulator responde localmente sin proyecto cloud', async () => {
  const response = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-local-only', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: `fixture-${crypto.randomUUID()}@example.invalid`, password: crypto.randomUUID(), returnSecureToken: true }),
  })
  assert.equal(response.status, 200)
  assert.ok((await response.json()).idToken)
})

before(async () => {
  env = await initializeTestEnvironment({
    projectId,
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: firestorePort },
  })
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore()
    for (const [uid, role, company] of [
      ['employee-a', 'Empleado', 'alpha'], ['employee-a2', 'Empleado', 'alpha'], ['supervisor-a', 'Supervisor', 'alpha'],
      ['gh-a', 'GH', 'alpha'], ['manager-a', 'Gerencia', 'alpha'],
      ['employee-b', 'Empleado', 'beta'], ['gh-b', 'GH', 'beta'],
    ]) {
      await setDoc(doc(db, tenant(company, 'members', uid)), { role, uid, companyId: company, status: 'active' })
    }
    for (const company of ['alpha', 'beta']) {
      const ownerUid = company === 'alpha' ? 'employee-a' : 'employee-b'
      for (const area of ['people', 'operationalFacts', 'compensation', 'medical']) {
        await setDoc(doc(db, tenant(company, area, ownerUid)), { ownerUid, companyId: company, note: 'FICTIONAL' })
      }
    }
    await setDoc(doc(db, tenant('alpha', 'people', 'employee-a2')), { ownerUid: 'employee-a2', companyId: 'alpha', note: 'FICTIONAL' })
    await setDoc(doc(db, tenant('alpha', 'invitations', 'invite-demo')), { email: 'guest@example.invalid', role: 'Empleado', status: 'pending' })
    await setDoc(doc(db, 'platformAdmins/admin-demo'), { active: true })
  })
})
after(async () => { await env?.cleanup() })

test('expedientes: solo dueño/GH/Gerencia, documentos solo GH y perfil limitado sin acceso directo', async () => {
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore()
    await setDoc(doc(db, tenant('alpha', 'pilotCases', 'private-case')), { companyId: 'alpha', ownerUid: 'employee-a', name: 'Fixture anónimo' })
    await setDoc(doc(db, tenant('alpha', 'pilotDocuments', 'private-doc')), { companyId: 'alpha', ownerUid: 'employee-a', paragraphs: ['Solo prueba'] })
    await setDoc(doc(db, tenant('alpha', 'members', 'limited-reader')), { companyId: 'alpha', uid: 'limited-reader', role: 'GH', status: 'active', allowedAreas: ['events'] })
  })
  await assertSucceeds(getDoc(doc(client('employee-a'), tenant('alpha', 'pilotCases', 'private-case'))))
  await assertSucceeds(getDoc(doc(client('gh-a'), tenant('alpha', 'pilotDocuments', 'private-doc'))))
  await assertSucceeds(getDoc(doc(client('manager-a'), tenant('alpha', 'pilotCases', 'private-case'))))
  await assertFails(getDoc(doc(client('employee-a2'), tenant('alpha', 'pilotCases', 'private-case'))))
  await assertFails(getDoc(doc(client('manager-a'), tenant('alpha', 'pilotDocuments', 'private-doc'))))
  await assertFails(getDoc(doc(client('limited-reader'), tenant('alpha', 'pilotCases', 'private-case'))))
})

test('empleado solo lee su ficha y hechos; no ve otras personas ni otro tenant', async () => {
  const db = client('employee-a')
  await assertSucceeds(getDoc(doc(db, tenant('alpha', 'people', 'employee-a'))))
  await assertSucceeds(getDoc(doc(db, tenant('alpha', 'operationalFacts', 'employee-a'))))
  await assertFails(getDoc(doc(db, tenant('alpha', 'people', 'employee-a2'))))
  await assertFails(getDoc(doc(db, tenant('beta', 'people', 'employee-b'))))
  await assertFails(getDocs(collection(db, 'tenants/beta/operationalFacts')))
  await assertFails(getDocs(collection(db, 'tenants/alpha/people')))
  await assertSucceeds(getDocs(query(collection(db, 'tenants/alpha/people'), where('ownerUid', '==', 'employee-a'), where('companyId', '==', 'alpha'))))
})

test('supervisor solo consulta hechos de su empresa, no salud ni compensación', async () => {
  const db = client('supervisor-a')
  await assertSucceeds(getDoc(doc(db, tenant('alpha', 'operationalFacts', 'employee-a'))))
  await assertFails(getDoc(doc(db, tenant('alpha', 'people', 'employee-a'))))
  await assertFails(getDoc(doc(db, tenant('alpha', 'compensation', 'employee-a'))))
  await assertFails(getDoc(doc(db, tenant('alpha', 'medical', 'employee-a'))))
  await assertFails(getDoc(doc(db, tenant('beta', 'operationalFacts', 'employee-b'))))
})

test('GH y Gerencia difieren en salud; ninguno cruza empresa', async () => {
  await assertSucceeds(getDoc(doc(client('gh-a'), tenant('alpha', 'medical', 'employee-a'))))
  await assertSucceeds(getDoc(doc(client('gh-a'), tenant('alpha', 'compensation', 'employee-a'))))
  await assertSucceeds(getDoc(doc(client('manager-a'), tenant('alpha', 'compensation', 'employee-a'))))
  await assertFails(getDoc(doc(client('manager-a'), tenant('alpha', 'medical', 'employee-a'))))
  await assertFails(getDoc(doc(client('gh-b'), tenant('alpha', 'medical', 'employee-a'))))
  await assertFails(getDocs(collection(client('gh-b'), 'tenants/alpha/medical')))
})

test('Super Admin no hereda datos laborales y anónimo no tiene acceso', async () => {
  await assertSucceeds(getDoc(doc(client('admin-demo'), 'platformAdmins/admin-demo')))
  await assertFails(getDoc(doc(client('admin-demo'), tenant('alpha', 'people', 'employee-a'))))
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), tenant('alpha', 'people', 'employee-a'))))
})

test('superadministrador de empresa no consulta soportes médicos', async () => {
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore()
    await setDoc(doc(db, tenant('alpha', 'members', 'superadmin-a')), { companyId: 'alpha', uid: 'superadmin-a', role: 'Superadministrador', status: 'active' })
    await setDoc(doc(db, tenant('alpha', 'pilotDocuments', 'medical-fixture')), { companyId: 'alpha', ownerUid: 'employee-a', paragraphs: ['FICTIONAL'] })
  })
  await assertSucceeds(getDoc(doc(client('superadmin-a'), tenant('alpha', 'people', 'employee-a'))))
  await assertFails(getDoc(doc(client('superadmin-a'), tenant('alpha', 'medical', 'employee-a'))))
  await assertFails(getDoc(doc(client('superadmin-a'), tenant('alpha', 'pilotDocuments', 'medical-fixture'))))
})

test('invitación requiere correo verificado exacto, no concede membresía ni permite listar', async () => {
  await assertSucceeds(getDoc(doc(client('guest', 'guest@example.invalid'), tenant('alpha', 'invitations', 'invite-demo'))))
  await assertFails(getDoc(doc(client('employee-a'), tenant('alpha', 'invitations', 'invite-demo'))))
  await assertFails(getDocs(collection(client('guest', 'guest@example.invalid'), 'tenants/alpha/invitations')))
  await assertFails(getDoc(doc(env.authenticatedContext('guest', { email: 'guest@example.invalid', email_verified: false }).firestore(), tenant('alpha', 'invitations', 'invite-demo'))))
  await assertFails(getDoc(doc(client('guest', 'guest@example.invalid'), tenant('alpha', 'members', 'guest'))))
})

test('ningún cliente se autoasigna rol ni modifica identidad o hechos', async () => {
  const db = client('employee-a')
  await assertSucceeds(getDoc(doc(db, tenant('alpha', 'members', 'employee-a'))))
  await assertFails(setDoc(doc(db, tenant('alpha', 'members', 'employee-a')), { role: 'Gerencia', status: 'active' }))
  await assertFails(updateDoc(doc(db, tenant('alpha', 'members', 'employee-a')), { role: 'GH' }))
  await assertFails(deleteDoc(doc(db, tenant('alpha', 'members', 'employee-a'))))
  await assertFails(setDoc(doc(db, tenant('beta', 'members', 'employee-a')), { role: 'Gerencia', status: 'active' }))
  await assertFails(setDoc(doc(db, tenant('alpha', 'invitations', 'forged')), { email: 'x@example.invalid', role: 'Gerencia' }))
  await assertFails(setDoc(doc(db, tenant('alpha', 'operationalFacts', 'forged')), { ownerUid: 'employee-a' }))
  await assertFails(setDoc(doc(db, 'platformAdmins/employee-a'), { active: true }))
})

test('hechos de jornada y auditoría no se escriben desde cliente; lecturas respetan empresa y categoría', async () => {
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore()
    for (const company of ['alpha', 'beta']) {
      const ownerUid = company === 'alpha' ? 'employee-a' : 'employee-b'
      for (const area of ['events', 'anomalies', 'consents', 'decisions', 'payments', 'settlements', 'settings', 'audit']) {
        await setDoc(doc(db, tenant(company, area, 'record-demo')), { companyId: company, ownerUid, state: 'Abierta' })
      }
    }
  })
  const employee = client('employee-a')
  await assertSucceeds(getDoc(doc(employee, tenant('alpha', 'events', 'record-demo'))))
  await assertSucceeds(getDoc(doc(employee, tenant('alpha', 'anomalies', 'record-demo'))))
  await assertFails(getDoc(doc(employee, tenant('beta', 'events', 'record-demo'))))
  await assertSucceeds(getDoc(doc(employee, tenant('alpha', 'payments', 'record-demo'))))
  await assertFails(getDoc(doc(client('employee-a2'), tenant('alpha', 'payments', 'record-demo'))))
  await assertFails(getDoc(doc(employee, tenant('beta', 'payments', 'record-demo'))))
  await assertFails(getDoc(doc(client('supervisor-a'), tenant('alpha', 'payments', 'record-demo'))))
  await assertSucceeds(getDoc(doc(client('gh-a'), tenant('alpha', 'payments', 'record-demo'))))
  await assertFails(getDoc(doc(client('gh-b'), tenant('alpha', 'settlements', 'record-demo'))))
  await assertFails(getDoc(doc(client('gh-a'), tenant('alpha', 'audit', 'record-demo'))))
  for (const area of ['events', 'anomalies', 'consents', 'decisions', 'payments', 'settlements', 'settings', 'audit']) {
    await assertFails(setDoc(doc(employee, tenant('alpha', area, 'forged')), { companyId: 'alpha', ownerUid: 'employee-a' }))
    await assertFails(deleteDoc(doc(client('gh-a'), tenant('alpha', area, 'record-demo'))))
  }
})

test('versiones, corridas y saldos: lectura por rol/propietario y cero escrituras directas', async () => {
  const areas = ['contracts', 'schedules', 'sites', 'projects', 'projectAssignments', 'calculationRuns', 'obligations', 'openingBalances', 'imports', 'versions']
  await env.withSecurityRulesDisabled(async context => {
    for (const area of areas) await setDoc(doc(context.firestore(), tenant('alpha', area, 'new-demo')), { companyId: 'alpha', ownerUid: 'employee-a' })
  })
  for (const area of areas) {
    await assertFails(getDoc(doc(client('gh-b'), tenant('alpha', area, 'new-demo'))))
    await assertFails(setDoc(doc(client('gh-a'), tenant('alpha', area, 'forged')), { companyId: 'alpha', ownerUid: 'employee-a' }))
    await assertFails(deleteDoc(doc(client('gh-a'), tenant('alpha', area, 'new-demo'))))
    await assertSucceeds(getDoc(doc(client('gh-a'), tenant('alpha', area, 'new-demo'))))
  }
  await assertSucceeds(getDoc(doc(client('employee-a'), tenant('alpha', 'calculationRuns', 'new-demo'))))
  await assertFails(getDoc(doc(client('supervisor-a'), tenant('alpha', 'calculationRuns', 'new-demo'))))
  await assertFails(getDoc(doc(client('employee-a'), tenant('alpha', 'imports', 'new-demo'))))
})
