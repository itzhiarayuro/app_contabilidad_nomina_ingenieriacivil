import { startLocalServer } from './commands.mjs'
import { getFirestore } from 'firebase-admin/firestore'
import { startNormativeMonitor } from './normative-monitor.mjs'

const server = startLocalServer()
const stopMonitor = startNormativeMonitor(getFirestore())
server.on('close', stopMonitor)
console.log('Comandos locales en http://127.0.0.1:8787; solo emuladores.')
