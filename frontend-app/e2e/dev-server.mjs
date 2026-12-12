// The Vite dev server for the e2e run. Playwright starts this instead of `vite` directly.
//
// Why: on this Windows machine the Vite process sometimes dies in the middle of a full run with exit code 3221226505
// (0xC0000409, a native fast-fail: no node report, no stack, no message). Roughly one full run in three. Before this file every
// later test then failed with ERR_CONNECTION_REFUSED (up to 113 tests lost in one run). The cause is not found (see the report
// of task 13, fix round 2); this keeps one crash from taking the run down.
//
// What it does: Vite runs on 5175. A small TCP forwarder listens on 5174 (the port the tests use) and passes every connection
// to Vite; while Vite is down a connection waits until Vite is back, and Vite is started again at once. The log says
// "[dev-server] vite stopped (code ...)" each time, so a crash is visible and is never silent.
// Vite also gets no stdin: it closes itself when its stdin ends unless CI=true.
import { spawn } from 'node:child_process'
import { connect, createServer } from 'node:net'
import { fileURLToPath } from 'node:url'

const FRONT = 5174
const VITE = 5175
const root = fileURLToPath(new URL('..', import.meta.url))
const vite = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url))
let child = null
let stopping = false

function start() {
  child = spawn(process.execPath, [vite, '--port', String(VITE), '--strictPort'], { stdio: ['ignore', 'inherit', 'inherit'], cwd: root })
  child.on('exit', (code, signal) => {
    child = null
    if (stopping) return
    console.error(`[dev-server] vite stopped (code ${code}, signal ${signal}); starting it again`)
    setTimeout(start, 200)
  })
}

/** one upstream connection to Vite, retried for up to 20 s while Vite is starting */
function upstream(onReady, onFail, deadline = Date.now() + 20_000) {
  const up = connect({ port: VITE, host: '127.0.0.1' })
  up.once('connect', () => onReady(up))
  up.once('error', () => {
    up.destroy()
    if (stopping || Date.now() > deadline) return onFail()
    setTimeout(() => upstream(onReady, onFail, deadline), 100)
  })
}

const front = createServer((client) => {
  client.on('error', () => {})
  client.pause()
  upstream(
    (up) => {
      up.on('error', () => client.destroy())
      client.on('close', () => up.destroy())
      up.on('close', () => client.destroy())
      client.pipe(up)
      up.pipe(client)
      client.resume()
    },
    () => client.destroy(),
  )
})
front.on('error', (e) => {
  console.error(`[dev-server] cannot listen on ${FRONT}: ${e.message}`)
  process.exit(1)
})

const stop = () => {
  stopping = true
  child?.kill()
  front.close()
  process.exit(0)
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
front.listen({ port: FRONT, host: '::', ipv6Only: false }, start)
