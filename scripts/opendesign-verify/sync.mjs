// Two-way sync helper between Git-tracked design/opendesign/ and the OpenDesign desktop project folder.
// Usage: node scripts/opendesign-verify/sync.mjs <status|push|pull> [--dir <path>] [--od-dir <path>] [--project <id>]
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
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
  for (const name of readdirSync(dir).sort()) {
    if (isIgnoredEntry(name)) continue
    const full = path.join(dir, name)
    if (!statSync(full).isFile()) continue
    map.set(name, sha256File(full))
  }
  return map
}

export function diffDirs(repoDir, odDir) {
  const repoFiles = listDesignFiles(repoDir)
  const odFiles = listDesignFiles(odDir)
  const onlyInRepo = []
  const onlyInOd = []
  const modified = []
  const same = []

  for (const [name, hash] of repoFiles) {
    if (!odFiles.has(name)) onlyInRepo.push(name)
    else if (odFiles.get(name) === hash) same.push(name)
    else modified.push(name)
  }
  for (const name of odFiles.keys()) {
    if (!repoFiles.has(name)) onlyInOd.push(name)
  }
  return { onlyInRepo, onlyInOd, modified, same }
}

export function syncDirs(mode, repoDir, odDir) {
  if (mode !== 'status' && mode !== 'push' && mode !== 'pull') {
    throw new Error('Mode must be status|push|pull')
  }
  const diff = diffDirs(repoDir, odDir)
  const copied = []
  if (mode === 'push') {
    for (const name of [...diff.onlyInRepo, ...diff.modified].sort()) {
      copyFileSync(path.join(repoDir, name), path.join(odDir, name))
      copied.push(name)
    }
  } else if (mode === 'pull') {
    for (const name of [...diff.onlyInOd, ...diff.modified].sort()) {
      copyFileSync(path.join(odDir, name), path.join(repoDir, name))
      copied.push(name)
    }
  }
  return { copied, diff }
}

export function parseSyncArgs(argv) {
  const positional = []
  let dir = DEFAULT_DESIGN_DIR
  let project = process.env.OPENDESIGN_PROJECT_ID || DEFAULT_OD_PROJECT_ID
  let odDir = ''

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
    else positional.push(arg)
  }

  const mode = positional[0] || 'status'
  if (mode !== 'status' && mode !== 'push' && mode !== 'pull') {
    throw new Error('Mode must be status|push|pull')
  }
  return { mode, dir, odDir: odDir || resolveDefaultOdDir(project), project }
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
    const { copied, diff } = syncDirs(opts.mode, opts.dir, opts.odDir)
    console.log(JSON.stringify({ mode: opts.mode, repoDir: opts.dir, odDir: opts.odDir, copied, ...diff }, null, 2))
  } catch (err) {
    console.error(err.message)
    process.exit(1)
  }
}
