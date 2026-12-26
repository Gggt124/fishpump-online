// The Vite dev server for the e2e run. Playwright starts this instead of `vite` directly.
//
// Why: on this Windows machine node sometimes dies in the middle of a full run with exit code 3221226505 (0xC0000409, a
// native fast-fail: no report, no stack, no message), about one full run in three. It happens to the process that is
// handling sockets the mock ThingsBoard drops: first Vite, then (found in the next run) the TCP forwarder in front of it.
// It is not the stdout/stderr pipe: Vite writing to a file instead of a pipe still died (1 of 6, no-browser repro).
//
// What this does: three processes. This one (the supervisor) never opens a socket; it only starts the other two and starts
// either of them again at once if it dies:
//   - Vite on 5175, its output in the log file below (so Vite's own errors are kept, not thrown away);
//   - the forwarder (`node e2e/dev-server.mjs forward`) on 5174, the port the tests use. It passes each connection to Vite
//     and holds it while Vite is down.
// A crash costs the one test in flight, never the rest of the run. Every restart is a line in the log file:
// node_modules/.cache/e2e-dev-server.log (emptied at each start). Nothing is written to Playwright's pipe.
import { spawn } from 'node:child_process'
import { appendFileSync, mkdirSync, openSync, writeFileSync } from 'node:fs'
import { connect, createServer } from 'node:net'
import { fileURLToPath } from 'node:url'

const FRONT = 5174
const VITE = 5175
const root = fileURLToPath(new URL('..', import.meta.url))
const logDir = fileURLToPath(new URL('../node_modules/.cache/', import.meta.url))
const logFile = `${logDir}e2e-dev-server.log`
const say = (m) => {
  try { appendFileSync(logFile, `${new Date().toISOString()} ${m}\n`) } catch { /* the log is only for reading afterwards */ }
}

if (process.argv[2] === 'forward') {
  // ---- the forwarder: 5174 -> Vite on 5175 ----
  process.on('uncaughtException', (e) => say(`[forward] uncaught ${e.message}`))
  /** one upstream connection to Vite, retried for up to 20 s while Vite is starting */
  const upstream = (onReady, onFail, deadline = Date.now() + 20_000) => {
    const up = connect({ port: VITE, host: '127.0.0.1' })
    up.once('connect', () => onReady(up))
    up.once('error', () => {
      up.destroy()
      if (Date.now() > deadline) return onFail()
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
  front.on('error', (e) => { say(`[forward] cannot listen on ${FRONT}: ${e.message}`); process.exit(1) })
  front.listen({ port: FRONT, host: '::', ipv6Only: false })
} else {
  // ---- the supervisor ----
  mkdirSync(logDir, { recursive: true })
  writeFileSync(logFile, '')
  const out = openSync(logFile, 'a')
  const children = new Map()
  let stopping = false
  const run = (name, args) => {
    const c = spawn(process.execPath, args, { stdio: ['ignore', out, out], cwd: root })
    children.set(name, c)
    c.on('exit', (code, signal) => {
      children.delete(name)
      if (stopping) return
      say(`[supervisor] ${name} stopped (code ${code}, signal ${signal}); starting it again`)
      setTimeout(() => run(name, args), 200)
    })
  }
  run('vite', [fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url)), '--port', String(VITE), '--strictPort'])
  run('forwarder', [fileURLToPath(import.meta.url), 'forward'])
  const stop = () => {
    stopping = true
    for (const c of children.values()) c.kill()
    process.exit(0)
  }
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
}
