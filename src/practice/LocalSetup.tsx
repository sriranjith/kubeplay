import { useState } from 'react'
import { Icon } from '../Icon'
import type { useLocalPractice } from './useLocalPractice'

type LocalPractice = ReturnType<typeof useLocalPractice>

function LocalLog({ output, running, failure }: { output: string; running: boolean; failure: string }) {
  if (!output && !running && !failure) return null
  return (
    <div className="local-log">
      <h4>{running ? 'Command running…' : 'Command output'}</h4>
      {output && <pre tabIndex={0} aria-label="Live command output"><code>{output}</code></pre>}
      {failure && <p className="local-error" role="alert">{failure}</p>}
    </div>
  )
}

export function LocalCommandLog({ local }: { local: LocalPractice }) {
  return local.lastAction === 'run' && <LocalLog output={local.output} running={local.running === 'run'} failure={local.failure} />
}

export function LocalSetup({ local, simulationHref }: { local: LocalPractice; simulationHref: string }) {
  const { status, connectionError, running, lastAction, output, failure, perform, refreshStatus, snapshot, refreshState } = local
  const [confirmRemoval, setConfirmRemoval] = useState(false)
  const busy = Boolean(running || status?.busy)

  function setup(action: 'install' | 'launch-runtime' | 'create' | 'remove') {
    setConfirmRemoval(false)
    void perform(action)
  }

  return (
    <section className="knowledge practice-setup local-setup" id="local-setup" aria-labelledby="setup-title">
      <header><span className="section-icon"><Icon name="layers" size={21} /></span><div><h2 id="setup-title">Set up Kubernetes on this computer</h2><p>Guided Practice runs against its own kind cluster.</p></div></header>
      {connectionError ? <div className="local-notice" role="status">
        <p>{connectionError} Open Kubeplay from the locally running app to control your computer’s cluster.</p>
        <a href={simulationHref}>Use the browser simulator</a>
      </div> : !status ? <p className="local-notice" role="status">Checking local tools and the container runtime…</p> : <>
        <dl className="local-checks">
          <div><dt>Container runtime</dt><dd>{status.runtime ? `Ready · ${status.runtime}` : 'Start a local Docker-compatible app'}</dd></div>
          <div><dt>Practice tools</dt><dd>{status.kind && status.kubectl ? 'Compatible kind and kubectl detected' : 'Install compatible kind and kubectl'}</dd></div>
          <div><dt>Practice cluster</dt><dd>{status.cluster === 'ready' ? 'Ready' : status.cluster === 'offline' ? 'Offline' : 'Not created'}</dd></div>
        </dl>
        {!status.runtime && <p className="local-notice">{status.rootlessRuntime ? 'The running rootless runtime cannot start the practice cluster on this computer. Open OrbStack or Docker Desktop, then select ' : 'Open your installed Docker-compatible app, wait for it to start, then select '}<strong>Refresh setup</strong>. <a href="https://kind.sigs.k8s.io/docs/user/quick-start/" target="_blank" rel="noreferrer">See kind’s setup guide</a>.</p>}
        {(!status.kind || !status.kubectl) && !status.canInstall && <p className="local-notice">Install <a href="https://kind.sigs.k8s.io/docs/user/quick-start/" target="_blank" rel="noreferrer">kind</a> and <a href="https://kubernetes.io/docs/tasks/tools/" target="_blank" rel="noreferrer">kubectl</a>, then refresh setup.</p>}
        <div className="local-actions">
          {!status.runtime && status.runtimeApp && <button type="button" className="outline-button" disabled={busy} onClick={() => setup('launch-runtime')}>Open {status.runtimeApp}</button>}
          {(!status.kind || !status.kubectl) && status.canInstall && <button type="button" className="primary-button" disabled={busy} onClick={() => setup('install')}>Install practice tools</button>}
          {status.cluster === 'missing' && <button type="button" className="primary-button" disabled={busy || !status.runtime || !status.kind || !status.kubectl} onClick={() => setup('create')}>Create practice cluster</button>}
          <button type="button" className="outline-button" disabled={busy} onClick={() => { void refreshStatus(); if (status.cluster === 'ready') void refreshState() }}>Refresh setup</button>
          {status.cluster === 'ready' && <a className="outline-button" href="#workbench">Go to the walkthrough <Icon name="arrow" size={16} /></a>}
        </div>
        {status.canInstall && (!status.kind || !status.kubectl) && <p className="practice-setup-note">The tools are downloaded from the official releases into Kubeplay’s private folder. They require no system-wide installation.</p>}
        {lastAction && lastAction !== 'run' && <LocalLog output={output} running={Boolean(running)} failure={failure} />}
        {status.cluster !== 'missing' && <details className="pod-extra">
          <summary>Remove the practice cluster</summary>
          <p>This deletes the dedicated cluster, its practice data, and the live walkthrough progress.</p>
          {confirmRemoval ? <button type="button" className="primary-button" disabled={busy} onClick={() => setup('remove')}>Delete the practice cluster</button>
            : <button type="button" className="outline-button" disabled={busy} onClick={() => setConfirmRemoval(true)}>Review removal</button>}
        </details>}
      </>}
      {snapshot?.error && <p className="local-error" role="status">{snapshot.error}</p>}
    </section>
  )
}
