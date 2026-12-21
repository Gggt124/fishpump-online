import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { diffDirs, isIgnoredEntry, parseSyncArgs, syncDirs } from './sync.mjs'

const OLD_TIME = new Date('2026-01-01T00:00:00.000Z')
const NEW_TIME = new Date('2026-01-02T00:00:00.000Z')

function writeTimed(filePath, content, time) {
  mkdirSync(path.dirname(filePath), { recursive: true })
  writeFileSync(filePath, content)
  utimesSync(filePath, time, time)
}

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

test('parseSyncArgs extracts mode, force flag, and optional overrides', () => {
  const parsed = parseSyncArgs(['push', '--force', '--dir', './repo', '--od-dir=./od'])
  assert.equal(parsed.mode, 'push')
  assert.equal(parsed.force, true)
  assert.equal(parsed.dir, path.resolve('./repo'))
  assert.equal(parsed.odDir, path.resolve('./od'))
  assert.equal(parseSyncArgs(['status']).force, false)
  assert.throws(() => parseSyncArgs(['invalid']), /status\|push\|pull/)
})

test('diffDirs classifies same, modified, onlyInRepo, and onlyInOd recursively while ignoring metadata', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'od-sync-diff-'))
  try {
    const repo = path.join(root, 'repo')
    const od = path.join(root, 'od')
    mkdirSync(repo)
    mkdirSync(od)
    mkdirSync(path.join(od, '.od-frames'))
    writeTimed(path.join(repo, 'index.html'), 'same', OLD_TIME)
    writeTimed(path.join(od, 'index.html'), 'same', OLD_TIME)
    writeTimed(path.join(repo, 'a.html'), 'v2', NEW_TIME)
    writeTimed(path.join(od, 'a.html'), 'v1', OLD_TIME)
    writeTimed(path.join(repo, 'sub', 'b.html'), 'repo-b', OLD_TIME)
    writeTimed(path.join(od, 'sub', 'b.html'), 'od-b', NEW_TIME)
    writeTimed(path.join(repo, 'c.html'), 'repo-c', OLD_TIME)
    writeTimed(path.join(od, 'c.html'), 'od-c', OLD_TIME)
    writeTimed(path.join(repo, 'repo-only.html'), 'r', OLD_TIME)
    writeTimed(path.join(od, 'sketches', 'od-only.png'), 'o', NEW_TIME)
    writeTimed(path.join(od, 'index.html.artifact.json'), '{}', NEW_TIME)
    writeTimed(path.join(od, '.od-manifest.json'), '{}', NEW_TIME)
    writeTimed(path.join(od, 'sub', 'b.html.artifact.json'), '{}', NEW_TIME)
    writeTimed(path.join(od, 'sub', '.od-cache', 'junk.bin'), 'x', NEW_TIME)

    const d = diffDirs(repo, od)
    assert.deepEqual(d.same, ['index.html'])
    assert.deepEqual(d.modified, ['a.html', 'c.html', 'sub/b.html'])
    assert.deepEqual(d.onlyInRepo, ['repo-only.html'])
    assert.deepEqual(d.onlyInOd, ['sketches/od-only.png'])
    assert.deepEqual(
      d.modifiedDetails.map((item) => [item.path, item.newer]),
      [
        ['a.html', 'repo'],
        ['c.html', 'equal'],
        ['sub/b.html', 'od'],
      ],
    )
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('syncDirs push copies newer repo changes and nested files into odDir without touching metadata', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'od-sync-push-'))
  try {
    const repo = path.join(root, 'repo')
    const od = path.join(root, 'od')
    mkdirSync(repo)
    mkdirSync(od)
    writeTimed(path.join(repo, 'index.html'), 'new-repo', NEW_TIME)
    writeTimed(path.join(repo, 'assets', 'extra.js'), 'js', NEW_TIME)
    writeTimed(path.join(od, 'index.html'), 'old-od', OLD_TIME)
    writeTimed(path.join(od, 'index.html.artifact.json'), '{"keep":true}', NEW_TIME)

    const res = syncDirs('push', repo, od)
    assert.deepEqual(res.copied.sort(), ['assets/extra.js', 'index.html'])
    assert.deepEqual(res.skipped, [])
    assert.equal(readFileSync(path.join(od, 'index.html'), 'utf8'), 'new-repo')
    assert.equal(readFileSync(path.join(od, 'assets', 'extra.js'), 'utf8'), 'js')
    assert.equal(readFileSync(path.join(od, 'index.html.artifact.json'), 'utf8'), '{"keep":true}')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('syncDirs push skips od-newer and equal-mtime conflicts unless force is true', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'od-sync-push-conflict-'))
  try {
    const repo = path.join(root, 'repo')
    const od = path.join(root, 'od')
    writeTimed(path.join(repo, 'sketch.html'), 'stale-repo', OLD_TIME)
    writeTimed(path.join(od, 'sketch.html'), 'fresh-od', NEW_TIME)
    writeTimed(path.join(repo, 'tie.html'), 'repo-tie', OLD_TIME)
    writeTimed(path.join(od, 'tie.html'), 'od-tie', OLD_TIME)
    writeTimed(path.join(repo, 'ok.html'), 'new-repo', NEW_TIME)
    writeTimed(path.join(od, 'ok.html'), 'old-od', OLD_TIME)

    const guarded = syncDirs('push', repo, od)
    assert.deepEqual(guarded.copied, ['ok.html'])
    assert.deepEqual(
      guarded.skipped.map((item) => [item.path, item.newer]),
      [
        ['sketch.html', 'od'],
        ['tie.html', 'equal'],
      ],
    )
    assert.equal(readFileSync(path.join(od, 'sketch.html'), 'utf8'), 'fresh-od')
    assert.equal(readFileSync(path.join(od, 'tie.html'), 'utf8'), 'od-tie')
    assert.equal(readFileSync(path.join(od, 'ok.html'), 'utf8'), 'new-repo')

    const forced = syncDirs('push', repo, od, { force: true })
    assert.deepEqual(forced.copied.sort(), ['sketch.html', 'tie.html'])
    assert.deepEqual(forced.skipped, [])
    assert.equal(readFileSync(path.join(od, 'sketch.html'), 'utf8'), 'stale-repo')
    assert.equal(readFileSync(path.join(od, 'tie.html'), 'utf8'), 'repo-tie')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('syncDirs pull copies newer odDir changes and nested uploads into repo without copying metadata', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'od-sync-pull-'))
  try {
    const repo = path.join(root, 'repo')
    const od = path.join(root, 'od')
    mkdirSync(repo)
    mkdirSync(od)
    writeTimed(path.join(repo, 'index.html'), 'old-repo', OLD_TIME)
    writeTimed(path.join(od, 'index.html'), 'edited-in-od', NEW_TIME)
    writeTimed(path.join(od, 'uploads', 'sketch.png'), 'png', NEW_TIME)
    writeTimed(path.join(od, 'index.html.artifact.json'), '{}', NEW_TIME)
    writeTimed(path.join(od, '.od-manifest.json'), '{}', NEW_TIME)

    const res = syncDirs('pull', repo, od)
    assert.deepEqual(res.copied.sort(), ['index.html', 'uploads/sketch.png'])
    assert.deepEqual(res.skipped, [])
    assert.equal(readFileSync(path.join(repo, 'index.html'), 'utf8'), 'edited-in-od')
    assert.equal(readFileSync(path.join(repo, 'uploads', 'sketch.png'), 'utf8'), 'png')
    assert.throws(() => readFileSync(path.join(repo, 'index.html.artifact.json'), 'utf8'))
    assert.throws(() => readFileSync(path.join(repo, '.od-manifest.json'), 'utf8'))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('syncDirs pull skips repo-newer and equal-mtime conflicts unless force is true', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'od-sync-pull-conflict-'))
  try {
    const repo = path.join(root, 'repo')
    const od = path.join(root, 'od')
    writeTimed(path.join(repo, 'board.html'), 'fresh-repo', NEW_TIME)
    writeTimed(path.join(od, 'board.html'), 'stale-od', OLD_TIME)
    writeTimed(path.join(repo, 'tie.html'), 'repo-tie', OLD_TIME)
    writeTimed(path.join(od, 'tie.html'), 'od-tie', OLD_TIME)

    const guarded = syncDirs('pull', repo, od)
    assert.deepEqual(guarded.copied, [])
    assert.deepEqual(
      guarded.skipped.map((item) => [item.path, item.newer]),
      [
        ['board.html', 'repo'],
        ['tie.html', 'equal'],
      ],
    )
    assert.equal(readFileSync(path.join(repo, 'board.html'), 'utf8'), 'fresh-repo')
    assert.equal(readFileSync(path.join(repo, 'tie.html'), 'utf8'), 'repo-tie')

    const forced = syncDirs('pull', repo, od, { force: true })
    assert.deepEqual(forced.copied.sort(), ['board.html', 'tie.html'])
    assert.deepEqual(forced.skipped, [])
    assert.equal(readFileSync(path.join(repo, 'board.html'), 'utf8'), 'stale-od')
    assert.equal(readFileSync(path.join(repo, 'tie.html'), 'utf8'), 'od-tie')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
