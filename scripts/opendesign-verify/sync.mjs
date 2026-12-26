// Two-way sync helper between Git-tracked design/opendesign/ and the OpenDesign desktop project folder.
// Usage: node scripts/opendesign-verify/sync.mjs <status|push|pull> [--dir <path>] [--od-dir <path>] [--project <id>] [--force]
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEFAULT_DESIGN_DIR } from './serve.mjs'

export const DEFAULT_OD_PROJECT_ID = '9cfa9fed-ffd6-415b-b0a4-dd41e94ce8b0'

export function resolveDefaultOdDir(projectId = process.env.OPENDESIGN_PROJECT_ID || DEFAULT_OD_PROJECT_ID) {
  const appData = process.env.APPDATA || ''
  return path.join(appData, 'Open Design', 'namespaces', 'release-stable-win', 'data', 'projects', projectId)
}

export function isIgnoredEntry(name) {
  return (
    name.startsWith('.od-') ||
    name === '.file-versions' ||
    name === '.git' ||
    name === '.DS_Store' ||
    name === 'Thumbs.db' ||
    name.endsWith('.artifact.json')
  )
}

function sha256File(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex')
}

export function listDesignFiles(dir) {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    throw new Error(`Directory not found: ${path.resolve(dir)}`)
  }
  const map = new Map()
  const walk = (currentDir, relPrefix) => {
    for (const name of readdirSync(currentDir).sort()) {
      if (isIgnoredEntry(name)) continue
      const full = path.join(currentDir, name)
      const rel = relPrefix ? `${relPrefix}/${name}` : name
      const stat = statSync(full)
      if (stat.isDirectory()) {
        walk(full, rel)
      } else if (stat.isFile()) {
        map.set(rel, { hash: sha256File(full), mtimeMs: stat.mtimeMs })
      }
    }
  }
  walk(dir, '')
  return new Map([...map.entries()].sort(([a], [b]) => a.localeCompare(b)))
}

function compareMtime(repoMtime, odMtime) {
  if (Math.abs(repoMtime - odMtime) < 1) return 'equal'
  return repoMtime > odMtime ? 'repo' : 'od'
}

export function diffDirs(repoDir, odDir) {
  const repoFiles = listDesignFiles(repoDir)
  const odFiles = listDesignFiles(odDir)
  const onlyInRepo = []
  const onlyInOd = []
  const modified = []
  const modifiedDetails = []
  const same = []

  for (const [relPath, repoMeta] of repoFiles) {
    const odMeta = odFiles.get(relPath)
    if (!odMeta) onlyInRepo.push(relPath)
    else if (odMeta.hash === repoMeta.hash) same.push(relPath)
    else {
      modified.push(relPath)
      modifiedDetails.push({
        path: relPath,
        repoMtime: new Date(repoMeta.mtimeMs).toISOString(),
        odMtime: new Date(odMeta.mtimeMs).toISOString(),
        newer: compareMtime(repoMeta.mtimeMs, odMeta.mtimeMs),
      })
    }
  }
  for (const relPath of odFiles.keys()) {
    if (!repoFiles.has(relPath)) onlyInOd.push(relPath)
  }
  onlyInRepo.sort()
  onlyInOd.sort()
  modified.sort()
  modifiedDetails.sort((a, b) => a.path.localeCompare(b.path))
  same.sort()
  return { onlyInRepo, onlyInOd, modified, modifiedDetails, same }
}

function copyWithParents(src, dst) {
  mkdirSync(path.dirname(dst), { recursive: true })
  copyFileSync(src, dst)
}

export function syncDirs(mode, repoDir, odDir, { force = false } = {}) {
  if (mode !== 'status' && mode !== 'push' && mode !== 'pull') {
    throw new Error('Mode must be status|push|pull')
  }
  const diff = diffDirs(repoDir, odDir)
  const copied = []
  const skipped = []
  if (mode === 'push') {
    for (const relPath of diff.onlyInRepo) {
      copyWithParents(path.join(repoDir, relPath), path.join(odDir, relPath))
      copied.push(relPath)
    }
    for (const detail of diff.modifiedDetails) {
      if (force || detail.newer === 'repo') {
        copyWithParents(path.join(repoDir, detail.path), path.join(odDir, detail.path))
        copied.push(detail.path)
      } else {
        skipped.push(detail)
      }
    }
  } else if (mode === 'pull') {
    for (const relPath of diff.onlyInOd) {
      copyWithParents(path.join(odDir, relPath), path.join(repoDir, relPath))
      copied.push(relPath)
    }
    for (const detail of diff.modifiedDetails) {
      if (force || detail.newer === 'od') {
        copyWithParents(path.join(odDir, detail.path), path.join(repoDir, detail.path))
        copied.push(detail.path)
      } else {
        skipped.push(detail)
      }
    }
  }
  copied.sort()
  return { copied, skipped, diff }
}

export function parseSyncArgs(argv) {
  const positional = []
  let dir = DEFAULT_DESIGN_DIR
  let project = process.env.OPENDESIGN_PROJECT_ID || DEFAULT_OD_PROJECT_ID
  let odDir = ''
  let force = false

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    const readVal = (flag) => {
      if (arg === flag) {
        const next = argv[i + 1]
        if (!next || next.startsWith('--')) throw new Error(`Missing value for ${flag}`)
        i++
        return next
      }
      const value = arg.slice(flag.length + 1).trim()
      if (!value) throw new Error(`Missing value for ${flag}`)
      return value
    }
    if (arg === '--dir' || arg.startsWith('--dir=')) dir = path.resolve(readVal('--dir'))
    else if (arg === '--od-dir' || arg.startsWith('--od-dir=')) odDir = path.resolve(readVal('--od-dir'))
    else if (arg === '--project' || arg.startsWith('--project=')) project = readVal('--project')
    else if (arg === '--force') force = true
    else positional.push(arg)
  }

  const mode = positional[0] || 'status'
  if (mode !== 'status' && mode !== 'push' && mode !== 'pull') {
    throw new Error('Mode must be status|push|pull')
  }
  return { mode, dir, odDir: odDir || resolveDefaultOdDir(project), project, force }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  let opts
  try {
    opts = parseSyncArgs(process.argv.slice(2))
  } catch (err) {
    console.error(err.message)
    process.exit(1)
  }
  try {
    const { copied, skipped, diff } = syncDirs(opts.mode, opts.dir, opts.odDir, { force: opts.force })
    console.log(
      JSON.stringify({ mode: opts.mode, force: opts.force, repoDir: opts.dir, odDir: opts.odDir, copied, skipped, ...diff }, null, 2),
    )
    if (skipped.length > 0) process.exit(2)
  } catch (err) {
    console.error(err.message)
    process.exit(1)
  }
}
