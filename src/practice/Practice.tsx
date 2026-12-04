import { useState } from 'react'
import { Icon } from '../Icon'
import { sitePath } from '../sitePath'
import { formatCommand, practiceSequence, practiceStages } from './workflow'
import { LocalCommandLog, LocalSetup } from './LocalSetup'
import { LocalDownload } from './LocalDownload'
import { ManifestPreview } from './ManifestPreview'
import { useLocalPractice } from './useLocalPractice'

const setupCommand = 'kind create cluster --name kubeplay'
const files = ['namespace.yaml', 'pod.yaml', 'deployment.yaml', 'service.yaml', 'storage.yaml']

function progressKey(id: string) {
  return `kubeplay.practice.${id}.steps`
}

function readProgress() {
  try {
    return Object.fromEntries(practiceStages.map(({ id, steps }) => {
      const stored = Number(localStorage.getItem(progressKey(id)))
      return [id, Number.isInteger(stored) && stored >= 0 ? Math.min(stored, steps.length) : 0]
    }))
  } catch {
    return {}
  }
}

function CopyCommand({ command }: { command: string }) {
  const [message, setMessage] = useState('')

  async function copy() {
    try {
      await navigator.clipboard.writeText(command)
      setMessage('Copied')
    } catch {
      setMessage('Select and copy the command below.')
    }
  }

  return (
    <div className="practice-command">
      <div className="practice-command-bar">
        <span><Icon name="terminal" size={15} /> Terminal commands</span>
        <button className="practice-copy" type="button" onClick={copy} aria-label="Copy commands">
          {message === 'Copied' ? 'Copied' : 'Copy'}
        </button>
        <span className="sr-only" role="status">{message}</span>
      </div>
      <pre><code>{command}</code></pre>
      {message && message !== 'Copied' && <p className="practice-copy-note">{message}</p>}
    </div>
  )
}

