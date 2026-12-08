// Optional real-Chrome check. Launch Chrome with --remote-debugging-port=9222.
// Only reads client data; credentials and screenshots remain in private-data/.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const accounts = JSON.parse(readFileSync('private-data/local-demo-access.json', 'utf8')).filter(row => row.companyId === 'alpha' && (!process.env.VERIFY_ROLES || process.env.VERIFY_ROLES.split(',').includes(row.role)))
assert.ok(accounts.length, 'No hay cuentas locales para los perfiles solicitados')
const debugPort = Number(process.env.CHROME_DEBUG_PORT ?? 9222)
const page = (await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json()).find(row => row.type === 'page')
if (!page) throw new Error(`Abre Chrome local con depuración en ${debugPort}`)
const socket = new WebSocket(page.webSocketDebuggerUrl)
await new Promise(resolve => socket.addEventListener('open', resolve, { once: true }))
let sequence = 0
const calls = new Map(), errors = [], responses = []
socket.addEventListener('message', event => {
  const message = JSON.parse(event.data)
  if (message.id && calls.has(message.id)) { const call = calls.get(message.id); calls.delete(message.id); clearTimeout(call.timer); message.error ? call.reject(new Error(message.error.message)) : call.resolve(message.result) }
  if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text)
  if (message.method === 'Network.responseReceived' && message.params.response.status >= 400) responses.push({ status: message.params.response.status, url: message.params.response.url.split('?')[0] })
})
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++sequence
  const timer = setTimeout(() => { calls.delete(id); reject(new Error(`Chrome no respondió: ${method}`)) }, 60000)
  calls.set(id, { resolve, reject, timer }); socket.send(JSON.stringify({ id, method, params }))
})
const evaluate = async expression => {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text)
  return result.result.value
}
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const until = async expression => {
  const deadline = Date.now() + 45000
  while (Date.now() < deadline) { if (await evaluate(expression)) return; await wait(200) }
  throw new Error(`No apareció el estado esperado: ${expression}`)
}
const click = text => evaluate(`(() => { const target = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(text)}); if (!target) throw new Error('Botón no encontrado'); target.click(); return true })()`)
await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable')
mkdirSync('private-data/ui-evidence', { recursive: true, mode: 0o700 })
const evidence = []
try {
  for (const account of accounts) {
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false })
    await send('Page.navigate', { url: 'http://localhost:5173' })
    await until("!!document.querySelector('input[name=email]')")
    await evaluate(`(() => { const values = ${JSON.stringify({ company: account.companyId, email: account.email, password: account.password })}; for (const [name, value] of Object.entries(values)) { const input = document.querySelector('input[name='+name+']'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); } })()`)
    await click('Ingresar')
    await until("!!document.querySelector('nav[aria-label=\"Módulos operativos\"]')")
    await wait(1800)
    const modules = await evaluate("[...document.querySelectorAll('.module-nav button')].map(b => b.textContent.trim())")
    assert.equal(modules.includes('Reglas y configuración'), account.role !== 'Empleado')
    assert.equal(modules.includes('Auditoría de datos'), account.role === 'Superadministrador')
    let caseCount = 0
    const visited = []
    for (const module of modules) {
      await click(module); await wait(900)
      if (module === 'Expediente' || module === 'Mi expediente') {
        await until("!!document.querySelector('.case-selector select')")
        caseCount = await evaluate("document.querySelector('.case-selector select').options.length")
        assert.equal(caseCount, account.role === 'Empleado' ? 2 : 3)
        const recalculatedId = await evaluate("[...document.querySelector('.case-selector select').options].find(option => option.textContent.includes('recálculo de marcaciones'))?.value")
        assert.ok(recalculatedId, 'Falta el recálculo independiente')
        await evaluate(`(() => { const select = document.querySelector('.case-selector select'); select.value = ${JSON.stringify(recalculatedId)}; select.dispatchEvent(new Event('change', { bubbles: true })); })()`)
        await until("!!document.querySelector('h2') && document.body.textContent.includes('MARCACIONES DE LA EMPRESA · RECÁLCULO')")
        await until("document.body.textContent.includes('98 días') || document.body.textContent.includes('98')")
        await evaluate("(() => { const select = document.querySelector('.case-workspace .toolbar select'); select.value = '2026-05'; select.dispatchEvent(new Event('change', { bubbles: true })); })()")
        await until("[...document.querySelectorAll('button')].some(button => button.textContent.trim() === 'Ver 08/05/2026')")
        await click('Ver 08/05/2026')
        await until("document.body.textContent.includes('Mayo!A14:I14')")
        await evaluate("document.querySelector('.source-detail').scrollIntoView({ block: 'start' })")
        await wait(250)
        const recalculationScreenshot = await send('Page.captureScreenshot', { format: 'png' })
        writeFileSync(`private-data/ui-evidence/${account.role}-recalculo-mayo.png`, Buffer.from(recalculationScreenshot.data, 'base64'), { mode: 0o600 })
        await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
        await wait(250)
        assert.equal(await evaluate('Math.max(0,document.documentElement.scrollWidth-innerWidth)'), 0, `${account.role}: recálculo móvil`)
        const recalculationMobile = await send('Page.captureScreenshot', { format: 'png' })
        writeFileSync(`private-data/ui-evidence/${account.role}-recalculo-mayo-mobile.png`, Buffer.from(recalculationMobile.data, 'base64'), { mode: 0o600 })
        await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false })
      }
      if (module === 'Reglas y configuración') await until("!!document.querySelector('.rule-metadata')")
      if (module === 'Pagos' || module === 'Decisiones') {
        await until(`!![...document.querySelectorAll('h2')].find(e => e.textContent === ${JSON.stringify(module === 'Pagos' ? 'Pagos registrados' : 'Decisiones registradas')})`)
        const inventory = JSON.parse(readFileSync('private-data/inventario-local.json', 'utf8'))
        const expected = inventory.inventory.find(row => row.path === `tenants/alpha/${module === 'Pagos' ? 'payments' : 'decisions'}`)?.count ?? 0
        await until(`document.querySelectorAll('.surface article.context-note').length === ${expected}`)
      }
      if (module === 'Auditoría de datos') { await click('Actualizar inventario'); await until("document.querySelectorAll('tbody tr').length > 0") }
      const overflow = await evaluate('Math.max(0,document.documentElement.scrollWidth-innerWidth)')
      assert.equal(overflow, 0, `${account.role}: ${module}`)
      const status = await evaluate("[...document.querySelectorAll('[role=status]')].map(e=>e.textContent).filter(t => /no se pudo|no fue posible|sin autorización/i.test(t))")
      assert.deepEqual(status, [], `${account.role}: ${module}`)
      visited.push(module)
    }
    if (modules.includes('Reglas y configuración')) {
      await click('Reglas y configuración'); await until("!!document.querySelector('.rule-metadata')")
      for (const tab of ['Pago', 'Liquidación y contabilidad', 'Propuestas (0)', 'Historial', 'Horas']) {
        const exists = await evaluate(`[...document.querySelectorAll('[role=tab]')].some(e=>e.textContent.trim()===${JSON.stringify(tab)})`)
        if (exists) { await click(tab); await wait(200) }
      }
    }
    const desktop = await send('Page.captureScreenshot', { format: 'png' })
    writeFileSync(`private-data/ui-evidence/${account.role}-desktop.png`, Buffer.from(desktop.data, 'base64'), { mode: 0o600 })
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
    await wait(500)
    assert.equal(await evaluate('Math.max(0,document.documentElement.scrollWidth-innerWidth)'), 0, `${account.role} móvil`)
    const mobile = await send('Page.captureScreenshot', { format: 'png' })
    writeFileSync(`private-data/ui-evidence/${account.role}-mobile.png`, Buffer.from(mobile.data, 'base64'), { mode: 0o600 })
    evidence.push({ role: account.role, modules: visited, caseCount, desktopOverflow: 0, mobileOverflow: 0 })
    console.log(`${account.role}: ${visited.length} módulos, ${caseCount} expedientes, sin desbordamiento`)
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(responses, [])
  writeFileSync(`private-data/ui-evidence/${process.env.VERIFY_ROLES ? 'targeted-results' : 'results'}.json`, JSON.stringify({ evidence, errors, responses }, null, 2), { mode: 0o600 })
} finally { socket.close() }
