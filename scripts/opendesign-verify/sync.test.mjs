import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { diffDirs, isIgnoredEntry, parseSyncArgs, syncDirs } from './sync.mjs'

test('isIgnoredEntry skips OpenDesign metadata and OS junk only', () => {
  assert.equal(isIgnoredEntry('.od-frames'), true)
  assert.equal(isIgnoredEntry('.od-skills'), true)
  assert.equal(isIgnoredEntry('.od-manifest.json'), true)
  assert.equal(isIgnoredEntry('.file-versions'), true)
  assert.equal(isIgnoredEntry('index.html.artifact.json'), true)
  assert.equal(isIgnoredEntry('Thumbs.db'), true)
  assert.equal(isIgnoredEntry('.DS_Store'), true)
  assert.equal(isIgnoredEntry('index.html'), false)
  assert.equal(isIgnoredEntry('f-cust-phone.html'), false)
  assert.equal(isIgnoredEntry('dcrender.js'), false)
  assert.equal(isIgnoredEntry('koi.jpg'), false)
})

test('parseSyncArgs extracts mode and optional overrides', () => {
  const parsed = parseSyncArgs(['push', '--dir', './repo', '--od-dir=./od'])
  assert.equal(parsed.mode, 'push')
  assert.equal(parsed.dir, path.resolve('./repo'))
  assert.equal(parsed.odDir, path.resolve('./od'))
  assert.throws(() => parseSyncArgs(['invalid']), /status\|push\|pull/)
})

test('diffDirs classifies same, modified, onlyInRepo, and onlyInOd while ignoring metadata', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'od-sync-diff-'))
  try {
    const repo = path.join(root, 'repo')
    const od = path.join(root, 'od')
    mkdirSync(repo)
    mkdirSync(od)
    mkdirSync(path.join(od, '.od-frames'))
    writeFileSync(path.join(repo, 'index.html'), 'same')
    writeFileSync(path.join(od, 'index.html'), 'same')
    writeFileSync(path.join(repo, 'a.html'), 'v2')
    writeFileSync(path.join(od, 'a.html'), 'v1')
    writeFileSync(path.join(repo, 'repo-only.html'), 'r')
    writeFileSync(path.join(od, 'od-only.html'), 'o')
    writeFileSync(path.join(od, 'index.html.artifact.json'), '{}')
    writeFileSync(path.join(od, '.od-manifest.json'), '{}')

    const d = diffDirs(repo, od)
    assert.deepEqual(d.same, ['index.html'])
    assert.deepEqual(d.modified, ['a.html'])
    assert.deepEqual(d.onlyInRepo, ['repo-only.html'])
    assert.deepEqual(d.onlyInOd, ['od-only.html'])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('syncDirs push copies repo changes into odDir without touching metadata', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'od-sync-push-'))
  try {
    const repo = path.join(root, 'repo')
    const od = path.join(root, 'od')
    mkdirSync(repo)
    mkdirSync(od)
    writeFileSync(path.join(repo, 'index.html'), 'new-repo')
    writeFileSync(path.join(repo, 'extra.js'), 'js')
    writeFileSync(path.join(od, 'index.html'), 'old-od')
    writeFileSync(path.join(od, 'index.html.artifact.json'), '{"keep":true}')

    const res = syncDirs('push', repo, od)
    assert.deepEqual(res.copied.sort(), ['extra.js', 'index.html'])
    assert.equal(readFileSync(path.join(od, 'index.html'), 'utf8'), 'new-repo')
    assert.equal(readFileSync(path.join(od, 'extra.js'), 'utf8'), 'js')
    assert.equal(readFileSync(path.join(od, 'index.html.artifact.json'), 'utf8'), '{"keep":true}')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('syncDirs pull copies odDir changes into repo without copying metadata', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'od-sync-pull-'))
  try {
    const repo = path.join(root, 'repo')
    const od = path.join(root, 'od')
    mkdirSync(repo)
    mkdirSync(od)
    writeFileSync(path.join(repo, 'index.html'), 'old-repo')
    writeFileSync(path.join(od, 'index.html'), 'edited-in-od')
    writeFileSync(path.join(od, 'new-board.html'), 'board')
    writeFileSync(path.join(od, 'index.html.artifact.json'), '{}')
    writeFileSync(path.join(od, '.od-manifest.json'), '{}')

    const res = syncDirs('pull', repo, od)
    assert.deepEqual(res.copied.sort(), ['index.html', 'new-board.html'])
    assert.equal(readFileSync(path.join(repo, 'index.html'), 'utf8'), 'edited-in-od')
    assert.equal(readFileSync(path.join(repo, 'new-board.html'), 'utf8'), 'board')
    assert.throws(() => readFileSync(path.join(repo, 'index.html.artifact.json'), 'utf8'))
    assert.throws(() => readFileSync(path.join(repo, '.od-manifest.json'), 'utf8'))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
