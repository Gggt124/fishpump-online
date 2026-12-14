import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'

const DEFAULT_VITE_PORT = '5173'
const DEFAULT_MOCK_PORT = 18080
const VITE_BIN = './node_modules/vite/bin/vite.js'

export function buildViteArgs(extraArgs) {
  const hasPort = extraArgs.some((arg) => arg === '--port' || arg.startsWith('--port='))
  return hasPort ? [VITE_BIN, ...extraArgs] : [VITE_BIN, ...extraArgs, '--port', DEFAULT_VITE_PORT]
}

export function readVitePort(args) {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '--port' && args[i + 1]) return args[i + 1]
    if (arg.startsWith('--port=')) return arg.slice('--port='.length) || DEFAULT_VITE_PORT
  }
  return DEFAULT_VITE_PORT
}

export function formatBanner({ viteUrl, mockPort, accounts }) {
  const accountLines = Object.entries(accounts).map(([role, info]) =>
    info?.password ? `  - ${role}: ${info.email} / ${info.password}` : `  - ${role}: ${info.email}`,
  )
  return [
    'Fishpump local dev-mock ready:',
    `  App UI:  ${viteUrl}`,
    `  Mock TB: http://127.0.0.1:${mockPort}`,
    '  Accounts:',
    ...accountLines,
    `  Tip: toggle mock states (e.g. offline/locked) via http://127.0.0.1:${mockPort}/__mock/`,
  ].join('\n')
}

async function main() {
  const { startMock } = await import('../e2e/mock-tb/server.mjs')
  const appDir = fileURLToPath(new URL('..', import.meta.url))
  const mockPort = Number(process.env.MOCK_TB_PORT) || DEFAULT_MOCK_PORT

  let mock
  try {
    mock = await startMock({ port: mockPort, simulate: true })
  } catch (err) {
    const code = err && typeof err === 'object' && 'code' in err ? err.code : undefined
    if (code === 'EADDRINUSE') {
      console.error(`Port ${mockPort} is already in use (MOCK_TB_PORT=${mockPort}). Stop the existing process or choose another port.`)
    } else {
      console.error(`Failed to start mock ThingsBoard on port ${mockPort}:`, err)
    }
    process.exit(1)
  }

  const accounts = JSON.parse(readFileSync(new URL('../e2e/mock-tb/accounts.json', import.meta.url), 'utf8'))
  const extra = process.argv.slice(2)
  const hasClearScreen = extra.some((arg) => arg === '--clearScreen' || arg.startsWith('--clearScreen='))
  const viteArgs = hasClearScreen ? buildViteArgs(extra) : [...buildViteArgs(extra), '--clearScreen', 'false']
  const viteUrl = `http://localhost:${readVitePort(extra)}`

  const vite = spawn(process.execPath, viteArgs, {
    cwd: appDir,
    stdio: 'inherit',
    env: {
      ...process.env,
      FP_TB_URL: `http://127.0.0.1:${mock.port}`,
      FP_NOTIFY_URL: `http://127.0.0.1:${mock.port}`,
    },
  })

  console.log(`\n${formatBanner({ viteUrl, mockPort: mock.port, accounts })}\n`)

  let shuttingDown = false
  async function shutdown(code = 0) {
    if (shuttingDown) return
    shuttingDown = true
    if (!vite.killed && vite.exitCode === null) {
      vite.kill()
    }
    try {
      await mock.close()
    } catch {
      // ignore close errors during shutdown
    }
    process.exit(code)
  }

  process.on('SIGINT', () => {
    void shutdown(0)
  })
  process.on('SIGTERM', () => {
    void shutdown(0)
  })
  vite.on('exit', (code) => {
    void shutdown(code ?? 0)
  })
  vite.on('error', (err) => {
    console.error('Failed to launch Vite dev server:', err)
    void shutdown(1)
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main()
}
