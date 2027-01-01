// Windows can allow editing a folder while rejecting npm's writes there.
// Keep a disposable copy of just the application and tests in the OS temp area.
// No user content, browser profile or OneDrive settings are accessed.
import { cpSync, existsSync, mkdtempSync, watch, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn, spawnSync } from 'node:child_process'

const task = process.argv[2] ?? 'dev'
const tasks = ['dev', 'preview', 'build', 'test', 'test:browser', 'test:native']
if (!tasks.includes(task)) throw Error('Choose ' + tasks.join(', '))
const dir = mkdtempSync(join(tmpdir(), 'hanzi-run-'))
console.log('Running Hanzi in', dir)

const files = ['index.html', 'src', 'public', 'tests', 'vite.config.js', 'playwright.config.js', 'tools']
function copy(path) {
  cpSync(path, join(dir, path), { recursive: true })
}
for (const path of [...files, 'package.json', 'package-lock.json']) copy(path)

function npm(...args) {
  const result = spawnSync(process.execPath, [process.env.npm_execpath, ...args], {
    cwd: dir, stdio: 'inherit',
  })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}

npm('ci', '--no-fund', '--no-audit')
if (task === 'preview') npm('run', 'build')
if (task !== 'dev') {
  npm('run', task)
} else {
  // Start Vite from the temporary install. Keep editing the original files.
  const pending = new Map()
  for (const path of files) {
    const directory = statSync(path).isDirectory()
    watch(path, { recursive: directory }, (_, name) => {
      const file = directory && name ? join(path, name) : path
      clearTimeout(pending.get(file))
      pending.set(file, setTimeout(() => {
        pending.delete(file)
        if (existsSync(file)) copy(file)
      }, 120))
    })
  }
  const server = spawn(process.execPath, [process.env.npm_execpath, 'run', 'dev'], {
    cwd: dir, stdio: 'inherit',
  })
  server.on('exit', status => process.exit(status ?? 1))
}
