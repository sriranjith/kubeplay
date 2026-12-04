import { spawn } from 'node:child_process'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { dirname, extname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHandler } from './local-practice.mjs'

const port = 43157
const origin = `http://127.0.0.1:${port}`
const destination = origin + '/?mode=local'
const marker = '/__kubeplay/launcher'
const root = dirname(dirname(fileURLToPath(import.meta.url)))
const web = join(root, 'site')
const contentTypes = {
  '.html': 'text/html; charset=UTF-8',
  '.js': 'text/javascript; charset=UTF-8',
  '.css': 'text/css; charset=UTF-8',
  '.yaml': 'text/plain; charset=UTF-8',
  '.txt': 'text/plain; charset=UTF-8',
  '.woff2': 'font/woff2',
}

const practice = createHandler(root, {
  manifestDir: join(web, 'practice'),
  workspaceKey: 'kubeplay-guided-practice',
})

function status(res, code) {
  res.writeHead(code, { 'Content-Type': 'text/plain; charset=UTF-8' })
  res.end()
}

async function serve(req, res) {
  if (req.headers.host !== new URL(origin).host) return status(res, 403)
  if (req.method !== 'GET' && req.method !== 'HEAD') return status(res, 405)
  let pathname
  try { pathname = decodeURIComponent(new URL(req.url, origin).pathname) } catch { return status(res, 400) }
  if (pathname === marker) {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=UTF-8', 'Cache-Control': 'no-store' })
    res.end('kubeplay-guided-practice')
    return
  }
  const file = resolve(web, '.' + (pathname === '/' ? '/index.html' : pathname))
  const path = relative(web, file)
  if (!path || path === '..' || path.startsWith('..' + sep)) return status(res, 404)

  let info
  try { info = await stat(file) } catch { return status(res, 404) }
  const type = contentTypes[extname(file)]
  if (!info.isFile() || !type) return status(res, 404)
  res.writeHead(200, {
    'Content-Type': type,
    'Content-Length': info.size,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  })
  if (req.method === 'HEAD') res.end()
  else createReadStream(file).on('error', () => res.destroy()).pipe(res)
}

function openBrowser() {
  if (process.argv.includes('--no-open')) return
  const program = process.platform === 'darwin' ? '/usr/bin/open' : 'xdg-open'
  const child = spawn(program, [destination], { stdio: 'ignore' })
  child.on('error', () => console.log(`Open ${destination} in your browser.`))
  child.on('exit', (code) => { if (code) console.log(`Open ${destination} in your browser.`) })
}

const server = createServer((req, res) => {
  practice(req, res, () => { void serve(req, res).catch(() => res.destroy()) })
})

server.on('error', async (error) => {
  if (error.code === 'EADDRINUSE') {
    try {
      const response = await fetch(origin + marker, { signal: AbortSignal.timeout(1800) })
      if (response.ok && (await response.text()) === 'kubeplay-guided-practice') {
        openBrowser()
        return
      }
    } catch { /* Another process owns the port. */ }
  }
  console.error(`Could not start Guided Practice at ${origin}: ${error.message}`)
  process.exitCode = 1
})

server.listen(port, '127.0.0.1', () => {
  console.log(`Guided Practice is ready at ${destination}`)
  openBrowser()
})
