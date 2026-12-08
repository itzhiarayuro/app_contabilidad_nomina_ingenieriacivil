import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'

const exec = promisify(execFile)
const environment = {
  ...process.env,
  FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
  FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
}

test('seed local es repetible y conserva ocho identidades con membresía activa', async () => {
  await exec(process.execPath, ['scripts/seed-local.mjs'], { env: environment })
  const second = await exec(process.execPath, ['scripts/seed-local.mjs'], { env: environment })
  assert.match(second.stdout, /alpha Empleado:/)
  assert.match(second.stdout, /beta Gerencia:/)

  const app = initializeApp({ projectId: 'demo-identity-corte-02' }, `seed-test-${crypto.randomUUID()}`)
  const users = (await getAuth(app).listUsers(20)).users
  const seeded = users.filter(user => /^(empleado|supervisor|gh|gerencia)-(alpha|beta)@example\.invalid$/.test(user.email ?? ''))
  assert.equal(seeded.length, 8)
  assert.equal(users.filter(user => /^(superadministrador|abogado)-(alpha|beta)@example\.invalid$/.test(user.email ?? '')).length, 4)

  for (const user of seeded) {
    const company = user.email?.includes('-alpha@') ? 'alpha' : 'beta'
    const membership = await getFirestore(app).doc(`tenants/${company}/members/${user.uid}`).get()
    assert.equal(membership.exists, true)
    assert.equal(membership.data()?.status, 'active')
  }
})
