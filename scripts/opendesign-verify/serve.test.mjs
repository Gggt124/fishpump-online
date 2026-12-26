import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { DEFAULT_DESIGN_DIR, parseArgs, resolveSafePath, startStaticServer } from './serve.mjs'

test('parseArgs uses DEFAULT_DESIGN_DIR when --dir is omitted', () => {
  const parsed = parseArgs(['shots.json', 'out'])
  assert.deepEqual(parsed.positional, ['shots.json', 'out'])
  assert.equal(parsed.dir, DEFAULT_DESIGN_DIR)
})

test('parseArgs supports --dir <path> and --dir=<path>', () => {
  const a = parseArgs(['shots.json', 'out', '--dir', './custom'])
  assert.deepEqual(a.positional, ['shots.json', 'out'])
  assert.equal(a.dir, path.resolve('./custom'))

  const b = parseArgs(['--dir=./other', 'shots.json', 'out'])
  assert.deepEqual(b.positional, ['shots.json', 'out'])
  assert.equal(b.dir, path.resolve('./other'))
})

test('parseArgs throws when --dir value is missing', () => {
  assert.throws(() => parseArgs(['shots.json', 'out', '--dir']), /--dir/)
  assert.throws(() => parseArgs(['--dir=']), /--dir/)
})

test('resolveSafePath blocks traversal and invalid encoding', () => {
  const root = path.resolve('/tmp/od-root')
  assert.equal(resolveSafePath(root, '/'), path.join(root, 'index.html'))
  assert.equal(resolveSafePath(root, '/f-cust-phone.html?theme=dark'), path.join(root, 'f-cust-phone.html'))
  assert.equal(resolveSafePath(root, '/../secret.txt'), null)
  assert.equal(resolveSafePath(root, '/%2e%2e/secret.txt'), null)
  assert.equal(resolveSafePath(root, '/%E0%A4%A'), null)
})

test('startStaticServer throws clear error for missing directory', async () => {
  const missing = path.join(tmpdir(), `od-missing-${Date.now()}`)
  await assert.rejects(() => startStaticServer(missing), /not found|does not exist/i)
})

test('startStaticServer serves files with MIME types, returns 404/403, and closes cleanly', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'od-serve-'))
  try {
    writeFileSync(path.join(dir, 'index.html'), '<h1>ok</h1>', 'utf8')
    writeFileSync(path.join(dir, 'app.js'), 'console.log(1)', 'utf8')

    const srv = await startStaticServer(dir)
    try {
      assert.match(srv.url, /^http:\/\/127\.0\.0\.1:\d+$/)

      const rHtml = await fetch(`${srv.url}/`)
      assert.equal(rHtml.status, 200)
      assert.match(rHtml.headers.get('content-type') || '', /text\/html/)
      assert.equal(await rHtml.text(), '<h1>ok</h1>')

      const rJs = await fetch(`${srv.url}/app.js`)
      assert.equal(rJs.status, 200)
      assert.match(rJs.headers.get('content-type') || '', /javascript/)

      const r404 = await fetch(`${srv.url}/missing.html`)
      assert.equal(r404.status, 404)

      const rFav = await fetch(`${srv.url}/favicon.ico`)
      assert.equal(rFav.status, 204)

      const rTrav = await fetch(`${srv.url}/..%2f..%2fetc%2fpasswd`)
      assert.equal(rTrav.status, 403)
    } finally {
      await srv.close()
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
