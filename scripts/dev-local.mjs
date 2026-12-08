import { spawn } from 'node:child_process'
import { connect } from 'node:net'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { existsSync, readdirSync, mkdirSync } from 'node:fs'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const emulatorEnvironment = {
  ...process.env,
  FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
  FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
}

export function isPortOpen(port) {
  return new Promise(resolvePort => {
    const socket = connect({ host: '127.0.0.1', port })
    const finish = value => { socket.destroy(); resolvePort(value) }
    socket.setTimeout(400)
    socket.once('connect', () => finish(true))
    socket.once('timeout', () => finish(false))
    socket.once('error', () => finish(false))
  })
}

export function waitForEmulatorReady(child, timeoutMs = 180000) {
  return new Promise((resolveReady, rejectReady) => {
    let output = ''
    const finish = error => {
      clearTimeout(timeout)
      child.stdout?.off('data', inspect)
      child.stderr?.off('data', inspect)
      child.off('exit', exited)
      child.off('error', failed)
      if (error) rejectReady(error)
      else resolveReady()
    }
    const inspect = chunk => {
      output = (output + chunk.toString()).slice(-8000)
      if (output.includes('All emulators ready')) finish()
    }
    const exited = () => finish(new Error('Los emuladores terminaron antes de estar listos'))
    const failed = error => finish(error)
    const timeout = setTimeout(() => finish(new Error('Los emuladores no quedaron listos a tiempo')), timeoutMs)
    child.stdout?.on('data', inspect)
    child.stderr?.on('data', inspect)
    child.once('exit', exited)
    child.once('error', failed)
  })
}

async function waitForPorts(ports, label, timeoutMs = 60000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if ((await Promise.all(ports.map(isPortOpen))).every(Boolean)) return
    await new Promise(resolveWait => setTimeout(resolveWait, 300))
  }
  throw new Error(`${label} no respondió en ${ports.join(', ')}`)
}

function start(label, command, args, options = {}) {
  console.log(`\n[local] Iniciando ${label}…`)
  const child = spawn(command, args, { cwd: root, stdio: 'inherit', ...options })
  child.once('error', error => console.error(`[local] ${label}: ${error.message}`))
  return child
}

function run(label, command, args, options = {}) {
  return new Promise((resolveRun, rejectRun) => {
    const child = start(label, command, args, options)
    child.once('error', rejectRun)
    child.once('exit', code => code === 0 ? resolveRun() : rejectRun(new Error(`${label} terminó con código ${code}`)))
  })
}

async function main() {
  const children = []
  let stopping = false
  const cleanup = async () => {
    await Promise.all(children.toReversed().map(child => new Promise(resolveStop => {
      if (child.exitCode !== null || child.signalCode !== null) { resolveStop(); return }
      const timeout = setTimeout(() => { console.error('[local] El cierre tarda más de lo esperado. Conserva esta terminal abierta hasta que termine la exportación.'); }, 20000)
      child.once('exit', () => { clearTimeout(timeout); resolveStop() })
      child.kill('SIGTERM')
    })))
  }
  const stop = async () => { if (stopping) return; stopping = true; console.log('\n[local] Cerrando servicios y guardando la base local…'); await cleanup(); process.exit(0) }
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)

  try {
    const [authOpen, firestoreOpen] = await Promise.all([isPortOpen(9099), isPortOpen(8080)])
    if (authOpen !== firestoreOpen) throw new Error('Auth y Firestore deben estar ambos activos o ambos apagados')
    if (!authOpen) {
      const runtime = resolve(root, 'private-data/emulator-runtime')
      mkdirSync(resolve(root, 'private-data'), { recursive: true, mode: 0o700 })
      const args = ['scripts/firebase-local.cjs', 'emulators:start', '--only', 'auth,firestore', '--project', 'demo-identity-corte-02', '--export-on-exit', runtime]
      const importDirectory = resolve(process.env.LOCAL_EMULATOR_IMPORT ?? runtime)
      if (existsSync(resolve(importDirectory, 'firebase-export-metadata.json'))) args.push('--import', importDirectory)
      const emulators = start('Auth + Firestore Emulator', process.execPath, args, { detached: true, stdio: ['inherit', 'pipe', 'pipe'] })
      emulators.stdout.pipe(process.stdout)
      emulators.stderr.pipe(process.stderr)
      children.push(emulators)
      await waitForEmulatorReady(emulators)
      await waitForPorts([9099, 8080], 'Emuladores')
    } else console.log('[local] Reutilizando Auth y Firestore activos.')

    console.log('\n[local] Renovando identidades ficticias. Usa únicamente estas claves:')
    await run('seed local', process.execPath, ['scripts/seed-local.mjs'], { env: emulatorEnvironment })
    const sourceDirectory = resolve(root, 'docs/documentacion_anexa')
    if (existsSync(sourceDirectory) && readdirSync(sourceDirectory).some(name => name.endsWith('.xlsx'))) {
      await run('caso privado local', process.execPath, ['scripts/seed-pilot.mjs', sourceDirectory], { env: emulatorEnvironment })
    }
    const reconciliationDirectory = resolve(root, 'docs/documentacion_anexa_2')
    if (existsSync(reconciliationDirectory) && readdirSync(reconciliationDirectory).some(name => name.endsWith('.xls')) && readdirSync(reconciliationDirectory).some(name => name.endsWith('.xlsx'))) {
      await run('conciliación privada local', process.execPath, ['scripts/seed-reconciliation.mjs', reconciliationDirectory], { env: emulatorEnvironment })
    }

    if (!(await isPortOpen(8787))) {
      children.push(start('servidor de comandos', process.execPath, ['server/start.mjs'], { detached: true, env: emulatorEnvironment }))
      await waitForPorts([8787], 'Servidor de comandos')
    } else console.log('[local] Reutilizando servidor de comandos activo.')

    if (!(await isPortOpen(5173))) {
      children.push(start('interfaz Vite', resolve(root, 'node_modules/.bin/vite'), ['--host', '127.0.0.1', '--port', '5173', '--strictPort'], { detached: true, cwd: resolve(root, 'apps/web') }))
      await waitForPorts([5173], 'Interfaz')
    } else console.log('[local] Reutilizando interfaz activa en 5173.')

    console.log('\n[local] LISTO: http://localhost:5173')
    console.log('[local] Empresa: alpha o beta, según el correo. Abre la página y pulsa Ingresar.')
    if (children.length) await new Promise(() => {})
  } catch (error) {
    await cleanup()
    console.error(`\n[local] ERROR: ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main()
