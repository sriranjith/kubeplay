import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { access, mkdir, open, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { formatCommand, practiceSequence } from '../src/practice/workflow.ts'

const prefix = '/__kubeplay/local/'
const nodeImage = 'kindest/node:v1.37.0@sha256:a1ed56cfb0e7b93589bdf97c8cd566405a265939e3620fc4f5de89adff580ae5'
const loopback = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])
const hostPattern = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i
const platform = { darwin: 'darwin', linux: 'linux' }[process.platform]
const arch = { arm64: 'arm64', x64: 'amd64' }[process.arch]
const canInstall = Boolean(platform && arch)
const kubectlVersion = 'v1.37.0'
const kindVersion = 'v0.33.0'
const appImage = 'docker.io/library/busybox:1.36.1'
const initial = { completed: 0, cursor: 0, runtime: null }
const runtimeApps = ['/Applications/Docker.app', '/Applications/OrbStack.app']

function execute(tool, args, { cwd, env = process.env, timeout = 155_000, onOutput } = {}) {
  return new Promise((resolve) => {
    const child = spawn(tool, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'], shell: false, windowsHide: true })
    let output = ''
    let timedOut = false
    let terminated
    const deadline = setTimeout(() => {
      timedOut = true
      child.kill('SIGTERM')
      terminated = setTimeout(() => child.kill('SIGKILL'), 3000)
    }, timeout)
    const collect = (stream) => {
      stream.setEncoding('utf8')
      stream.on('data', (chunk) => {
        const visible = chunk.slice(0, Math.max(0, 96_000 - output.length))
        output += visible
        if (visible) onOutput?.(visible)
      })
    }
    collect(child.stdout)
    collect(child.stderr)
    child.once('error', (error) => {
      output += error.code === 'ENOENT' ? 'Tool not found.\n' : error.message + '\n'
      onOutput?.(output)
    })
    child.once('close', (code) => {
      clearTimeout(deadline)
      clearTimeout(terminated)
      if (timedOut) onOutput?.('\nKubeplay stopped waiting for this command.\n')
      resolve({ ok: code === 0 && !timedOut, output, timedOut })
    })
  })
}

function respond(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(body))
}

async function readBody(req) {
  let body = ''
  for await (const chunk of req) {
    body += chunk
    if (body.length > 1024) throw new Error('Request is too large.')
  }
  return JSON.parse(body || '{}')
}

async function exists(path) {
  try { await access(path); return true } catch { return false }
}

async function installedRuntimeApp() {
  if (process.platform !== 'darwin') return null
  for (const path of runtimeApps) {
    if (await exists(path)) return path
  }
  return null
}

function localDockerEndpoint(value) {
  return typeof value === 'string' && (value.startsWith('unix:///') || value.startsWith('npipe:////./pipe/'))
}

function isolatedDockerEnv(context) {
  const env = { ...process.env, KIND_EXPERIMENTAL_PROVIDER: 'docker' }
  delete env.DOCKER_HOST
  delete env.DOCKER_TLS_VERIFY
  delete env.DOCKER_CERT_PATH
  if (context) env.DOCKER_CONTEXT = context
  else delete env.DOCKER_CONTEXT
  return env
}

async function dockerRuntime(pinned) {
  const result = await execute('docker', ['context', 'ls', '--format', '{{json .}}'], { env: isolatedDockerEnv(), timeout: 3500 })
  if (!result.ok) return { runtime: null, rootless: false }
  const contexts = result.output.trim().split('\n').flatMap((line) => {
    try { return [JSON.parse(line)] } catch { return [] }
  }).filter((entry) => !entry.Error && localDockerEndpoint(entry.DockerEndpoint))
  const active = contexts.find((context) => context.Name === process.env.DOCKER_CONTEXT) ?? contexts.find((context) => context.Current)
  const candidates = pinned
    ? contexts.filter((entry) => entry.Name === pinned.context && entry.DockerEndpoint === pinned.endpoint)
    : [...new Set([active, ...contexts].filter(Boolean))].slice(0, 8)
  const checks = await Promise.all(candidates.map(async ({ Name, DockerEndpoint }) => {
    const detection = await execute('docker', ['--context', Name, 'info', '--format', '{{json .SecurityOptions}}'], { env: isolatedDockerEnv(Name), timeout: 3500 })
    if (!detection.ok) return null
    return { context: Name, endpoint: DockerEndpoint, rootless: detection.output.includes('name=rootless') }
  }))
  const rootless = checks.find((entry) => entry?.rootless)
  const selected = checks.find((entry) => entry && !entry.rootless) ?? (process.platform === 'linux' ? rootless : null)
  return { runtime: selected ? { context: selected.context, endpoint: selected.endpoint } : null, rootless: Boolean(rootless) }
}