export function Practice({ stageId, mode, followOnLessons, standalone = false }: { stageId: string | null; mode: string | null; followOnLessons: readonly { href: string; title: string; intro: string }[]; standalone?: boolean }) {
  const matchingIndex = practiceStages.findIndex(({ id }) => id === stageId)
  const stageIndex = Math.max(0, matchingIndex)
  const stage = practiceStages[stageIndex]
  const next = practiceStages[stageIndex + 1]
  const previous = practiceStages[stageIndex - 1]
  const isLoopback = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)
  const useLive = isLoopback && (mode === 'local' || (!mode && import.meta.env.DEV))
  const local = useLocalPractice(useLive)
  const currentMode = useLive ? 'local' : 'simulation'
  const [progress, setProgress] = useState(readProgress)
  const liveCompleted = local.status?.completed ?? 0
  const liveProgress = Object.fromEntries(practiceStages.map(({ id }) => [id, practiceSequence.slice(0, liveCompleted).filter((entry) => entry.stage === id).length]))
  const activeProgress = useLive ? liveProgress : progress
  const completedSteps = activeProgress[stage.id] ?? 0
  const [chosenStep, setChosenStep] = useState<number>()
  const stepIndex = chosenStep ?? Math.min(completedSteps, stage.steps.length - 1)
  const step = stage.steps[stepIndex]
  const manifest = stage.manifest
  const appliesManifest = manifest !== undefined && step.commands.some((args) => args.includes('apply') && args.includes(manifest))
  const revealed = stepIndex < completedSteps
  const complete = practiceStages.filter(({ id, steps }) => (activeProgress[id] ?? 0) >= steps.length).length
  const nextLive = practiceSequence[liveCompleted]
  const ready = local.status?.cluster === 'ready'
  const busy = Boolean(local.running || local.status?.busy)
  const localHref = sitePath(`?practice=${stage.id}&mode=local#local-setup`)
  const simulationHref = sitePath(`?practice=${stage.id}&mode=simulation#workbench`)
  const checkpointHref = (id: string) => sitePath(`?practice=${id}&mode=${currentMode}#workbench`)
  const displayCommand = step.commands.map((args) => formatCommand('kubectl', useLive && local.status ? args.map((arg) => arg === 'kind-kubeplay' ? local.status!.context : arg) : args)).join('\n')

  function selectStep(index: number) {
    setChosenStep(index)
    local.clearOutput()
  }

  function runPreview() {
    setChosenStep(stepIndex)
    const nextProgress = Math.max(completedSteps, stepIndex + 1)
    setProgress({ ...progress, [stage.id]: nextProgress })
    try { localStorage.setItem(progressKey(stage.id), String(nextProgress)) } catch { /* Progress remains available for this page. */ }
  }

  function runLive() {
    setChosenStep(stepIndex)
    void local.perform('run', { stage: stage.id, step: stepIndex })
  }

  const localSetup = useLive ? <LocalSetup local={local} simulationHref={simulationHref} /> : null

  return (
    <>
      <div className="hero practice-hero">
        <p className="eyebrow hero-kicker"><span /> Guided practice</p>
        <h1>Deploy an app. <em>Fix what breaks.</em></h1>
        <p className="intro">Run a small web app called <strong>hello</strong>. Follow it from an empty cluster to a Service, persistent data, and a failed release you can recover.</p>
        <div className="hero-actions">
          <a className="continue-link" href={useLive && !ready ? '#local-setup' : '#workbench'}>{useLive && !ready ? 'Set up local Kubernetes' : 'Go to the walkthrough'} <Icon name="arrow" size={16} /></a>
          {isLoopback && <a className="continue-link" href={useLive ? simulationHref : localHref}>{useLive ? 'Switch to browser simulation' : 'Run on this computer'} <Icon name="terminal" size={16} /></a>}
        </div>
        {!isLoopback && !standalone && <LocalDownload stage={stage.id} />}
      </div>

      {useLive && !ready && localSetup}

      <nav className="practice-path" aria-label="Practice checkpoints">
        <div className="practice-path-heading"><h2>Follow the same app</h2><span>{complete} of {practiceStages.length} complete</span></div>
        <ol>
          {practiceStages.map(({ id, title, steps }, index) => (
            <li key={id}>
              <a className="practice-stage" href={checkpointHref(id)} aria-current={id === stage.id ? 'step' : undefined}>
                <span className="step-number">{(activeProgress[id] ?? 0) >= steps.length ? <Icon name="check" size={14} /> : index + 1}</span>
                <span>{title}</span>
                {(activeProgress[id] ?? 0) >= steps.length && <span className="sr-only"> Completed</span>}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <section className="lab workbench" id="workbench" aria-labelledby="workbench-title">
        <div className="lab-header">
          <div className="lab-title"><span className="section-icon"><Icon name="terminal" size={21} /></span><div><h2 id="workbench-title">{stage.title}</h2><p>{stage.goal}</p></div></div>
          <span className={`practice-mode${useLive && ready ? ' practice-live' : ''}`}>{useLive ? 'Local cluster' : 'Browser simulation'}</span>
        </div>
        <div className="practice-workbench">
          <div className="practice-task">
            <ol className="practice-steps" aria-label="Commands in this checkpoint">
              {stage.steps.map(({ title }, index) => (
                <li key={title}><button type="button" className="step-button" aria-current={stepIndex === index ? 'step' : undefined} disabled={index > completedSteps || busy} onClick={() => selectStep(index)}>
                  <span className="step-number">{index < completedSteps ? <Icon name="check" size={14} /> : index + 1}</span>{title}
                </button></li>
              ))}
            </ol>
            <h3>{step.title}</h3>
            <p>{step.task}</p>
            {useLive ? <div className="practice-command"><div className="practice-command-bar"><span><Icon name="terminal" size={15} /> Commands for this step</span></div><pre><code>{displayCommand}</code></pre></div>
              : <CopyCommand key={step.title} command={displayCommand} />}
            {manifest && <ManifestPreview key={`${manifest}:${stepIndex}`} file={manifest} initiallyOpen={appliesManifest} />}
          </div>
          <div className="practice-state">
            <dl aria-live="polite">
              <div><dt>{useLive ? 'Starting point' : 'Before'}</dt><dd>{step.before}</dd></div>
              {revealed && <div className="practice-after"><dt>{useLive ? 'Expected result' : 'After'}</dt><dd>{step.after}</dd></div>}
            </dl>
            {useLive && <LocalCommandLog local={local} />}
            {revealed && <div className="practice-reading" aria-live="polite">
              {!useLive && <><h4>Example output</h4><pre><code>{step.output}</code></pre></>}
              <h4>{useLive ? 'Why this step matters' : 'What Kubernetes did'}</h4>
              <p>{step.why}</p>
              <details className="pod-extra"><summary>If you see a different result</summary><p>{step.diagnose}</p></details>
            </div>}
            {!revealed && useLive && local.failure && <details className="pod-extra" open><summary>What to check</summary><p>{step.diagnose}</p></details>}
            {!revealed ? useLive ? !ready ? <a className="outline-button" href="#local-setup">Set up the practice cluster</a>
              : nextLive?.stage !== stage.id && nextLive ? <a className="outline-button" href={checkpointHref(nextLive.stage)}>Go to the next unfinished checkpoint <Icon name="arrow" size={17} /></a>
              : <button type="button" className="primary-button next-button" disabled={busy || nextLive?.index !== stepIndex} onClick={runLive}>{busy ? 'Running on this computer…' : local.failure ? 'Retry this step' : 'Run locally'} <Icon name="play" size={17} /></button>
              : <button type="button" className="primary-button next-button" onClick={runPreview}>Simulate these commands <Icon name="play" size={17} /></button>
              : stepIndex < stage.steps.length - 1 ? <button type="button" className="primary-button next-button" disabled={busy} onClick={() => selectStep(stepIndex + 1)}>Next command <Icon name="arrow" size={17} /></button>
              : next ? <a className="primary-button next-button" href={checkpointHref(next.id)}>Next checkpoint <Icon name="arrow" size={17} /></a>
              : <p className="practice-done"><Icon name="check" size={18} /> The app is serving again.</p>}
          </div>
        </div>
        {useLive && ready && <details className="pod-extra local-snapshot" open>
          <summary>Current cluster state</summary>
          {local.snapshot?.nodes && <pre aria-label="Live nodes">{local.snapshot.nodes}</pre>}
          {local.snapshot?.workload && <pre aria-label="Live workloads">{local.snapshot.workload}</pre>}
          {local.snapshot?.error && <p className="local-error" role="status">{local.snapshot.error}</p>}
          {!local.snapshot && <p>Reading the local cluster…</p>}
          <button type="button" className="outline-button" onClick={() => void local.refreshState()}>Refresh cluster state <Icon name="refresh" size={16} /></button>
        </details>}
        <footer className="practice-footer">
          {!standalone && <a href={sitePath(`?lesson=${stage.lesson}`)}>Explore the related lesson <Icon name="arrow" size={15} /></a>}
          <a href={stage.docs.href} target="_blank" rel="noreferrer">{stage.docs.title} <Icon name="external" size={15} /></a>
          {previous && <a href={checkpointHref(previous.id)}>Previous checkpoint</a>}
        </footer>
      </section>

      {followOnLessons.length > 0 && <section className="pod-guide practice-follow-on" aria-labelledby="practice-follow-on-title">
        <h2 id="practice-follow-on-title">Keep working with hello</h2>
        <div className="pod-basics">
          {followOnLessons.map(({ href, title, intro }) => (
            <a className="pod-basics-card" href={href} key={href}>
              <h3>{title}<Icon name="arrow" size={16} /></h3>
              <p>{intro}</p>
            </a>
          ))}
        </div>
      </section>}

      {useLive && ready && localSetup}
      {!useLive && <section className="knowledge practice-setup" id="local-setup" aria-labelledby="setup-title">
        <header><span className="section-icon"><Icon name="layers" size={21} /></span><div><h2 id="setup-title">Run the same commands locally</h2><p>Use an isolated cluster created for this project.</p></div></header>
        <ol>
          <li>Install <a href="https://kind.sigs.k8s.io/docs/user/quick-start/" target="_blank" rel="noreferrer">kind and its container runtime</a> and <a href="https://kubernetes.io/docs/tasks/tools/" target="_blank" rel="noreferrer">kubectl</a>. Start the container runtime and create the named practice cluster.</li>
          <li><CopyCommand command={setupCommand} /></li>
          <li>Download the five manifests into one folder. Open a terminal in that folder and run the checkpoints in order. Every cluster command in the walkthrough targets <code>kind-kubeplay</code>. The storage checkpoint needs a working default StorageClass.</li>
        </ol>
        <div className="practice-files">{files.map((file) => <a className="outline-button" key={file} href={sitePath(`practice/${file}`)} download>{file}<Icon name="external" size={14} /></a>)}</div>
        <p className="practice-setup-note">The browser shows example output with shortened names and columns. Real timings, IPs, and generated names will vary.</p>
        <details className="pod-extra"><summary>Clean up the local exercise</summary><p>When you no longer need this dedicated cluster, running <code>kind delete cluster --name kubeplay</code> removes the cluster and its practice data.</p></details>
      </section>}
    </>
  )
}
