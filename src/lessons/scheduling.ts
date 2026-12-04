import { panel, tile } from './fixtures'
import type { LessonReading } from './reading'
import type { LessonContent } from './types'

const placement = 'https://kubernetes.io/docs/concepts/scheduling-eviction/assign-pod-node/'
const taints = 'https://kubernetes.io/docs/concepts/scheduling-eviction/taint-and-toleration/'
const resources = 'https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/'
const pressure = 'https://kubernetes.io/docs/concepts/scheduling-eviction/node-pressure-eviction/'
const priority = 'https://kubernetes.io/docs/concepts/scheduling-eviction/pod-priority-preemption/'
const inspect = 'kubectl -n kubeplay-lab describe pod POD_NAME'
const fit = (value: string) => panel('Node capacity and constraints',
  tile('worker-a', '150m CPU free for requests', 'notice'),
  tile('worker-b', value, 'notice'),
)

export const scheduling: LessonContent = {
  title: 'Scheduling & Resource Limits',
  icon: 'chip',
  heading: 'Find a place',
  emphasis: 'for the Pod.',
  intro: 'A Pod can fail before it finds a node, after its container starts, or when its node runs low on resources. Learn to tell those failures apart and choose a fix that matches the evidence.',
  minutes: 18,
  basics: {
    title: 'Compare the three signals',
    terms: [
      { title: 'Resource request', icon: 'chip', description: 'The amount Kubernetes accounts for when deciding if a Pod fits on a node. For example, 250m CPU is a quarter of one CPU.' },
      { title: 'Resource limit', icon: 'target', description: 'A boundary enforced while the container runs. A CPU limit can throttle work. Exceeding the memory limit can result in an OOM kill.' },
      { title: 'Node pressure', icon: 'bolt', description: 'If a node runs low on resources such as memory or disk, its kubelet can evict a Pod to protect the node.' },
    ],
    connection: 'Scaling asked for more copies of hello. This lesson explains why those copies may wait, restart in place, or need a whole new Pod.',
  },
  lab: {
    title: 'The placement and resources lab',
    prompt: 'Read a scheduling event, recover from a memory-limit failure, and compare a node-pressure eviction.',
    diagram: 'Scheduler and worker state',
    experiments: [
      {
        title: 'Get a Pending Pod placed',
        frames: {
          start: {
            title: 'There is CPU somewhere, but hello is still Pending',
            explanation: 'The Pod requests 250m CPU. Worker-a has space for only 150m more in requested CPU. Worker-b has 400m available for requests, but a dedicated=batch:NoSchedule taint. Hello belongs on a general-purpose worker.',
            command: inspect,
            output: 'FailedScheduling · 1 Insufficient cpu · 1 untolerated taint',
            panels: [fit('400m CPU available · dedicated=batch:NoSchedule'), panel('Pod', tile('hello', 'Pending · request 250m · no node', 'blocked'))],
            actions: [{ label: 'Raise the CPU limit', to: 'limit' }, { label: 'Free general-purpose capacity', to: 'placed' }],
          },
          limit: {
            title: 'The scheduler still sees a 250m request',
            explanation: 'In this manifest the request is set explicitly, so changing the limit leaves the scheduling calculation unchanged. The tainted node remains unavailable to this Pod. Free or add capacity where hello is allowed to run.',
            output: 'CPU limit changed · request unchanged · Pod still Pending',
            panels: [fit('400m CPU available · taint still applies'), panel('Pod', tile('hello', 'Pending · request still 250m', 'blocked'))],
            actions: [{ label: 'Free general-purpose capacity', to: 'placed' }],
          },
          placed: {
            title: 'Worker-a can now fit the request',
            explanation: 'Moving other work leaves 300m available for requests on worker-a. The scheduler can bind hello there. The kubelet still needs to start the containers and run their readiness checks.',
            command: 'kubectl -n kubeplay-lab get pods -l app=hello -o wide',
            output: 'hello assigned to worker-a · starting containers',
            panels: [panel('Placement', tile('worker-a', '300m available before binding', 'healthy'), tile('hello', 'Request 250m · assigned to worker-a', 'healthy'))],
          },
        },
      },
      {
        title: 'Investigate OOMKilled',
        frames: {
          start: {
            title: 'The Pod had a node, then its web container was killed',
            explanation: 'The container has an explicit memory request of 128Mi and a limit of 256Mi. Its startup can briefly use 300Mi. Look at the last container state before you change the manifest.',
            command: inspect,
            output: 'Last State: Terminated · Reason: OOMKilled · Restart Count: 1',
            panels: [panel('Memory', tile('Request', '128Mi'), tile('Limit', '256Mi'), tile('Startup peak', '300Mi · exceeds limit', 'blocked')), panel('Pod identity', tile('hello', 'Same UID · replacement container starting', 'notice'))],
            actions: [{ label: 'Raise only the memory request to 200Mi', to: 'request' }, { label: 'Set a measured request and limit', to: 'sized' }],
          },
          request: {
            title: 'The container still crosses its 256Mi limit',
            explanation: 'A higher request accounts for more memory at scheduling time. The memory boundary stays at 256Mi. In this case the process still needs a suitable limit or a reduction in startup memory.',
            output: 'Request 200Mi · limit 256Mi · startup peak 300Mi',
            panels: [panel('Memory', tile('Request', '200Mi'), tile('Limit', '256Mi', 'notice'), tile('Startup', 'Still fails at the container boundary', 'blocked'))],
            actions: [{ label: 'Set a measured request and limit', to: 'sized' }],
          },
          sized: {
            title: 'The corrected template can start successfully',
            explanation: 'The example assigns a 300Mi request and a 384Mi limit after checking that an eligible node can fit the request. The Deployment rolls out a new Pod. Verify readiness and keep measuring memory so a leak is visible.',
            output: 'Request 300Mi · limit 384Mi · new replica Ready',
            panels: [panel('Memory', tile('Request', '300Mi · accounted for at scheduling', 'healthy'), tile('Limit', '384Mi · room for measured startup', 'healthy')), panel('Workload', tile('hello', 'New Pod template passes readiness', 'healthy'))],
          },
        },
      },
      {
        title: 'Recover from node pressure',
        frames: {
          start: {
            title: 'The node is short on memory even without a limit breach',
            explanation: 'The worker reports MemoryPressure. Hello is using more than its requested memory but remains below its own limit. Its neighbor is within its request. Both Pods have the same priority. See which event the kubelet can trigger.',
            output: 'MemoryPressure=True · hello below its own container limit',
            panels: [panel('Node', tile('worker-a', 'MemoryPressure', 'blocked'), tile('hello', 'Usage is above its request', 'notice'), tile('Neighbor', 'Usage is within its request', 'healthy'))],
            actions: [{ label: 'Inspect the kubelet’s eviction', to: 'evicted' }],
          },
          evicted: {
            title: 'The entire old Pod was evicted',
            explanation: 'The kubelet can evict the old Pod to reclaim memory. The old object records Evicted. A PodDisruptionBudget covers eligible voluntary disruptions and cannot prevent this node-pressure action.',
            command: inspect,
            output: 'Pod phase: Failed · Reason: Evicted · node low on memory',
            panels: [panel('Old Pod', tile('hello · UID a', 'Evicted by the kubelet', 'blocked')), panel('Deployment', tile('Replacement', 'Waiting for a node with capacity', 'notice'))],
            actions: [{ label: 'Place the replacement on a healthy node', to: 'recovered' }],
          },
          recovered: {
            title: 'A new Pod starts elsewhere',
            explanation: 'The Deployment’s ReplicaSet creates a replacement with a new UID. With space on worker-b, the scheduler can place it. Compare the original eviction with the same-UID container restart in the OOMKilled experiment.',
            output: 'Old UID a: Evicted · new UID b: Ready on worker-b',
            panels: [panel('Pod identities', tile('UID a', 'Old Pod · Evicted', 'blocked'), tile('UID b', 'Replacement Pod · Ready', 'healthy'))],
          },
        },
      },
    ],
  },
  recap: {
    title: 'Choose the next command from the symptom',
    takeaways: [
      { title: 'No node assignment', description: 'Read scheduling Events. Check resource requests, required node labels, taints, and volume topology.' },
      { title: 'Container restarted', description: 'Read the last container state and previous logs. Compare observed usage against its limit and retain the Pod UID as evidence.' },
      { title: 'Pod was evicted', description: 'Read the old Pod reason and inspect conditions on its node. Identify the replacement separately.' },
    ],
    details: [
      { title: 'Read a resource configuration', description: 'This container requests CPU and memory. The memory limit is a separate boundary. Measured usage, eligible node capacity, and expected spikes should shape those values.', code: `resources:
  requests:
    cpu: 250m
    memory: 300Mi
  limits:
    memory: 384Mi`, source: { title: 'Kubernetes resource requests and limits', href: resources } },
    ],
  },
  questions: [
    { prompt: 'Which field is used to account for CPU when finding a node for this Pod?', choices: ['CPU request', 'CPU limit', 'Recent CPU usage'], correct: 0, explanation: 'With an explicit request, the scheduler fits it against a node’s remaining allocatable resources.' },
    { prompt: 'Which evidence points to a container-memory failure after startup?', choices: ['FailedScheduling', 'Last container reason OOMKilled', 'No node in the Pod list'], correct: 1, explanation: 'An OOM kill affects a running container. The kubelet can restart it inside the same Pod when policy allows.' },
    { prompt: 'What can happen when a node runs low on memory?', choices: ['The kubelet may evict a Pod', 'The Pod always stays because it is below its limit', 'The scheduler moves the same Pod UID'], correct: 0, explanation: 'Node pressure can trigger eviction. A managed workload can create a replacement Pod with a new UID.' },
    { prompt: 'What does a matching toleration do?', choices: ['Guarantees a selected node', 'Raises the Pod’s memory limit', 'Allows the Pod past a matching taint'], correct: 2, explanation: 'A toleration permits placement on a tainted node when other rules allow it. Capacity and other constraints still apply.' },
  ],
  quizSubtitle: 'Tell apart placement failures, container restarts, and node-pressure evictions.',
  docs: resources,
  docsLabel: 'Kubernetes resource requests and limits',
  note: 'The examples simplify scheduler decisions and show one common memory failure at a time.',
}

