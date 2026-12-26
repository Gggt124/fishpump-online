import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const DIST = 'dist'
const BUDGET_BYTES = 250 * 1024

const html = readFileSync(join(DIST, 'index.html'), 'utf8')
const assetPaths = new Set([
  ...[...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]),
  ...[...html.matchAll(/<link\b[^>]*\brel="(?:modulepreload|stylesheet)"[^>]*\bhref="([^"]+)"/g)].map((m) => m[1]),
])

let entryJsBytes = 0
let entryCssBytes = 0

for (const raw of assetPaths) {
  const rel = raw.replace(/^\//, '')
  const buf = readFileSync(join(DIST, rel))
  const gz = gzipSync(buf, { level: 9 }).length
  const kb = (gz / 1024).toFixed(2)
  const rawKb = (buf.length / 1024).toFixed(2)
  if (rel.endsWith('.js') || rel.endsWith('.mjs')) entryJsBytes += gz
  else if (rel.endsWith('.css')) entryCssBytes += gz
  console.log(`  ${rel.padEnd(40)} ${kb.padStart(7)} KB gzip (${rawKb} KB raw)`)
}

const totalBytes = entryJsBytes + entryCssBytes
console.log(`\nInitial JS:  ${(entryJsBytes / 1024).toFixed(2)} KB gzip (budget ${(BUDGET_BYTES / 1024).toFixed(0)} KB)`)
console.log(`Initial CSS: ${(entryCssBytes / 1024).toFixed(2)} KB gzip`)
console.log(`Total entry: ${(totalBytes / 1024).toFixed(2)} KB gzip`)

if (entryJsBytes === 0) {
  console.error('FAIL: no entry JS bundle found in dist/index.html')
  process.exit(1)
}
if (entryJsBytes > BUDGET_BYTES) {
  console.error(`FAIL: initial JS bundle ${(entryJsBytes / 1024).toFixed(2)} KB exceeds 250 KB gzip budget`)
  process.exit(1)
}
