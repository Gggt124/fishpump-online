// Shared static HTTP server and CLI arg helper for OpenDesign verification scripts.
import { existsSync, readFileSync, statSync } from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
export const DEFAULT_DESIGN_DIR = path.resolve(here, '..', '..', 'design', 'opendesign')

export const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.ico': 'image/x-icon',
}

export function parseArgs(argv) {
  const positional = []
  let dir = DEFAULT_DESIGN_DIR
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--dir') {
      const next = argv[i + 1]
      if (!next || next.startsWith('--')) throw new Error('Missing value for --dir')
      dir = path.resolve(next)
      i++
    } else if (arg.startsWith('--dir=')) {
      const value = arg.slice('--dir='.length).trim()
      if (!value) throw new Error('Missing value for --dir')
      dir = path.resolve(value)
    } else {
      positional.push(arg)
    }
  }
  return { positional, dir }
}

export function resolveSafePath(rootDir, rawUrl) {
  const pathPart = String(rawUrl || '/').split(/[?#]/, 1)[0]
  let decoded
  try {
    decoded = decodeURIComponent(pathPart)
  } catch {
    return null
  }
  const normalized = decoded.replace(/\\/g, '/')
  if (normalized.split('/').includes('..')) return null
  const rel = normalized === '/' ? 'index.html' : normalized.replace(/^\/+/, '')
  const resolvedRoot = path.resolve(rootDir)
  const resolvedTarget = path.resolve(resolvedRoot, rel)
  const inside = resolvedTarget === resolvedRoot || resolvedTarget.startsWith(resolvedRoot + path.sep)
  return inside ? resolvedTarget : null
}

export function startStaticServer(rootDir) {
  const resolvedRoot = path.resolve(rootDir)
  if (!existsSync(resolvedRoot) || !statSync(resolvedRoot).isDirectory()) {
    return Promise.reject(new Error(`Design directory not found: ${resolvedRoot}`))
  }

  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const target = resolveSafePath(resolvedRoot, req.url || '/')
      if (!target) {
        res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' })
        res.end('Forbidden')
        return
      }
      if (!existsSync(target) || statSync(target).isDirectory()) {
        if (path.relative(resolvedRoot, target) === 'favicon.ico') {
          res.writeHead(204)
          res.end()
          return
        }
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
        res.end('Not found')
        return
      }
      const ext = path.extname(target).toLowerCase()
      res.writeHead(200, { 'content-type': MIME_TYPES[ext] || 'application/octet-stream' })
      res.end(readFileSync(target))
    })

    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', reject)
      const addr = server.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      const url = `http://127.0.0.1:${port}`
      const close = () =>
        new Promise((res, rej) => {
          server.close((err) => (err ? rej(err) : res()))
        })
      resolve({ server, port, url, close })
    })
  })
}
