import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Icon } from '../Icon'
import { onCallPath, sitePath } from '../sitePath'
import { clockTime, commands, formatRate, loadShift, objective, outcome, predictions, projectShift, routeYaml, saveShift } from './shift'
import type { Command, Prediction, ShiftEvent, Weight } from './shift'
import './on-call.css'

type Shift = ReturnType<typeof projectShift>
const commandIds = Object.keys(commands) as Command[]
const predictionIds = Object.keys(predictions) as Prediction[]
const weights: Weight[] = [0, 20, 50]

function Traffic({ shift, onAdvance }: { shift: Shift; onAdvance: () => void }) {
  const [selectedMinute, selectMinute] = useState<number>()
  const samples = shift.samples.slice(-8)
  const latest = samples.at(-1)!
  const selected = samples.find(({ minute }) => minute === selectedMinute) ?? latest
  const maxRate = 12

  return (
    <section className="lab on-call-card traffic-card" aria-labelledby="traffic-title">
      <div className="shift-card-heading">
        <div><h2 id="traffic-title">Checkout traffic</h2><p>HTTP errors per simulated minute</p></div>
        <strong className="traffic-rate" data-healthy={latest.errorRate <= objective}>{formatRate(latest.errorRate)}</strong>
      </div>
      <div className="traffic-plot" role="group" aria-label="Select a minute to inspect its traffic">
        <div className="traffic-scale" aria-hidden="true"><span>12%</span><span>6%</span><span>0%</span></div>
        <div className="traffic-columns">
          <div className="traffic-threshold" aria-hidden="true" style={{ bottom: `${objective / maxRate * 100}%` }} />
          {samples.map(({ minute, weight, errorRate }) => (
            <button type="button" key={minute} className="traffic-bar" aria-pressed={minute === selected.minute}
              aria-label={`${clockTime(minute)}, ${formatRate(errorRate)} errors, ${weight}% canary traffic`}
              data-healthy={errorRate <= objective} onClick={() => selectMinute(minute)}>
              <span className="traffic-fill" style={{ height: `${errorRate / maxRate * 100}%` }} />
              <time>{clockTime(minute)}</time>
            </button>
          ))}
        </div>
      </div>
      <div className="traffic-reading" aria-live="polite">
        <span><strong>{clockTime(selected.minute)}</strong> · {formatRate(selected.errorRate)} errors · {selected.weight}% canary</span>
        <span>Dashed line · {formatRate(objective)} objective</span>
      </div>
      <div className="shift-card-footer">
        <span>{shift.pending ? 'Route change queued' : `Applied weights ${100 - shift.weight}/${shift.weight}`}</span>
        <button className="primary-button" type="button" onClick={() => { selectMinute(undefined); onAdvance() }}>
          Advance 1 minute <Icon name="arrow" size={15} />
        </button>
      </div>
    </section>
  )
}

function Console({ observed, onInspect }: { observed: Shift['lastCommand']; onInspect: (command: Command) => void }) {
  const [input, setInput] = useState('')
  const [invalid, setInvalid] = useState(false)

  function run(command: Command) {
    setInput(commands[command].text)
    setInvalid(false)
    onInspect(command)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = input.trim().replace(/\s+/g, ' ')
    const command = commandIds.find((id) => commands[id].text === text)
    if (command) run(command)
    else setInvalid(true)
  }

  return (
    <section className="lab on-call-card" aria-labelledby="console-title">
      <div className="shift-card-heading"><div><h2 id="console-title">Inspect the cluster</h2><p>Run the simulated commands in any order.</p></div></div>
      <div className="console-actions" role="group" aria-label="Available commands">
        {commandIds.map((id) => <button type="button" className="outline-button" key={id} onClick={() => run(id)}>{commands[id].label}</button>)}
      </div>
      <form className="console-form" onSubmit={submit}>
        <label className="sr-only" htmlFor="shift-command">Simulation command</label>
        <input id="shift-command" value={input} onChange={(event) => { setInput(event.target.value); setInvalid(false) }}
          autoCapitalize="none" autoComplete="off" spellCheck={false} placeholder="Enter a supported command" />
        <button type="submit" className="outline-button" disabled={!input.trim()}>Run</button>
      </form>
      <p className="console-feedback" role="status" hidden={!invalid}>That command is outside this simulation. Use the command buttons to see the supported syntax.</p>
      <div className="shift-console" aria-live="polite" tabIndex={0} aria-label="Command output">
        {observed ? <>
          <div>{clockTime(observed.minute)} <code>$ {commands[observed.command].text}</code></div>
          <pre><code>{observed.output}</code></pre>
        </> : <p>Run a command to collect evidence.</p>}
      </div>
    </section>
  )
}