async function downloadTool(name, url, checksumUrl, output, log) {
  const temporary = output + '.download'
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const checksum = await fetch(checksumUrl, { signal: AbortSignal.timeout(20_000) })
      if (!checksum.ok) throw new Error(`Checksum server returned HTTP ${checksum.status}.`)
      const expected = (await checksum.text()).trim().split(/\s+/)[0].toLowerCase()
      if (!/^[a-f0-9]{64}$/.test(expected)) throw new Error('The published checksum was invalid.')
      const binary = await fetch(url, { signal: AbortSignal.timeout(150_000) })
      if (!binary.ok || !binary.body) throw new Error(`Download server returned HTTP ${binary.status}.`)
      const hash = createHash('sha256')
      let received = 0
      const inspect = new Transform({ transform(chunk, _encoding, done) {
        received += chunk.length
        if (received > 125_000_000) { done(new Error('The download was larger than expected.')); return }
        hash.update(chunk)
        done(null, chunk)
      } })
      await pipeline(Readable.fromWeb(binary.body), inspect, createWriteStream(temporary, { mode: 0o700 }))
      if (hash.digest('hex') !== expected) throw new Error('The download did not match its published checksum.')
      await rename(temporary, output)
      log(`${name} verified.\n`)
      return
    } catch (error) {
      await rm(temporary, { force: true })
      if (attempt === 1) throw new Error(`Could not download ${name} from its official release. ${error.message} ${error.cause?.code ?? ''}`.trim())
      log(`Retrying the ${name} download…\n`)
    }
  }
}

export function localPractice() {
  function attach(server, host = 'localhost') {
    if (typeof host !== 'string' || !(hostPattern.test(host) || host === '::1')) return
    server.middlewares.use(createHandler(server.config.root))
  }
  return {
    name: 'kubeplay-local-practice',
    configureServer(server) { attach(server, server.config.server.host) },
    configurePreviewServer(server) { attach(server, server.config.preview.host) },
  }
}

