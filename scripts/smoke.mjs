import { spawn } from 'node:child_process'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import vm from 'node:vm'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'node:net'

const reservation = createServer()
await new Promise(resolvePort => reservation.listen(0, '127.0.0.1', resolvePort))
const port = reservation.address().port
await new Promise(resolveClose => reservation.close(resolveClose))
const base = `http://127.0.0.1:${port}`
const webRoot = fileURLToPath(new URL('../apps/web', import.meta.url))
const server = spawn(process.execPath, [resolve(webRoot, '../../node_modules/vite/bin/vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: webRoot, stdio: 'ignore' })

async function get(path) {
  const response = await fetch(`${base}${path}`)
  assert.equal(response.status, 200, `${path} responde 200`)
  return response
}

try {
  let ready = false
  for (let attempt = 0; attempt < 40; attempt++) {
    if (server.exitCode !== null) throw new Error('El servidor temporal de preview no pudo iniciar')
    try {
      await get('/')
      ready = true
      break
    } catch {
      await delay(250)
    }
  }
  assert.ok(ready, 'preview local disponible')
  const html = await (await get('/')).text()
  assert.match(html, /rel="manifest" href="\/manifest\.webmanifest"/)
  assert.match(html, /<div id="root"><\/div>/)
  const script = html.match(/src="(\/assets\/[^"]+\.js)"/)?.[1]
  assert.ok(script, 'bundle JavaScript de la UI')
  const bundle = await (await get(script)).text()
  assert.match(bundle, /login-form/)
  const manifest = await (await get('/manifest.webmanifest')).json()
  assert.equal(manifest.display, 'standalone')
  assert.equal(manifest.start_url, '/')
  for (const size of ['192x192', '512x512']) {
    const icon = manifest.icons.find((entry) => entry.sizes === size && entry.type === 'image/png')
    assert.ok(icon, `icono local ${size}`)
    assert.equal((await get(icon.src)).headers.get('content-type'), 'image/png')
  }
  const worker = await (await get('/sw.js')).text()
  assert.match(worker, /caches\.open/)
  assert.match(worker, /fetch/)
  assert.match(worker, /index\.html/)
  const listeners = new Map()
  const stored = new Map()
  const cache = {
    addAll: async (paths) => {
      for (const path of paths) stored.set(path, (await fetch(`${base}${path}`)).clone())
    },
    put: async (request, response) => stored.set(new URL(request.url).pathname, response),
    match: async (request) => stored.get(typeof request === 'string' ? request : new URL(request.url).pathname)?.clone(),
  }
  let online = true
  const context = {
    self: { location: { origin: base }, addEventListener: (type, listener) => listeners.set(type, listener), skipWaiting: async () => {}, clients: { claim: async () => {} } },
    caches: { open: async () => cache, keys: async () => ['operacion-shell-v1'], delete: async () => true },
    fetch: (request) => online ? fetch(typeof request === 'string' ? `${base}${request}` : request) : Promise.reject(new Error('Sin conexión')),
    URL, Response,
  }
  vm.runInNewContext(worker, context)
  let installation
  listeners.get('install')({ waitUntil: (promise) => { installation = promise } })
  await installation
  assert.ok(stored.has(script), 'bundle guardado durante la instalación')
  online = false
  let offlineResponse
  listeners.get('fetch')({
    request: { method: 'GET', url: `${base}/ruta-interna`, mode: 'navigate' },
    respondWith: (promise) => { offlineResponse = promise },
  })
  assert.match(await (await offlineResponse).text(), /<div id="root"><\/div>/)
  console.log('Smoke HTTP: UI, manifest, iconos y shell offline disponibles.')
} finally {
  server.kill('SIGTERM')
}
