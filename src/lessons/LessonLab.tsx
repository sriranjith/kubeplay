import { useEffect, useRef, useState } from 'react'
import { Icon } from '../Icon'
import type { LessonContent } from './types'

export function LessonLab({ lab, icon, id = 'lab' }: { lab: LessonContent['lab']; icon: LessonContent['icon']; id?: string }) {
  const [position, setPosition] = useState(0)
  const [frameId, setFrameId] = useState('start')
  const resultHeading = useRef<HTMLHeadingElement>(null)
  const focusResult = useRef(false)
  const experiment = lab.experiments[position]
  const frame = experiment.frames[frameId]

  useEffect(() => {
    if (focusResult.current) {
      resultHeading.current?.focus({ preventScroll: true })
      focusResult.current = false
    }
  }, [frameId])

  function showResult(next: string) {
    focusResult.current = true
    setFrameId(next)
  }

  return (
    <section className="lab scenario-lab" id={id} aria-labelledby={`${id}-title`}>
      <div className="lab-header">
        <div className="lab-title">
          <span className="section-icon"><Icon name={icon} size={21} /></span>
          <div><h2 id={`${id}-title`}>{lab.title}</h2><p>{lab.prompt}</p></div>
        </div>
      </div>
      {lab.experiments.length > 1 && <div className="pod-experiments" role="group" aria-label="Experiments">
        {lab.experiments.map(({ title }, index) => (
          <button className="step-button" key={title} aria-pressed={position === index} onClick={() => { setPosition(index); setFrameId('start') }}>{title}</button>
        ))}
      </div>}
      <div className="lab-grid">
        <div className="cluster-map scenario-map">
          <div className="map-heading"><span><Icon name={icon} size={15} /> {lab.diagram}</span><span className="sandbox-label"><i /> Simulation</span></div>
          <div className="scenario-panels" aria-label="Simulation state">
            {frame.panels.map((panel) => (
              <section className="scenario-panel" key={panel.title} aria-label={panel.title}>
                <h3>{panel.title}</h3>
                <ul className="scenario-tiles">
                  {panel.tiles.map((tile) => (
                    <li key={tile.name} className="scenario-tile" data-tone={tile.tone}>
                      <span className="scenario-status" aria-hidden="true" />
                      <div><strong>{tile.name}</strong><small>{tile.detail}</small></div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>
        <div className="inspector">
          <div className="inspector-reading" aria-live="polite">
            <div className="inspector-content" key={experiment.title + frameId}>
              <p className="eyebrow step-label">{experiment.title}</p>
              <h3 ref={resultHeading} tabIndex={-1}>{frame.title}</h3>
              <p className="inspector-description">{frame.explanation}</p>
            </div>
            <div className="event-panel">
              {frame.command && <><span className="event-label"><Icon name="terminal" size={14} /> Example commands</span><pre className="scenario-command"><code>{frame.command}</code></pre></>}
              {frame.yaml && <><span className="event-label"><Icon name="layers" size={14} /> Manifest excerpt</span><pre className="scenario-command"><code>{frame.yaml}</code></pre></>}
              <span className="event-label"><Icon name="terminal" size={14} /> Lab output</span><code>{frame.output}</code>
            </div>
          </div>
          <div className="scenario-actions">
            {frame.actions?.map(({ label, to }, _, actions) => (
              <button className={actions.length === 1 ? 'primary-button next-button' : 'outline-button'} key={label} onClick={() => showResult(to)}>{label}<Icon name="arrow" size={16} /></button>
            ))}
            {frameId !== 'start' && <button className="outline-button" onClick={() => showResult('start')}>Reset experiment<Icon name="refresh" size={16} /></button>}
          </div>
        </div>
      </div>
    </section>
  )
}

export function LessonBasics({ basics }: { basics: LessonContent['basics'] }) {
  return (
    <section className="pod-guide" aria-labelledby="lesson-basics-title">
      <h2 id="lesson-basics-title">{basics.title}</h2>
      <div className="pod-basics">
        {basics.terms.map(({ title, description, icon }) => (
          <article className="pod-basics-card" key={title}><h3><Icon name={icon} size={17} /> {title}</h3><p>{description}</p></article>
        ))}
      </div>
      <p className="pod-guide-note">{basics.connection}</p>
    </section>
  )
}

export function LessonRecap({ recap }: { recap: LessonContent['recap'] }) {
  return (
    <section className="pod-guide pod-recap" aria-labelledby="lesson-recap-title">
      <h2 id="lesson-recap-title">{recap.title}</h2>
      <dl className="pod-comparison">
        {recap.takeaways.map(({ title, description }) => <div key={title}><dt>{title}</dt><dd>{description}</dd></div>)}
      </dl>
      {recap.details.map(({ title, description, code, source }) => (
        <details className="pod-extra" key={title}>
          <summary>{title}</summary>
          <p>{description}</p>
          {code && <pre className="lesson-code"><code>{code}</code></pre>}
          <a className="lesson-source" href={source.href} target="_blank" rel="noreferrer">{source.title}<Icon name="external" size={13} /></a>
        </details>
      ))}
    </section>
  )
}
