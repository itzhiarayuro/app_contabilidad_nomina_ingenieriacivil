// Firebase CLI 15.37.0 defaults to a 60 s Java startup probe. This WSL host
// exceeds it under load. Extend only that probe; do not alter installed files.
// An inherited IDE DEBUG setting otherwise dumps the entire child environment.
delete process.env.DEBUG
const portUtils = require('firebase-tools/lib/emulator/portUtils.js')
const waitForPortUsed = portUtils.waitForPortUsed
portUtils.waitForPortUsed = (port, host, timeout = 180000) => waitForPortUsed(port, host, timeout)
require('firebase-tools/lib/bin/firebase.js')
