import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const accounts = JSON.parse(readFileSync('private-data/local-demo-access.json', 'utf8')).filter(row => row.companyId === 'alpha' && ['GH', 'Gerencia'].includes(row.role))
const page = (await (await fetch('http://127.0.0.1:9223/json/list')).json()).find(row => row.type === 'page')
const socket = new WebSocket(page.webSocketDebuggerUrl)
await new Promise(resolve => socket.addEventListener('open', resolve, { once: true }))
let sequence = 0
const pending = new Map(), exceptions = []
socket.addEventListener('message', event => {
  const message = JSON.parse(event.data)
  if (message.id && pending.has(message.id)) { const p = pending.get(message.id); pending.delete(message.id); clearTimeout(p.timer); message.error ? p.reject(new Error(message.error.message)) : p.resolve(message.result) }
  if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails.text)
})
const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++sequence; const timer = setTimeout(() => { pending.delete(id); reject(new Error(`Tiempo agotado: ${method}`)) }, 45000); pending.set(id, { resolve, reject, timer }); socket.send(JSON.stringify({ id, method, params })) })
const evaluate = async expression => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.text); return r.result.value }
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
const until = async expression => { const end = Date.now() + 45000; while (Date.now() < end) { if (await evaluate(expression)) return; await pause(250) } throw new Error(`No apareció: ${expression}`) }
const click = label => evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(e => e.textContent.trim() === ${JSON.stringify(label)}); if (!b) throw new Error('No existe el botón'); b.click() })()`)
const capture = async name => { const picture = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(`private-data/ui-evidence/${name}.png`, Buffer.from(picture.data, 'base64'), { mode: 0o600 }) }
mkdirSync('private-data/ui-evidence', { recursive: true, mode: 0o700 })
try {
  await send('Page.enable'); await send('Runtime.enable')
  for (const account of accounts) {
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false })
    await send('Page.navigate', { url: 'http://localhost:5173' })
    await until("!!document.querySelector('input[name=email]')")
    await evaluate(`(() => { const values = ${JSON.stringify({ company: account.companyId, email: account.email, password: account.password })}; for (const [name, value] of Object.entries(values)) { const input = document.querySelector('input[name='+name+']'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value); input.dispatchEvent(new Event('input',{bubbles:true})); } })()`)
    await click('Ingresar')
    await until("!!document.querySelector('nav[aria-label=\"Módulos operativos\"]')")
    assert.equal(await evaluate("document.querySelectorAll('.module-nav>button').length"), 6)
    await click('Personas')
    await until("[...document.querySelectorAll('tbody tr')].some(row => /Jonathan/i.test(row.textContent))")
    await evaluate("[...document.querySelectorAll('tbody tr')].find(row => /Jonathan/i.test(row.textContent)).querySelector('button').click()")
    await evaluate("[...document.querySelectorAll('.person-tabs button')].find(b => b.textContent.trim() === 'Pagos y liquidaciones').click()")
    await until("[...document.querySelectorAll('button')].some(b => b.textContent.trim() === 'Liquidación integral')")
    await click('Liquidación integral')
    await until("document.body.textContent.includes('Pagado anteriormente de cesantías')")
    await pause(700)
    await capture(`${account.role}-liquidacion-integral`)
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
    await pause(300)
    assert.equal(await evaluate('Math.max(0,document.documentElement.scrollWidth-innerWidth)'), 0)
    await capture(`${account.role}-liquidacion-integral-movil`)
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false })
    await evaluate("[...document.querySelectorAll('section.surface')].find(s => s.querySelector('h2')?.textContent === 'Liquidación integral').querySelector('button[type=button]').click()")
    await click('Calcular desde expediente')
    await until("document.body.textContent.includes('Cobertura verificada')")
    await capture(`${account.role}-calculo-expediente`)
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
    await pause(250)
    assert.equal(await evaluate('Math.max(0,document.documentElement.scrollWidth-innerWidth)'), 0)
    await capture(`${account.role}-calculo-expediente-movil`)
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false })
    await evaluate("[...document.querySelectorAll('section.surface')].find(s => s.querySelector('h2')?.textContent === 'Calcular desde el expediente').querySelector('button[type=button]').click()")
    await click('Horas')
    await until("document.body.textContent.includes('Editar seleccionados')")
    await capture(`${account.role}-horas-escritorio`)
    await evaluate("(() => { const input = document.querySelector('input[aria-label=\"Filtrar Fecha\"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'2026-05-11'); input.dispatchEvent(new Event('input',{bubbles:true})); })()")
    await until("document.querySelector('.work-table').querySelectorAll('tbody tr').length === 1")
    await evaluate("document.querySelector('.work-table tbody input[type=checkbox]').click()")
    await click('Editar seleccionados (1)')
    await until("document.querySelectorAll('tbody input[type=time]').length === 4")
    await capture(`${account.role}-corregir-horas`)
    await click('Cancelar edición')
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
    await pause(300)
    assert.equal(await evaluate('Math.max(0,document.documentElement.scrollWidth-innerWidth)'), 0)
    await capture(`${account.role}-horas-movil`)
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false })
    for (const menu of ['Pendientes', 'Pagos y liquidaciones', 'Reportes', 'Configuración']) {
      await click(menu); await pause(500); assert.equal(await evaluate('Math.max(0,document.documentElement.scrollWidth-innerWidth)'), 0)
      if (menu === 'Pagos y liquidaciones') {
        await until("document.body.textContent.includes('Saldos comparados')")
        await capture(`${account.role}-saldos-escritorio`)
        await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
        await pause(250)
        assert.equal(await evaluate('Math.max(0,document.documentElement.scrollWidth-innerWidth)'), 0)
        await capture(`${account.role}-saldos-movil`)
        await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false })
      }
    }
    console.log(`${account.role}: seis menús, ficha de persona, filtro, selección, editor y móvil verificados`)
  }
  assert.deepEqual(exceptions, [])
} finally { socket.close() }
