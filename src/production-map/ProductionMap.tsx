import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { Icon } from '../Icon'
import { onCallPath, sitePath } from '../sitePath'
import { districts, stops } from './stops'
import type { StopId } from './stops'
import { connections, getRoute, routeIds, routes } from './routes'
import type { RouteId } from './routes'
import './production-map.css'

function readPosition() {
  const params = new URLSearchParams(window.location.search)
  const route = routeIds.find((id) => id === params.get('route')) ?? 'all'
  const path = getRoute(route).path
  const stop = path.find((id) => id === params.get('stop')) ?? path[0]
  return { route, stop }
}

type Position = { route: RouteId; stop: StopId }

function StopDetail({ position, select, showMap, heading }: {
  position: Position
  select: (stop: StopId) => void
  showMap: () => void
  heading: RefObject<HTMLHeadingElement | null>
}) {
  const [answer, setAnswer] = useState<number>()
  const { route, stop } = position
  const station = stops[stop]
  const currentRoute = getRoute(route)
  const index = currentRoute.path.indexOf(stop)
  const next = currentRoute.path[index + 1]
  const previous = currentRoute.path[index - 1]
  const connection = connections[stop]
  const evidence = currentRoute.evidence?.[stop]
  const check = evidence?.check
  const district = districts.find(({ ids }) => ids.includes(stop))!

  return (
    <article className="lab map-detail" id="map-details" aria-labelledby="map-stop-title">
      <div className="map-detail-header">
        <span className="section-icon" data-line={district.tone}><Icon name={station.icon} size={22} /></span>
        <div>
          <p className="eyebrow">{district.title}</p>
          <h2 id="map-stop-title" ref={heading} tabIndex={-1}>{station.title}</h2>
        </div>
        {route !== 'all' && <span className="map-position">{index + 1} / {currentRoute.path.length}</span>}
      </div>
      <p className="map-handoff">{station.handoff}</p>
      <p className="map-explain">{station.explanation}</p>

      {evidence && <section className="map-case">
        <h3>What you see</h3>
        <p>{evidence.signal}</p>
        {check && <div className="map-check">
          <h4>{check.prompt}</h4>
          <div role="group" aria-label={check.prompt}>
            {check.choices.map((choice, i) => <button className="outline-button" type="button"
              key={choice} aria-pressed={answer === i} onClick={() => setAnswer(i)}>{choice}</button>)}
          </div>
          <p role="status">{answer !== undefined && (answer === check.correct ? check.feedback : 'Look at the last successful handoff and try again.')}</p>
        </div>}
        {(!check || answer === check.correct) && <><h3>Your next move</h3><p>{evidence.decision}</p></>}
      </section>}

      <details className="map-extra" open={route === 'all'}>
        <summary>Worked example</summary>
        <p>{station.example}</p>
        <pre aria-label="Example commands"><code>{station.inspect}</code></pre>
        <h3>Example output</h3>
        <pre className="map-output"><code>{station.output}</code></pre>
      </details>
      <details className="map-extra">
        <summary>Failure signals & production details</summary>
        <p>{station.failure}</p>
        <p>{station.deeper}</p>
        <p><strong>Use it for</strong> {station.use}</p>
      </details>

      <button className="map-connection" type="button" onClick={() => select(connection.stop)}>
        <Icon name="network" size={16} /><span>{connection.label}</span><Icon name="arrow" size={15} />
      </button>
      <div className="map-reading-links">
        <a href={sitePath(`?lesson=${station.lesson}`)}>Kubeplay lesson <Icon name="arrow" size={13} /></a>
        <a href={station.docs.url} target="_blank" rel="noreferrer">{station.docs.title} <Icon name="external" size={13} /></a>
      </div>
      <footer className="map-detail-footer">
        <button className="outline-button map-return" type="button" onClick={showMap}>Back to map</button>
        {previous && <button className="outline-button" type="button" onClick={() => select(previous)}>Previous stop</button>}
        {next ? <button className="primary-button" type="button" onClick={() => select(next)}>
          <span>Next <strong>{stops[next].title}</strong></span><Icon name="arrow" size={16} />
        </button> : route !== 'all' && <button className="primary-button" type="button" onClick={() => select(currentRoute.path[0])}>
          Replay route <Icon name="refresh" size={16} />
        </button>}
      </footer>
    </article>
  )
}