export const schedulingReading: LessonReading = {
  opening: {
    title: 'A worker can have room for some Pods and still have no place for hello',
    text: 'Kubernetes needs to match what hello asks for with a worker that can run it. After placement, the container must still fit the memory boundary you set and share a healthy node with the other apps.',
  },
  example: {
    title: 'Use the Pod name, UID, and last state to identify the failure',
    task: 'Start with the Pods list and read the affected object. If you see MemoryPressure, inspect the assigned node. Replace POD_NAME and NODE_NAME with names from the first command.',
    command: `kubectl -n kubeplay-lab get pods -l app=hello -o wide
${inspect}
kubectl describe node NODE_NAME`,
    output: 'hello-new   Pending     NODE <none>     FailedScheduling\nhello-run   Running     NODE worker-a   last container reason OOMKilled\nhello-old   Failed      NODE worker-b   Pod reason Evicted',
    clues: [
      { label: 'Look for where the failure happened', text: 'The first Pod has yet to be placed. The second had a running container. The third lost the entire Pod.' },
      { label: 'Match the response to the evidence', text: 'Fix placement or add capacity for the first. Inspect container memory for the second. Investigate node pressure for the third.' },
    ],
  },
  details: [
    { title: 'A toleration lets a Pod use a dedicated pool', text: 'A toleration lets a Pod pass a matching taint. That still leaves untainted nodes eligible when other rules allow placement. Pair a toleration with a required node label if the workload must stay on a dedicated pool.', source: { title: 'Taints and tolerations', href: taints } },
    { title: 'Preemption can free capacity without changing other constraints', text: 'A higher-priority Pod may preempt lower-priority Pods if that would make a node feasible. The remaining requirements still apply, such as an untolerated taint or a required node label. Priority and QoS answer different questions.', source: { title: 'Pod priority and preemption', href: priority } },
    { title: 'Why eviction order depends on usage and requests', text: 'Under node pressure, the kubelet considers whether usage exceeds requests, Pod priority, and usage relative to requests. A QoS label gives context, while the actual ranking relies on the signals described in the eviction documentation.', source: { title: 'Node-pressure eviction', href: pressure } },
    { title: 'Understand required and preferred placement', text: 'Required affinity can leave a Pod Pending if nothing meets the rule. Preferred affinity gives a node a scoring preference when other filters are met. Check whether the constraint reflects a real requirement before loosening it.', source: { title: 'Assigning Pods to nodes', href: placement } },
  ],
}
