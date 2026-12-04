export const components = {
  terminal: { title: 'kubectl', icon: 'terminal', label: 'Client', description: 'The command-line tool sends your request to the cluster through the Kubernetes API.' },
  api: { title: 'API server', icon: 'gateway', label: 'Control plane', description: 'The cluster’s front door. It checks requests, exposes cluster objects, and reads and writes their state in etcd.' },
  etcd: { title: 'etcd', icon: 'database', label: 'Control plane', description: 'The cluster’s persistent key-value store. It holds Kubernetes API objects, including your Deployment and Pod specifications.' },
  controllers: { title: 'Controllers', icon: 'refresh', label: 'Control plane', description: 'Controllers watch through the API and act when reality differs from what you asked for. The Deployment controller creates a ReplicaSet, and the ReplicaSet controller creates its Pods.' },
  scheduler: { title: 'Scheduler', icon: 'calendar', label: 'Control plane', description: 'The scheduler finds Pods without a node, chooses a suitable node, and records that assignment through the API.' },
  kubelet: { title: 'kubelet', icon: 'chip', label: 'Worker node', description: 'Each node’s kubelet watches for Pods assigned to it, asks the runtime to start their containers, and reports their status through the API.' },
  runtime: { title: 'Runtime', icon: 'layers', label: 'Worker node', description: 'A runtime such as containerd pulls images and runs containers when the kubelet asks it to.' },
  pod: { title: 'App Pod', icon: 'cube', label: 'Worker node', description: 'A Pod is the smallest unit Kubernetes schedules. The containers inside a Pod run together on a single node.' },
  proxy: { title: 'kube-proxy', icon: 'network', label: 'Worker node · Optional component', description: 'kube-proxy helps send traffic from a Kubernetes Service to its backends. Some clusters use a network plugin that provides the same behavior.' },
} as const

export type ComponentId = keyof typeof components

export const steps = [
  { label: 'Send', title: 'Send the request', description: 'You tell Kubernetes what you want. kubectl reads your Deployment manifest and sends it to the API server.', active: ['terminal', 'api'], code: 'kubectl apply -f app.yaml' },
  { label: 'Store', title: 'Save the desired state', description: 'The API server checks the request and stores the Deployment in etcd. The cluster now remembers that you asked for one replica.', active: ['api', 'etcd'], code: 'Deployment · replicas: 1' },
  { label: 'Reconcile', title: 'Create a Pod', description: 'The Deployment controller creates a ReplicaSet. The ReplicaSet controller notices that a replica is missing and creates a Pod through the API.', active: ['api', 'controllers'], code: 'Pod created · node unassigned' },
  { label: 'Schedule', title: 'Choose a worker node', description: 'The scheduler sees the unassigned Pod, picks a suitable worker, and records the node assignment through the API.', active: ['api', 'scheduler'], code: 'Pod assigned → worker-01' },
  { label: 'Run', title: 'Start the containers', description: 'The kubelet sees the Pod assigned to its node. The container runtime pulls the image and starts the container, then the kubelet reports the Pod status.', active: ['kubelet', 'runtime', 'pod'], code: 'Pod status · Running' },
] as const satisfies ReadonlyArray<{
  label: string
  title: string
  description: string
  active: readonly ComponentId[]
  code: string
}>

export const questions = [
  { prompt: 'Which component chooses a node for a new Pod?', choices: ['API server', 'Scheduler', 'kubelet'], correct: 1, explanation: 'The scheduler chooses the node. The kubelet starts the containers after the Pod has been assigned.' },
  { prompt: 'The API server needs to save a Deployment. Where does it go?', choices: ['Container runtime', 'Scheduler', 'etcd'], correct: 2, explanation: 'etcd holds the cluster’s persistent API data, including Deployment and Pod specifications.' },
  { prompt: 'A Deployment’s Pod is deleted. What notices that a replacement is needed?', choices: ['ReplicaSet controller', 'Container runtime', 'kubectl'], correct: 0, explanation: 'The ReplicaSet controller compares the number of existing Pods with the desired replica count and requests a new Pod.' },
] as const
