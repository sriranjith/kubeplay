import { useEffect, useState } from 'react'
import { components, steps } from './architecture'
import type { ComponentId } from './architecture'
import { Icon } from './Icon'

function ClusterMap({ index, selected, onSelect }: { index: number; selected: ComponentId | null; onSelect: (id: ComponentId) => void }) {
  const active: readonly ComponentId[] = steps[index].active
  function tile(id: ComponentId) {
    const item = components[id]
    return (
      <button className={`node-tile${active.includes(id) ? ' is-active' : ''}${selected === id ? ' is-selected' : ''}`} aria-pressed={selected === id} onClick={() => onSelect(id)} key={id}>
        <span className="tile-icon"><Icon name={item.icon} size={17} /></span>
        <span>{item.title}</span>
        {active.includes(id) && <span className="sr-only"> (active in this step)</span>}
        {selected === id && <span className="selection-dot" />}
      </button>
    )
  }
  return (
    <div className="cluster-map" aria-label="Interactive cluster map">
      <div className="map-heading"><span><Icon name="network" size={15} /> Cluster map</span><span className="sandbox-label"><i /> Simulation</span></div>
      <div className="map-flow">
        <div className="client-wrap">{tile('terminal')}</div>
        <div className={`connector ${index === 0 ? 'signal' : ''}`} aria-hidden="true"><span /></div>
        <section className="map-zone plane" aria-label="Control plane">
          <div className="zone-title"><span><i /> Control plane</span><small>CLUSTER-WIDE</small></div>
          <div className="plane-grid">{(['api', 'etcd', 'controllers', 'scheduler'] as const).map(tile)}</div>
        </section>
        <div className={`connector ${index === 4 ? 'signal' : ''}`} aria-hidden="true"><span /></div>
        <section className="map-zone worker" aria-label="Worker node">
          <div className="zone-title"><span><i /> Worker node</span><small>WORKER-01</small></div>
          <div className="worker-grid">{(['kubelet', 'runtime', 'pod', 'proxy'] as const).map(tile)}</div>
        </section>
      </div>
      <div className="map-footer"><span><i /> Step activity</span><span>Click a component to explore</span></div>
    </div>
  )
}

export function ArchitectureLab() {
  const [index, setIndex] = useState(0)
  const [selected, setSelected] = useState<ComponentId | null>(null)
  const [playing, setPlaying] = useState(false)
  const step = steps[index]
  const item = selected ? components[selected] : null

  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => {
      if (index === steps.length - 1) {
        setPlaying(false)
      } else {
        setIndex(index + 1)
      }
    }, 4700)
    return () => window.clearTimeout(timer)
  }, [index, playing])

  function goTo(next: number) {
    setPlaying(false)
    setSelected(null)
    setIndex(next)
  }

  function togglePlayback() {
    if (playing) {
      setPlaying(false)
      return
    }
    setSelected(null)
    if (index === steps.length - 1) setIndex(0)
    setPlaying(true)
  }

  return (
    <section className="lab" id="lab" aria-labelledby="lab-title">
      <div className="lab-header">
        <div className="lab-title"><span className="section-icon"><Icon name="terminal" size={21} /></span><div><h2 id="lab-title">The deployment lab</h2><p>Follow one request from command line to running Pod.</p></div></div>
        <button className="outline-button autoplay" onClick={togglePlayback}><Icon name={playing ? 'pause' : 'play'} size={17} />{playing ? 'Pause' : 'Auto-play'}</button>
      </div>
      <div className="lab-grid">
        <ClusterMap index={index} selected={selected} onSelect={(id) => { setPlaying(false); setSelected(selected === id ? null : id) }} />
        <div className="inspector" aria-live="polite">
          <div className="inspector-content" key={selected ?? index}>
            <div className="inspector-top"><p className="eyebrow step-label">{item ? item.label : `Step ${String(index + 1).padStart(2, '0')} / 0${steps.length}`}</p>{item && <button className="icon-button" onClick={() => setSelected(null)} aria-label="Close component details"><Icon name="close" size={17} /></button>}</div>
            <h3>{item?.title ?? step.title}</h3>
            <p className="inspector-description">{item?.description ?? step.description}</p>
          </div>
          <div className="event-panel"><span className="event-label"><Icon name="terminal" size={14} /> {index === 0 ? 'Command' : 'Cluster event'}</span><code>{step.code}</code></div>
          <button className="primary-button next-button" onClick={() => goTo(index === steps.length - 1 ? 0 : index + 1)}>
            {index === steps.length - 1 ? 'Replay simulation' : 'Next step'}<Icon name={index === steps.length - 1 ? 'refresh' : 'arrow'} size={18} />
          </button>
        </div>
      </div>
      <ol className="step-list" aria-label="Deployment steps">
        {steps.map((entry, position) => (
          <li key={entry.label}><button className="step-button" aria-current={index === position ? 'step' : undefined} onClick={() => goTo(position)}><span className="step-number">{position < index ? <Icon name="check" size={14} /> : position + 1}</span><span>{entry.label}</span></button></li>
        ))}
      </ol>
    </section>
  )
}