function RouteEditor({ shift, onApply }: { shift: Shift; onApply: (weight: Weight, prediction: Prediction) => void }) {
  const [weight, setWeight] = useState<Weight>()
  const [prediction, setPrediction] = useState<Prediction>()
  const proposed = shift.pending?.next ?? weight ?? shift.weight
  const changed = proposed !== shift.weight

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!shift.pending && changed && prediction) {
      onApply(proposed, prediction)
      setWeight(undefined)
      setPrediction(undefined)
    }
  }

  return (
    <section className="lab on-call-card" aria-labelledby="route-title">
      <div className="shift-card-heading"><div><h2 id="route-title">Change the traffic split</h2><p>Review the HTTPRoute, then test your prediction.</p></div></div>
      <form onSubmit={apply}>
        <label className="shift-field-label" htmlFor="shift-weight">Proposed canary traffic</label>
        <select id="shift-weight" value={proposed} disabled={!!shift.pending} onChange={(event) => {
          const value = weights.find((item) => String(item) === event.target.value)
          setWeight(value)
          setPrediction(undefined)
        }}>
          {weights.map((value) => <option key={value} value={value}>{value}% canary · {100 - value}% stable</option>)}
        </select>
        <pre className="shift-diff" aria-label="HTTPRoute YAML diff"><code>
          {'  # spec.rules[0].backendRefs\n  - name: checkout-stable\n'}
          {changed ? <><span className="diff-out">{`-   weight: ${100 - shift.weight}\n`}</span><span className="diff-in">{`+   weight: ${100 - proposed}\n`}</span></> : `    weight: ${100 - proposed}\n`}
          {'  - name: checkout-canary\n'}
          {changed ? <><span className="diff-out">{`-   weight: ${shift.weight}\n`}</span><span className="diff-in">{`+   weight: ${proposed}`}</span></> : `    weight: ${proposed}`}
        </code></pre>
        <details className="shift-yaml"><summary>View full HTTPRoute YAML</summary><pre><code>{routeYaml(proposed)}</code></pre></details>
        {changed && !shift.pending && <fieldset className="shift-prediction">
          <legend>What happens to customer errors?</legend>
          {predictionIds.map((id) => <label key={id}>
            <input type="radio" name="traffic-prediction" checked={prediction === id}
              onChange={() => setPrediction(id)} /> {predictions[id]}
          </label>)}
        </fieldset>}
        <div className="shift-card-footer">
          <span aria-live="polite">
            {shift.pending ? 'Apply accepted. Advance one minute to reconcile the route.'
              : changed ? 'Choose a prediction to apply.'
                : shift.result ? `${shift.result.prediction === outcome(shift.result) ? 'Prediction matched.' : 'Prediction missed.'} ${predictions[outcome(shift.result)].replace('will ', '')} after reconciliation.`
                  : 'Pick a different split to preview its diff.'}
          </span>
          <button className="primary-button" disabled={!!shift.pending || !changed || !prediction}>Apply YAML</button>
        </div>
      </form>
    </section>
  )
}

