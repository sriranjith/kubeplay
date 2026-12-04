import { useState } from 'react'
import { Icon } from './Icon'

const experiments = [
  {
    label: 'Talk over localhost',
    frames: [
      { title: 'Two containers, one network', description: 'The web container serves a page on port 8080. The helper runs in the same Pod. Predict what will happen when the helper calls localhost:8080.', action: 'Send a request', code: 'GET http://localhost:8080' },
      { title: 'The app answered', description: 'HTTP 200 means the web container answered. Both containers see the same localhost because they share the Pod’s network. In another Pod, localhost would point back to that other Pod.', action: 'Reset request', code: 'HTTP 200 OK' },
    ],
  },
  {
    label: 'Crash a container',
    frames: [
      { title: 'What if the app crashes?', description: 'This Pod uses restartPolicy: Always. Before crashing the web container, find the Pod UID and the helper’s status in the diagram. Which one do you expect to change?', action: 'Crash web', code: 'web · running · 0 restarts' },
      { title: 'The web container stopped', description: 'The web process exited with an error. The helper is still running. The kubelet sees the exit and asks the runtime to start the web container again. Use the button to advance the simulation.', action: 'Watch kubelet restart it', code: 'web · terminated · exit 1' },
      { title: 'Same Pod, restarted container', description: 'The web restart count increased from 0 to 1. The Pod still has UID …a512, and the helper never stopped. This was a container restart inside the existing Pod.', action: 'Reset crash', code: 'web · running · 1 restart' },
    ],
  },
  {
    label: 'Replace a Pod',
    frames: [
      { title: 'What if the whole Pod goes away?', description: 'The Deployment owns a ReplicaSet that asks for one copy of this Pod. Note the original UID …a512 and IP address before you delete it.', action: 'Delete the Pod', code: 'ReplicaSet · 1 desired / 1 running' },
      { title: 'There’s a replica missing', description: 'Deleting the Pod removes both containers from this example. The ReplicaSet now sees zero Pods where it wants one, so it creates a new Pod from its template.', action: 'Watch the controller replace it', code: 'ReplicaSet · 1 desired / 0 running' },
      { title: 'A new Pod takes its place', description: 'The template gives the replacement the same two containers. Compare the new UID …b734 and IP address with the originals. The scheduler assigns the new Pod to a worker, which could be a different node.', action: 'Reset replacement', code: 'ReplicaSet · 1 desired / 1 running' },
    ],
  },
] as const

export const podQuestions = [
  { prompt: 'What does Kubernetes schedule onto a node?', choices: ['An image', 'A Pod', 'Each container separately'], correct: 1, hint: 'Think back to which object the scheduler assigned to a worker in the Architecture lab.', explanation: 'The scheduler assigns the entire Pod. Its containers run together on one node.' },
  { prompt: 'How can a helper call the web app in the same Pod?', choices: ['Through localhost', 'Through an external load balancer', 'Through etcd'], correct: 0, hint: 'Look at the shared network in the first experiment. Does the request need to leave the Pod?', explanation: 'Containers in the same Pod share a network and can reach each other on localhost.' },
  { prompt: 'What changes when a controller replaces a deleted Pod?', choices: ['The container images', 'The desired replica count', 'The Pod UID'], correct: 2, hint: 'Compare the identity shown in the upper-right corner of the Pod before and after replacement.', explanation: 'A replacement Pod is a new Kubernetes object with its own UID, even if it runs the same containers.' },
  { prompt: 'The web container crashes, but the Pod still exists. Who restarts the container?', choices: ['The scheduler', 'The ReplicaSet controller', 'The kubelet'], correct: 2, hint: 'Separate the job of keeping a container running on its node from the job of creating a new Pod.', explanation: 'The kubelet works on the node and restarts the container according to the Pod’s policy. The ReplicaSet controller steps in when it needs to create a Pod.' },
] as const

export function PodLab() {
  const [experiment, setExperiment] = useState(0)
  const [stage, setStage] = useState(0)
  const { frames, label } = experiments[experiment]
  const frame = frames[stage]
  const linked = experiment === 0 && stage === 1
  const crashed = experiment === 1 && stage === 1
  const restarted = experiment === 1 && stage === 2
  const deleted = experiment === 2 && stage === 1
  const replaced = experiment === 2 && stage === 2

  return (
    <section className="lab" id="lab" aria-labelledby="lab-title">
      <div className="lab-header">
        <div className="lab-title"><span className="section-icon"><Icon name="cube" size={21} /></span><div><h2 id="lab-title">The Pod lab</h2><p>Pick an experiment, make a prediction, then use the action button to see what happens.</p></div></div>
      </div>
      <div className="pod-experiments" role="group" aria-label="Experiments">
        {experiments.map(({ label }, index) => <button className="step-button" key={label} aria-pressed={experiment === index} onClick={() => { setExperiment(index); setStage(0) }}>{label}</button>)}
      </div>
      <div className="lab-grid">
        <div className="cluster-map pod-map">
          <div className="map-heading"><span><Icon name="cube" size={15} /> Inside the Pod</span><span className="sandbox-label"><i /> Simulation</span></div>
          <div className="map-flow" aria-live="polite">
            <div className={`map-zone worker pod-boundary${deleted ? ' pod-deleted' : ''}`}>
              <div className="zone-title"><span><i /> {deleted ? 'No running Pod' : 'web-demo Pod'}</span>{!deleted && <small>{replaced ? 'UID …b734' : 'UID …a512'}</small>}</div>
              {deleted ? <p className="pod-empty">Both containers were removed with the Pod.</p> : <>
                <div className="pod-network"><Icon name="network" size={16} /><span>Shared network</span><code>{replaced ? '10.244.1.9' : '10.244.1.8'}</code></div>
                <div className={`pod-containers${linked ? ' pod-request' : ''}`}>
                  <div className={`pod-container${crashed ? ' pod-crashed' : ''}`}><Icon name="layers" /><div><strong>web</strong><small>{crashed ? 'Exited' : restarted ? 'Running · 1 restart' : 'Running · port 8080'}</small></div></div>
                  <div className="pod-container"><Icon name="terminal" /><div><strong>helper</strong><small>Running</small></div></div>
                </div>
                {linked && <p className="pod-response"><Icon name="check" size={15} /> helper → localhost:8080 → web</p>}
              </>}
            </div>
          </div>
          <div className="map-footer"><span>Worker node · worker-01{replaced ? ' (this example)' : ''}</span></div>
        </div>
        <div className="inspector" aria-live="polite">
          <div className="inspector-content" key={frame.title}>
            <div className="inspector-top"><p className="eyebrow step-label">{label} · {stage + 1} / {frames.length}</p></div>
            <h3>{frame.title}</h3>
            <p className="inspector-description">{frame.description}</p>
          </div>
          <div className="event-panel"><span className="event-label"><Icon name="terminal" size={14} /> Lab output</span><code>{frame.code}</code></div>
          <button className="primary-button next-button" onClick={() => setStage((stage + 1) % frames.length)}>{frame.action}<Icon name={stage === frames.length - 1 ? 'refresh' : 'arrow'} size={18} /></button>
        </div>
      </div>
    </section>
  )
}
