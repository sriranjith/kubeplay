import { Icon } from './Icon'

const buildingBlocks = [
  { title: 'Image', icon: 'layers', description: 'The packaged files and instructions needed to start a program. You can start many containers from the same image.' },
  { title: 'Container', icon: 'terminal', description: 'A running instance of an image. In the lab, web serves a page and helper asks for it.' },
  { title: 'Pod', icon: 'cube', description: 'One or more containers that Kubernetes places together on a node. A Pod with one container is the usual starting point.' },
] as const

export function PodBasics() {
  return (
    <section className="pod-guide" aria-labelledby="pod-basics-title">
      <h2 id="pod-basics-title">Image, container, Pod</h2>
      <div className="pod-basics">
        {buildingBlocks.map(({ title, icon, description }) => (
          <article className="pod-basics-card" key={title}>
            <h3><Icon name={icon} size={17} /> {title}</h3>
            <p>{description}</p>
          </article>
        ))}
      </div>
      <p className="pod-guide-note"><strong>From the Architecture lesson:</strong> the scheduler chooses a worker for the whole Pod. The kubelet on that worker asks the container runtime to start the containers inside it.</p>
    </section>
  )
}

export function PodRecap() {
  return (
    <section className="pod-guide pod-recap" aria-labelledby="pod-recap-title">
      <h2 id="pod-recap-title">Restart or replace?</h2>
      <dl className="pod-comparison">
        <div><dt>A container exits</dt><dd>The kubelet can restart that container according to the Pod’s restart policy. The Pod UID stays the same.</dd></div>
        <div><dt>A managed Pod is deleted</dt><dd>The ReplicaSet controller creates a replacement from its template. The new Pod has a new UID and may get a different IP or node.</dd></div>
        <div><dt>A standalone Pod is deleted</dt><dd>There’s no workload controller responsible for creating another one. You would need to create a new Pod yourself.</dd></div>
      </dl>
      <details className="pod-extra">
        <summary>Can two containers share files too?</summary>
        <p>Yes, if the Pod defines a volume and both containers mount it. An <code>emptyDir</code> volume starts empty when the Pod is assigned to a node. Its files survive individual container restarts, and Kubernetes removes them when the Pod is removed from that node. A replacement Pod starts with its own empty volume.</p>
      </details>
      <p className="pod-source"><a href="https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/" target="_blank" rel="noreferrer">Official Kubernetes Pod lifecycle guide <Icon name="external" size={14} /></a></p>
    </section>
  )
}