export function ProductionMap() {
  const [position, setPosition] = useState(readPosition)
  const mapHeading = useRef<HTMLHeadingElement>(null)
  const detailHeading = useRef<HTMLHeadingElement>(null)
  const { route, stop } = position
  const currentRoute = getRoute(route)

  useEffect(() => {
    const url = new URL(window.location.href)
    if (route === 'all') url.searchParams.delete('route')
    else url.searchParams.set('route', route)
    if (stop === getRoute(route).path[0]) url.searchParams.delete('stop')
    else url.searchParams.set('stop', stop)
    window.history.replaceState(window.history.state, '', url)
  }, [route, stop])

  function showHeading(heading: HTMLHeadingElement | null) {
    heading?.focus({ preventScroll: true })
    heading?.scrollIntoView({ block: 'start' })
  }

  function selectStop(id: StopId, reveal: boolean) {
    setPosition({ route: currentRoute.path.includes(id) ? route : 'all', stop: id })
    if (reveal) requestAnimationFrame(() => showHeading(detailHeading.current))
  }

  return (
    <div className="production-map">
      <header className="hero">
        <h1>Map of <em>production.</em></h1>
        <p className="intro">Follow checkout from a Git change to a customer request. Pick a route to investigate a real production question, or open any stop to see what happens there.</p>
      </header>
      <section className="map-picker" aria-labelledby="production-routes">
        <h2 id="production-routes" ref={mapHeading} tabIndex={-1}>Choose a route</h2>
        <div className="map-route-buttons" role="group" aria-label="Production routes">
          {routeIds.map((id) => <button className="outline-button" type="button" key={id} aria-pressed={id === route}
            onClick={() => setPosition({ route: id, stop: getRoute(id).path[0] })}>{routes[id].title}</button>)}
        </div>
        <p aria-live="polite">{currentRoute.description}</p>
        <button className="outline-button map-open-stop" type="button"
          onClick={() => showHeading(detailHeading.current)}>Read {stops[stop].title} <Icon name="arrow" size={15} /></button>
      </section>

      <div className="production-layout">
        <section className="production-board" aria-label="Kubernetes production map">
          {districts.map(({ title, tone, ids }) => <section className="map-line" data-line={tone} key={title} aria-label={title}>
            <h3><i aria-hidden="true" />{title}</h3>
            <ol className="map-stations">
              {ids.map((id) => {
                const station = stops[id]
                const order = currentRoute.path.indexOf(id)
                return (
                  <li key={id} data-optional={id === 'storage'}>
                    <button type="button" className="map-station" aria-controls="map-details" aria-pressed={stop === id}
                      data-on-route={order >= 0} onClick={() => selectStop(id, window.matchMedia('(max-width: 1200px)').matches)}>
                      <div className="station-icon">
                        <Icon name={station.icon} size={19} />
                        {route !== 'all' && order >= 0 && <span className="station-number"><span className="sr-only">Route stop </span>{order + 1}</span>}
                      </div>
                      <strong>{station.title}</strong><small>{station.label}</small>
                    </button>
                  </li>
                )
              })}
            </ol>
          </section>)}
          <p className="map-board-note">The lines are connected workflows. Storage joins when a workload needs it. Follow a route’s numbered stops to cross between lines.</p>
        </section>

        <StopDetail key={`${route}-${stop}`} position={position} select={(id) => selectStop(id, true)}
          heading={detailHeading} showMap={() => showHeading(mapHeading.current)} />
      </div>
      <details className="lab map-portability">
        <summary>Apply this map to your cluster</summary>
        <dl>
          <div><dt>Managed or self-managed</dt><dd>The API, scheduler, and controllers remain the same logical handoffs. Check who owns control-plane upgrades, backups, and node pools. Managed platforms might expose provider health signals in place of direct etcd or control-plane access.</dd></div>
          <div><dt>Public or internal requests</dt><dd>Use the public route to find where a hostname and TLS terminate. For Pod-to-Pod traffic, start at Service discovery and evaluate the actual network policy, mesh, or dataplane in your cluster.</dd></div>
          <div><dt>Stateless or stateful workloads</dt><dd>During a drain, verify placement and readiness for every workload. Where there is durable data, also check volume topology, application quorum or membership, and tested restores.</dd></div>
        </dl>
        <a className="lesson-source" href="https://kubernetes.io/docs/concepts/overview/components/" target="_blank" rel="noreferrer">Kubernetes components <Icon name="external" size={13} /></a>
      </details>
      <footer className="page-footer map-scope">
        <p>The example uses GitOps and Gateway API. Match each handoff to the tools and controllers that own it in your setup.</p>
        <a href={onCallPath()}>Practice an incident <Icon name="arrow" size={15} /></a>
      </footer>
    </div>
  )
}