export function createHandler(root, { workspaceKey = root, manifestDir = join(root, 'public', 'practice') } = {}) {
  const workspace = createHash('sha256').update(workspaceKey).digest('hex').slice(0, 12)
  const cluster = 'kubeplay-local-' + workspace
  const context = 'kind-' + cluster
  const stateDir = join(homedir(), '.kubeplay', workspace)
  const stateFile = join(stateDir, 'practice.json')
  const lockFile = join(stateDir, 'active.lock')
  const kubeconfig = join(stateDir, 'kubeconfig')
  const toolDir = join(stateDir, 'bin')
  let busy = false

  async function load() {
    try { return JSON.parse(await readFile(stateFile, 'utf8')) } catch (error) {
      if (error.code === 'ENOENT') return { ...initial }
      throw error
    }
  }

  async function save(state) {
    await writeFile(stateFile + '.tmp', JSON.stringify(state), { mode: 0o600 })
    await rename(stateFile + '.tmp', stateFile)
  }

  async function lock() {
    await mkdir(stateDir, { recursive: true, mode: 0o700 })
    let handle
    try { handle = await open(lockFile, 'wx', 0o600) } catch (error) {
      if (error.code === 'EEXIST') return null
      throw error
    }
    try { await handle.writeFile(String(process.pid)) } catch (error) {
      await handle.close()
      await rm(lockFile, { force: true })
      throw error
    }
    return async () => {
      try { await handle.close() } finally { await rm(lockFile, { force: true }) }
    }
  }

  async function clearStaleLock() {
    let metadata
    try { metadata = await stat(lockFile) } catch (error) {
      if (error.code === 'ENOENT') return
      throw error
    }
    if (Date.now() - metadata.mtimeMs < 30_000) return
    const pid = Number(await readFile(lockFile, 'utf8').catch(() => ''))
    if (Number.isSafeInteger(pid) && pid > 0) {
      try { process.kill(pid, 0); return } catch (error) { if (error.code !== 'ESRCH') return }
    }
    // Re-read the inode to avoid removing a fresh lease acquired by a different server.
    const current = await stat(lockFile).catch(() => null)
    if (current?.ino === metadata.ino && current.mtimeMs === metadata.mtimeMs) await rm(lockFile, { force: true })
  }

  async function tool(name) {
    const managed = join(toolDir, name)
    return await exists(managed) ? managed : name
  }

  async function kubectl(args, options = {}) {
    return execute(await tool('kubectl'), ['--kubeconfig', kubeconfig, ...args], options)
  }

  async function checkTools() {
    const [kind, client] = await Promise.all([
      tool('kind').then((bin) => execute(bin, ['version'], { timeout: 4000 })),
      tool('kubectl').then((bin) => execute(bin, ['version', '--client', '-o', 'json'], { timeout: 4000 })),
    ])
    const release = kind.output.match(/\bkind v(\d+)\.(\d+)/)
    let supportedClient = false
    try {
      const version = JSON.parse(client.output).clientVersion
      supportedClient = Number(version.major) === 1 && Math.abs(Number.parseInt(version.minor, 10) - 37) <= 1
    } catch { /* A missing tool has no JSON version. */ }
    return { kind: Boolean(kind.ok && release && (Number(release[1]) > 0 || Number(release[2]) >= 33)), kubectl: client.ok && supportedClient }
  }

  async function isPracticeConfig() {
    if (!await exists(kubeconfig)) return false
    const result = await kubectl(['config', 'view', '--minify', '-o', 'json'], { timeout: 4000 })
    if (!result.ok) return false
    try {
      const config = JSON.parse(result.output)
      const upstream = new URL(config.clusters[0].cluster.server)
      return config['current-context'] === context && upstream.protocol === 'https:' &&
        (upstream.hostname === '127.0.0.1' || upstream.hostname === 'localhost' || upstream.hostname === '[::1]') &&
        config.users.length === 1 && !config.users[0].user.exec && !config.users[0].user['auth-provider']
    } catch { return false }
  }

  async function status() {
    const state = await load()
    const [tools, detection, configured, launcher] = await Promise.all([
      checkTools(),
      dockerRuntime(state.runtime),
      state.runtime ? isPracticeConfig() : false,
      installedRuntimeApp(),
    ])
    const ready = configured && (await kubectl(['--context', context, '--request-timeout=4s', 'get', '--raw=/readyz'], { timeout: 6000 })).ok
    return {
      context, ...tools, runtime: detection.runtime?.context ?? null, canInstall,
      rootlessRuntime: !detection.runtime && detection.rootless,
      runtimeApp: launcher?.split('/').at(-1)?.replace(/\.app$/, '') ?? null,
      cluster: state.runtime ? (ready ? 'ready' : 'offline') : 'missing', completed: state.completed,
      busy: busy || await exists(lockFile),
    }
  }

  async function snapshot() {
    const state = await load()
    if (!state.runtime || !await isPracticeConfig()) return { error: 'The practice cluster is unavailable.' }
    const flags = ['--context', context, '--request-timeout=4s']
    const [nodes, workload] = await Promise.all([
      kubectl([...flags, 'get', 'nodes'], { timeout: 5500 }),
      kubectl([...flags, '-n', 'kubeplay-lab', 'get', 'deploy,pods,svc,pvc'], { timeout: 5500 }),
    ])
    return { nodes: nodes.output, workload: workload.output, ...(nodes.ok ? {} : { error: 'The local API server did not answer.' }) }
  }

  async function install(log) {
    if (!canInstall) throw new Error('Install kind and kubectl for this operating system, then refresh setup.')
    await mkdir(toolDir, { recursive: true, mode: 0o700 })
    const kindUrl = `https://github.com/kubernetes-sigs/kind/releases/download/${kindVersion}/kind-${platform}-${arch}`
    const kubectlUrl = `https://dl.k8s.io/release/${kubectlVersion}/bin/${platform}/${arch}/kubectl`
    log(`Downloading kind ${kindVersion} and kubectl ${kubectlVersion} to Kubeplay’s private tools directory.\n`)
    const compatible = await checkTools()
    if (!compatible.kind) await downloadTool('kind', kindUrl, kindUrl + '.sha256sum', join(toolDir, 'kind'), log)
    if (!compatible.kubectl) await downloadTool('kubectl', kubectlUrl, kubectlUrl + '.sha256', join(toolDir, 'kubectl'), log)
    log('Both practice tools are available.\n')
  }

  async function create(log) {
    const state = await load()
    if (state.runtime) throw new Error('This workspace already has a practice cluster. Refresh its status or remove it to start over.')
    const tools = await checkTools()
    if (!tools.kind || !tools.kubectl) throw new Error('Install compatible practice tools before creating Kubernetes.')
    const { runtime, rootless } = await dockerRuntime()
    if (!runtime) throw new Error(rootless ? 'The detected rootless runtime cannot start this practice cluster. Open OrbStack or Docker Desktop and refresh setup.' : 'Start your local Docker-compatible app and refresh setup.')
    const env = { ...isolatedDockerEnv(runtime.context), KUBECONFIG: kubeconfig }
    const result = await execute(await tool('kind'), ['create', 'cluster', '--name', cluster, '--kubeconfig', kubeconfig, '--image', nodeImage, '--wait', '180s'], { env, timeout: 480_000, onOutput: log })
    if (!result.ok) throw new Error('kind could not create the practice cluster. See the output for the cause.')
    await save({ ...initial, runtime })
    if (!await isPracticeConfig()) throw new Error('kind created a cluster, but the private local connection could not be verified.')
    log('Practice cluster ready. Use Run locally for the first command.\n')
  }

  async function launchRuntime(log) {
    const app = await installedRuntimeApp()
    if (!app) throw new Error('Open your Docker-compatible app, then refresh setup.')
    const result = await execute('/usr/bin/open', ['-a', app], { timeout: 12_000, onOutput: log })
    if (!result.ok) throw new Error('The container runtime could not be opened.')
    log('The runtime is opening. Complete any desktop setup prompts, then select Refresh setup.\n')
  }

  async function remove(log) {
    const state = await load()
    if (!state.runtime) throw new Error('There is no Kubeplay practice cluster to remove.')
    const { runtime } = await dockerRuntime(state.runtime)
    if (!runtime) throw new Error('Restart the Docker-compatible app that owns this practice cluster, then try again.')
    const env = { ...isolatedDockerEnv(runtime.context), KUBECONFIG: kubeconfig }
    const result = await execute(await tool('kind'), ['delete', 'cluster', '--name', cluster, '--kubeconfig', kubeconfig], { env, timeout: 120_000, onOutput: log })
    if (!result.ok) throw new Error('kind could not remove the practice cluster.')
    await rm(kubeconfig, { force: true })
    await save({ ...initial })
    log('Removed the practice cluster and cleared its live progress.\n')
  }

  async function prepareAppImage(runtime, log) {
    const { runtime: active } = await dockerRuntime(runtime)
    if (!active) throw new Error('Restart the Docker-compatible app that owns this practice cluster, then retry.')
    const env = { ...isolatedDockerEnv(active.context), KUBECONFIG: kubeconfig }
    if (!(await execute('docker', ['image', 'inspect', appImage], { env, timeout: 8000 })).ok) {
      log(`Downloading the demo image through your local container runtime.\n`)
      const pulled = await execute('docker', ['pull', appImage], { env, timeout: 200_000, onOutput: log })
      if (!pulled.ok) throw new Error('The local container runtime could not download the demo image. Check its registry connection, then retry.')
    }
    log('Loading the demo image into the practice cluster.\n')
    const kind = await tool('kind')
    const archive = join(stateDir, 'demo-image.tar')
    try {
      const exported = arch && await execute('docker', ['image', 'save', '--platform', `linux/${arch}`, '--output', archive, appImage], { env, timeout: 60_000 })
      // Export one architecture so containerd does not look for layers that were never pulled.
      const args = exported?.ok ? ['load', 'image-archive', archive] : ['load', 'docker-image', appImage]
      const loaded = await execute(kind, [...args, '--name', cluster], { env, timeout: 120_000, onOutput: log })
      if (!loaded.ok) throw new Error('The demo image could not be loaded into the practice cluster. See the output, then retry.')
    } finally {
      await rm(archive, { force: true })
    }
  }

  async function runStep(body, log) {
    const state = await load()
    const next = practiceSequence[state.completed]
    if (!state.runtime || !await isPracticeConfig()) throw new Error('Create the dedicated practice cluster first.')
    if (!next || body.stage !== next.stage || body.step !== next.index) throw new Error('Run the next unfinished step in the practice path.')
    if (next.stage === 'pods' && next.index === 0 && state.cursor === 0) await prepareAppImage(state.runtime, log)
    const commands = next.step.commands
    for (let index = state.cursor; index < commands.length; index++) {
      const command = commands[index].map((arg) => arg === 'kind-kubeplay' ? context : arg)
      if (command.includes('undo')) {
        const image = await kubectl(['--context', context, '-n', 'kubeplay-lab', 'get', 'deployment/hello', '-o', 'jsonpath={.spec.template.spec.containers[0].image}'])
        if (image.ok && image.output.trim() === appImage) {
          log('The working image is already restored. Continuing to verify the rollout.\n')
          state.cursor = index + 1
          await save(state)
          continue
        }
      }
      if (command.includes('delete') && command.includes('hello-data')) command.push('--ignore-not-found')
      log('\n$ ' + formatCommand('kubectl', command) + '\n')
      const result = await kubectl(command, { cwd: manifestDir, onOutput: log })
      const expected = index === next.step.expectedFailure && !result.timedOut &&
        /timed out waiting for the condition|exceeded its progress deadline/i.test(result.output)
      if (!result.ok && !expected) throw new Error('This step stopped at the failing command. Fix the cause, then retry from here.')
      if (index === next.step.expectedFailure) {
        if (!expected) {
          state.cursor = 0
          await save(state)
          throw new Error('The image unexpectedly rolled out. This exercise expects a failed release before you continue.')
        }
        log('The rollout timeout is expected in this exercise. Continuing to inspect the Pods.\n')
      }
      state.cursor = index + 1
      await save(state)
    }
    state.completed++
    state.cursor = 0
    await save(state)
  }

  return (req, res, next) => {
    const endpoint = req.url?.split('?')[0]
    if (!endpoint?.startsWith(prefix)) { next(); return }
    const host = req.headers.host ?? ''
    const origin = req.headers.origin
    if (!loopback.has(req.socket.remoteAddress) || !hostPattern.test(host) ||
        req.headers['x-kubeplay-local'] !== '1' ||
        (origin && origin !== `http://${host}`) ||
        (req.headers['sec-fetch-site'] && !['same-origin', 'none'].includes(req.headers['sec-fetch-site']))) {
      respond(res, 403, { error: 'Local practice accepts requests only from this site on loopback.' })
      return
    }
    const action = endpoint.slice(prefix.length)
    async function handle() {
      if (req.method === 'GET' && action === 'status') {
        if (!busy) await clearStaleLock()
        return respond(res, 200, await status())
      }
      if (req.method === 'GET' && action === 'state') return respond(res, 200, await snapshot())
      if (req.method !== 'POST' || !['install', 'launch-runtime', 'create', 'remove', 'run'].includes(action)) return respond(res, 404, { error: 'Unknown local practice action.' })
      if (req.headers['content-type'] !== 'application/json') return respond(res, 415, { error: 'Expected JSON.' })
      let body
      try { body = await readBody(req) } catch { return respond(res, 400, { error: 'Invalid local practice request.' }) }
      if (!body || typeof body !== 'object' || Array.isArray(body)) return respond(res, 400, { error: 'Invalid local practice request.' })
      if (action === 'run' && (Object.keys(body).length !== 2 || typeof body.stage !== 'string' || !Number.isInteger(body.step))) {
        return respond(res, 400, { error: 'Only a known checkpoint and step may be run.' })
      }
      if (busy) return respond(res, 409, { error: 'A local practice command is already running.' })
      await clearStaleLock()
      const release = await lock()
      if (!release) return respond(res, 409, { error: 'A local practice command is already running.' })
      busy = true
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' })
      res.flushHeaders()
      const send = (message) => { if (!res.destroyed) res.write(JSON.stringify(message) + '\n') }
      const log = (text) => send({ type: 'log', text })
      let outcome = { type: 'done', ok: true }
      try {
        if (action === 'install') await install(log)
        if (action === 'launch-runtime') await launchRuntime(log)
        if (action === 'create') await create(log)
        if (action === 'remove') await remove(log)
        if (action === 'run') await runStep(body, log)
      } catch (error) {
        outcome = { type: 'done', ok: false, error: error.message }
      } finally {
        busy = false
        await release()
      }
      send(outcome)
      if (!res.destroyed) res.end()
    }
    void handle().catch((error) => {
      if (!res.headersSent) respond(res, 500, { error: error.message })
      else if (!res.destroyed) res.end()
    })
  }
}
