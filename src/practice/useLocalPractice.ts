import { useCallback, useEffect, useState } from 'react'

const api = '/__kubeplay/local/'
const headers = { 'X-Kubeplay-Local': '1' }

type Status = {
  context: string
  kind: boolean
  kubectl: boolean
  runtime: string | null
  runtimeApp: string | null
  rootlessRuntime: boolean
  canInstall: boolean
  cluster: 'missing' | 'ready' | 'offline'
  completed: number
  busy: boolean
}

type Snapshot = { nodes?: string; workload?: string; error?: string }
type Action = 'install' | 'launch-runtime' | 'create' | 'remove' | 'run'
type Message = { type: 'log'; text: string } | { type: 'done'; ok: boolean; error?: string }

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(api + path, { cache: 'no-store', ...options, headers: { ...headers, ...options?.headers } })
  if (!(response.ok && response.headers.get('content-type')?.includes('application/json'))) throw new Error('The local bridge is unavailable on this page.')
  return response.json()
}

export function useLocalPractice(enabled: boolean) {
  const [status, setStatus] = useState<Status>()
  const [connectionError, setConnectionError] = useState('')
  const [snapshot, setSnapshot] = useState<Snapshot>()
  const [running, setRunning] = useState<Action>()
  const [lastAction, setLastAction] = useState<Action>()
  const [output, setOutput] = useState('')
  const [failure, setFailure] = useState('')

  const refreshStatus = useCallback(async () => {
    try {
      setStatus(await request<Status>('status'))
      setConnectionError('')
    } catch (error) {
      setStatus(undefined)
      setConnectionError((error as Error).message)
    }
  }, [])

  const refreshState = useCallback(async () => {
    try { setSnapshot(await request<Snapshot>('state')) }
    catch (error) { setSnapshot({ error: (error as Error).message }) }
  }, [])

  useEffect(() => {
    if (enabled) void refreshStatus()
  }, [enabled, refreshStatus])

  useEffect(() => {
    if (!enabled || status?.cluster !== 'ready') {
      setSnapshot(undefined)
      return
    }
    void refreshState()
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void refreshState() }, 7000)
    return () => window.clearInterval(timer)
  }, [enabled, refreshState, status?.cluster])

  useEffect(() => {
    if (!enabled || !status?.busy || running) return
    const timer = window.setInterval(() => { void refreshStatus() }, 3000)
    return () => window.clearInterval(timer)
  }, [enabled, refreshStatus, running, status?.busy])

  function clearOutput() {
    setOutput('')
    setFailure('')
  }

  async function perform(action: Action, body?: { stage: string; step: number }) {
    setRunning(action)
    setLastAction(action)
    clearOutput()
    let log = ''
    let outcome: Extract<Message, { type: 'done' }> | undefined
    try {
      const response = await fetch(api + action, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(body ?? {}),
      })
      if (!response.ok) {
        const data = await response.json() as { error: string }
        throw new Error(data.error)
      }
      if (!response.body || !response.headers.get('content-type')?.includes('application/x-ndjson')) throw new Error('The command stream is unavailable.')
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
      let buffer = ''
      for (;;) {
        const result = await reader.read()
        if (result.done) break
        buffer += result.value
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''
        for (const line of lines) {
          const message = JSON.parse(line) as Message
          if (message.type === 'log') {
            log = (log + message.text).slice(-48_000)
            setOutput(log)
          } else if (message.type === 'done') {
            outcome = message
          }
        }
      }
      if (!outcome) throw new Error('The connection closed before the command reported completion. Refresh the cluster state and try again.')
      if (!outcome.ok) throw new Error(outcome.error || 'The local command did not complete.')
    } catch (error) {
      setFailure((error as Error).message)
    } finally {
      await refreshStatus()
      if (action === 'run') await refreshState()
      setRunning(undefined)
    }
  }

  return { status, connectionError, snapshot, running, lastAction, output, failure, perform, refreshStatus, refreshState, clearOutput }
}