export function OnCall({ shared }: { shared: boolean }) {
  const [run, setRun] = useState(() => loadShift(shared))
  const [rewind, setRewind] = useState<number>()
  const [revision, setRevision] = useState(0)
  const [review, setReview] = useState(false)
  const [share, setShare] = useState<'copied' | 'select'>()
  const handoffStatus = useRef<HTMLParagraphElement>(null)
  const replayButton = useRef<HTMLButtonElement>(null)
  const timelineHeading = useRef<HTMLHeadingElement>(null)
  const shift = useMemo(() => projectShift(run.events), [run.events])
  const shareUrl = new URL(onCallPath(true), window.location.href).href
  const checks = [
    { done: shift.readLogs, text: 'Inspect canary logs for evidence of inventory timeouts.' },
    { done: shift.verified, text: 'Read edge metrics after two healthy minutes on the reconciled route.' },
    { done: shift.maintenance === 'deferred' && shift.readBudget, text: 'Check the disruption budget and defer maintenance.' },
  ]
  const ready = checks.every(({ done }) => done) && run.note.trim().length > 0

  useEffect(() => { if (!shared) saveShift(run) }, [run, shared])
  useEffect(() => { if (review) handoffStatus.current?.focus() }, [review])
  useEffect(() => { if (rewind !== undefined) replayButton.current?.focus() }, [rewind])

  function record(event: ShiftEvent) {
    setRun((previous) => ({ ...previous, events: [...previous.events, event] }))
    setReview(false)
    setRewind(undefined)
  }

  function replay(index: number) {
    setRun((previous) => ({ ...previous, events: previous.events.slice(0, index) }))
    setRewind(undefined)
    setReview(false)
    setRevision((value) => value + 1)
    timelineHeading.current?.focus()
  }

  async function shareShift() {
    try {
      await navigator.clipboard.writeText(shareUrl)
      setShare('copied')
    } catch {
      setShare('select')
    }
  }

  return (
    <div className="on-call">
      <header className="hero shift-hero">
        <p className="eyebrow hero-kicker"><span /> Kubeplay On Call · 10 min · Browser simulation</p>
        <h1>Checkout <em>is failing.</em></h1>
        <p className="intro">The 14:03 alert woke you up. A new release is receiving 20% of checkout traffic, and a worker drain is coming up. Find the failure, restore service, and leave a handoff.</p>
        <div className="shift-hero-actions">
          <button type="button" className="outline-button" onClick={() => void shareShift()}><Icon name="external" size={15} /> Share starting scenario</button>
          <span role="status">{share === 'copied' && 'Link copied. It opens a fresh run.'}</span>
          {share === 'select' && <input className="shift-share" aria-label="Share link for a fresh run" value={shareUrl} readOnly onFocus={(event) => event.currentTarget.select()} />}
          {shared && <span>This shared run resets on reload. <a href={onCallPath()}>Open your saved run</a></span>}
        </div>
      </header>
      <div className="shift-grid">
        <Traffic key={`traffic-${revision}`} shift={shift} onAdvance={() => record({ type: 'advance' })} />
        <Console key={`console-${revision}`} observed={shift.lastCommand} onInspect={(command) => record({ type: 'inspect', command })} />
        <RouteEditor key={`route-${revision}`} shift={shift} onApply={(weight, prediction) => record({ type: 'apply', weight, prediction })} />
        <div className="shift-right">
          <section className="lab on-call-card" aria-labelledby="maintenance-title">
            <div className="shift-card-heading"><div><h2 id="maintenance-title">Worker maintenance</h2><p>worker-a · scheduled drain</p></div></div>
            <p className="shift-maintenance" role="status">
              {shift.maintenance === 'scheduled' ? 'The worker is still serving. Decide whether the remaining cluster can safely take its workload.'
                : shift.maintenance === 'blocked' ? 'The drain cordoned worker-a. The eviction was refused because the disruption budget allows zero evictions.'
                  : 'Drain deferred. worker-a can accept Pods. Recheck capacity and the disruption budget before rescheduling.'}
            </p>
            <div className="console-actions">
              {shift.maintenance === 'scheduled' && <button className="outline-button" type="button" onClick={() => record({ type: 'drain' })}>Try draining worker-a</button>}
              {shift.maintenance !== 'deferred' && <button className="outline-button" type="button" onClick={() => record({ type: 'defer' })}>Defer drain</button>}
            </div>
          </section>
          <section className="lab on-call-card" aria-labelledby="timeline-title">
            <div className="shift-card-heading"><div><h2 id="timeline-title" ref={timelineHeading} tabIndex={-1}>Decision timeline</h2><p>Replay from any entry to try a different choice.</p></div></div>
            {rewind !== undefined && <div className="rewind-confirm">
              <p>Replay before “{shift.entries[rewind].title}”? Later actions will be cleared. Your handoff draft stays.</p>
              <button className="primary-button" ref={replayButton} type="button" onClick={() => replay(rewind)}>Replay from here</button>{' '}
              <button className="outline-button" type="button" onClick={() => { setRewind(undefined); timelineHeading.current?.focus() }}>Cancel</button>
            </div>}
            <ol className="shift-entries">
              {shift.entries.map((entry, index) => ({ ...entry, index })).reverse().map(({ index, title, detail, minute }) =>
                <li key={index}><time>{clockTime(minute)}</time><div><strong>{title}</strong><p>{detail}</p></div>
                  <button type="button" className="rewind-button" onClick={() => setRewind(index)} title="Replay before this action" aria-label={`Rewind before ${title} at ${clockTime(minute)}`}><Icon name="refresh" size={17} /></button></li>
              )}
              <li><time>14:03</time><div><strong>Checkout alert fired</strong><p>Errors reached 4.2%.</p></div></li>
            </ol>
          </section>
        </div>
      </div>
      <section className="lab on-call-card shift-handoff" aria-labelledby="handoff-title">
        <div className="shift-card-heading"><div><h2 id="handoff-title">Write the handoff</h2><p>Tell the next engineer what broke, what changed, and how you verified recovery. Include the plan for worker-a.</p></div></div>
        <label className="sr-only" htmlFor="shift-note">Incident handoff</label>
        <textarea id="shift-note" rows={4} value={run.note} onChange={(event) => {
          const note = event.target.value
          setRun((previous) => ({ ...previous, note }))
          setReview(false)
        }} />
        <div className="shift-card-footer">
          <span>Review checks the evidence in your run.</span>
          <button className="primary-button" type="button" onClick={() => setReview(true)}>Review handoff</button>
        </div>
        <div hidden={!review} className="handoff-feedback" aria-live="polite">
          <p ref={handoffStatus} tabIndex={-1}><strong>{ready ? 'Shift complete. Your evidence supports the handoff.' : 'There’s still evidence to collect.'}</strong></p>
          <ul>{[...checks, { done: !!run.note.trim(), text: 'Write your handoff in your own words.' }].map(({ done, text }) =>
            <li key={text}><Icon name={done ? 'check' : 'target'} size={16} /><span className="sr-only">{done ? 'Done. ' : 'Open. '}</span>{text}</li>)}</ul>
        </div>
      </section>
      <footer className="page-footer">
        <p>Practice the underlying concepts in the <a href={sitePath('?lesson=incident')}>Incident Response lesson</a>.</p>
        <a href="https://kubernetes.io/docs/concepts/workloads/pods/disruptions/" target="_blank" rel="noreferrer">Pod disruptions <Icon name="external" size={14} /></a>
        <a href="https://gateway-api.sigs.k8s.io/guides/user-guides/traffic-splitting/" target="_blank" rel="noreferrer">Gateway API traffic splitting <Icon name="external" size={14} /></a>
      </footer>
    </div>
  )
}
