import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:net'
import { isPortOpen } from '../scripts/dev-local.mjs'

test('detecta servicios loopback abiertos y cerrados sin usar red externa', async () => {
  const server = createServer()
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const port = server.address().port
  assert.equal(await isPortOpen(port), true)
  await new Promise(resolve => server.close(resolve))
  assert.equal(await isPortOpen(port), false)
})
