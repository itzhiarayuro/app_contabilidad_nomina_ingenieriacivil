import { spawn } from 'node:child_process'
import { connect } from 'node:net'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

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
    child.once('exit', code => code === 0 ? resolveRun() : rejectRun(new Error(`${label} terminó con código ${code}`)))
  })
}

async function main() {
  const children = []
  const cleanup = () => {
    for (const child of children.toReversed()) if (!child.killed) child.kill('SIGTERM')
  }
  process.once('SIGINT', () => { cleanup(); process.exit(0) })
  process.once('SIGTERM', () => { cleanup(); process.exit(0) })

  try {
    const [authOpen, firestoreOpen] = await Promise.all([isPortOpen(9099), isPortOpen(8080)])
    if (authOpen !== firestoreOpen) throw new Error('Auth y Firestore deben estar ambos activos o ambos apagados')
    if (!authOpen) {
      children.push(start('Auth + Firestore Emulator', resolve(root, 'node_modules/.bin/firebase'), ['emulators:start', '--only', 'auth,firestore', '--project', 'demo-identity-corte-02']))
      await waitForPorts([9099, 8080], 'Emuladores')
    } else console.log('[local] Reutilizando Auth y Firestore activos.')

    console.log('\n[local] Renovando identidades ficticias. Usa únicamente estas claves:')
    await run('seed local', process.execPath, ['scripts/seed-local.mjs'], { env: emulatorEnvironment })

    if (!(await isPortOpen(8787))) {
      children.push(start('servidor de comandos', process.execPath, ['server/start.mjs'], { env: emulatorEnvironment }))
      await waitForPorts([8787], 'Servidor de comandos')
    } else console.log('[local] Reutilizando servidor de comandos activo.')

    if (!(await isPortOpen(5173))) {
      children.push(start('interfaz Vite', resolve(root, 'node_modules/.bin/vite'), ['--host', '127.0.0.1', '--port', '5173', '--strictPort'], { cwd: resolve(root, 'apps/web') }))
      await waitForPorts([5173], 'Interfaz')
    } else console.log('[local] Reutilizando interfaz activa en 5173.')

    console.log('\n[local] LISTO: http://localhost:5173')
    console.log('[local] Empresa: alpha o beta, según el correo. Invitación: vacía.')
    if (children.length) await new Promise(() => {})
  } catch (error) {
    cleanup()
    console.error(`\n[local] ERROR: ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main()
