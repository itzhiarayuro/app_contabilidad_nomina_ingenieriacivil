import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:net'
import { isPortOpen, waitForEmulatorReady } from '../scripts/dev-local.mjs'
import { spawn } from 'node:child_process'

test('no comienza la semilla hasta que el CLI termina de importar los emuladores', async () => {
  const processReady = spawn(process.execPath, ['-e', "process.stdout.write('Importando…'); setTimeout(() => process.stdout.write('All emulators ready'), 40)"])
  await waitForEmulatorReady(processReady, 15000)
  const premature = spawn(process.execPath, ['-e', "process.stdout.write('Puerto abierto, importación incompleta')"])
  await assert.rejects(waitForEmulatorReady(premature, 15000), /listos/i)
})

test('detecta servicios loopback abiertos y cerrados sin usar red externa', async () => {
  const server = createServer()
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const port = server.address().port
  assert.equal(await isPortOpen(port), true)
  await new Promise(resolve => server.close(resolve))
  assert.equal(await isPortOpen(port), false)
})
