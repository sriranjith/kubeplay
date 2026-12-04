import { panel, tile } from './fixtures'
import { gracefulShutdown, shutdownDocs } from './shutdown'
import type { LessonContent } from './types'

const docs = 'https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/'
const probes = 'https://kubernetes.io/docs/concepts/workloads/pods/probes/'
const disruptions = 'https://kubernetes.io/docs/concepts/workloads/pods/disruptions/'
const metrics = (actual: string, replicas: string) => panel('HorizontalPodAutoscaler', tile('Average CPU utilization', actual), tile('Target and bounds', '60% · 2 to 6 replicas'), tile('Replica recommendation', replicas, 'notice'))
const readyNode = (name: string, zone: string) => tile(name, `${zone} · Ready replica`, 'healthy')
const budget = (ready: number) => panel('Maintenance budget', tile('PodDisruptionBudget', `minAvailable: 2 · ${ready} ready`, ready > 2 ? 'healthy' : 'notice'))
const healthyCluster = panel('Replica placement', readyNode('node-a', 'zone-a'), readyNode('node-b', 'zone-b'), readyNode('node-c', 'zone-c'))

export const reliability: LessonContent = {
  title: 'Scaling & Reliability',
  icon: 'bolt',
  heading: 'Handle load and',
  emphasis: 'failure.',
  intro: 'Keep traffic flowing when load spikes, an app becomes unhealthy, or a node needs maintenance. See which controller handles each job and where its guarantees end.',
  minutes: 23,
  basics: {
    title: 'Three questions for a reliable app',
    terms: [
      { title: 'Is it ready for traffic?', icon: 'target', description: 'Readiness tells Kubernetes when to include a Pod in normal Service traffic. Liveness can restart a container. Startup gives slow apps time to initialize.' },
      { title: 'How much capacity do we need?', icon: 'bolt', description: 'A HorizontalPodAutoscaler adjusts replica count from metrics. Node autoscaling can supply nodes for Pods that cannot fit.' },
      { title: 'How much downtime can we tolerate?', icon: 'network', description: 'Spread replicas across failure domains. A PodDisruptionBudget can limit voluntary evictions during maintenance.' },
    ],
    connection: 'Put the previous lessons together: Deployments maintain replicas, Services send traffic to ready backends, and stored data may have its own location and recovery constraints.',
  },
  lab: {
    title: 'The reliability lab',
    prompt: 'Warm up an app, send a traffic spike, drain a node, and see what happens to an in-flight request.',
    diagram: 'Workload health and capacity',
    experiments: [
      {
        title: 'Choose a probe',
        frames: {
          start: {
            title: 'The app needs time to start',
            explanation: 'The container has launched, but the application is still initializing. A startup probe is configured. Predict what the kubelet does with readiness and liveness while startup is still pending.',
            output: 'Startup pending · 0 ready endpoints',
            panels: [panel('Pod probes', tile('Startup', 'Initializing', 'notice'), tile('Readiness', 'Waiting for startup'), tile('Liveness', 'Waiting for startup'))],
            actions: [{ label: 'Finish startup', to: 'ready' }],
          },
          ready: {
            title: 'The app joins Service traffic',
            explanation: 'Startup succeeds, so the kubelet can run readiness and liveness checks. Readiness passes and the Pod becomes an eligible backend. Try a temporary dependency outage or a process deadlock.',
            output: 'Readiness passes · 1 ready endpoint',
            panels: [panel('Pod probes', tile('Startup', 'Succeeded', 'healthy'), tile('Readiness', 'Passing', 'healthy'), tile('Liveness', 'Passing', 'healthy'))],
            actions: [{ label: 'Make the dependency unavailable', to: 'not-ready' }, { label: 'Simulate an app deadlock', to: 'restart' }],
          },
          'not-ready': {
            title: 'Traffic pauses while the app recovers',
            explanation: 'Readiness fails for this example, so the Pod leaves normal Service traffic. The container keeps running and can become ready again when the dependency recovers.',
            output: 'Ready=False · restart count unchanged',
            panels: [panel('Pod probes', tile('Container', 'Running', 'healthy'), tile('Readiness', 'Failing · out of Service traffic', 'notice'), tile('Liveness', 'Passing', 'healthy'))],
          },
          restart: {
            title: 'The kubelet restarts the stuck container',
            explanation: 'The liveness check detects the deadlock. Once failures reach the configured threshold, the kubelet restarts the container in this Deployment. The startup and readiness checks run again before it serves traffic.',
            output: 'Liveness failed repeatedly · restart count +1',
            panels: [panel('Pod probes', tile('Container', 'Restarting', 'notice'), tile('Readiness', 'Out of Service traffic'), tile('Liveness', 'Failure threshold reached', 'blocked'))],
          },
        },
      },
      {
        title: 'Handle a traffic spike',
        frames: {
          start: {
            title: 'Two replicas serve normal load',
            explanation: 'Each replica requests 100m CPU. Average CPU utilization is 60% of the request, which matches the target. A CPU-based HPA needs resource requests and a working metrics pipeline.',
            output: '2 replicas · 60m CPU per Pod / 100m requested',
            panels: [metrics('60% of request', '2 replicas'), panel('Deployment', tile('web', '2 ready replicas', 'healthy'))],
            actions: [{ label: 'Double the CPU load', to: 'spike' }],
          },
          spike: {
            title: 'The HPA recommends four replicas',
            explanation: 'Average CPU rises to 120% of request. The simplified calculation is round up 2 × (120 ÷ 60), which gives four replicas. Real controllers also account for missing metrics, readiness, tolerance, and configured scaling rules.',
            output: 'ceil(2 × 120% ÷ 60%) = 4',
            panels: [metrics('120% of request', '4 replicas'), panel('Deployment', tile('web', '2 ready · 2 additional requested', 'notice'))],
            actions: [{ label: 'Check cluster capacity', to: 'pending' }],
          },
          pending: {
            title: 'More replicas require room to run',
            explanation: 'This cluster cannot fit two of the requested Pods. The HPA has already raised the desired replica count. A node autoscaler can add capacity if these Pods fit a supported node group and its limits allow growth.',
            output: '4 desired · 2 ready · 2 Pending',
            panels: [metrics('Above target', '4 desired'), panel('Scheduling', tile('Ready Pods', '2 running', 'healthy'), tile('New Pods', '2 Pending · insufficient CPU', 'blocked'))],
            actions: [{ label: 'Add node capacity', to: 'fit' }],
          },
          fit: {
            title: 'Four replicas share the load',
            explanation: 'The new Pods fit, become ready, and receive traffic. With the same total demand and an even split in this example, average CPU returns to 60%. When load falls, downscale stabilization can prevent replicas from disappearing too soon.',
            output: '4 ready · average CPU back at target',
            panels: [metrics('60% of request', '4 replicas'), panel('Deployment', tile('web', '4 ready replicas', 'healthy'), tile('Node capacity', 'Additional node available', 'healthy'))],
          },
        },
      },
      {
        title: 'Drain a node',
        frames: {
          start: {
            title: 'Three ready replicas, two must stay available',
            explanation: 'Three replicas are spread across zones. With minAvailable: 2, the budget can allow one healthy Pod eviction while all three are ready. Compare planned maintenance with an unexpected node failure.',
            output: 'Ready: 3 · allowed voluntary disruptions: 1',
            panels: [budget(3), healthyCluster],
            actions: [{ label: 'Evict one replica for maintenance', to: 'evicted' }, { label: 'Simulate an unexpected outage', to: 'outage' }],
          },
          evicted: {
            title: 'A second eviction has to wait',
            explanation: 'After the first eviction, two replicas are ready. Another healthy Pod eviction through the Eviction API would break the budget, so a drain waits and retries. A replacement can become ready on an eligible node.',
            output: 'Ready: 2 · next healthy eviction blocked',
            panels: [budget(2), panel('Replica placement', tile('node-a', 'Draining · replica evicted'), readyNode('node-b', 'zone-b'), readyNode('node-c', 'zone-c'), tile('Replacement', 'Starting on another eligible node', 'notice'))],
            actions: [{ label: 'Wait for the replacement', to: 'waited' }],
          },
          waited: {
            title: 'The eviction budget opens again',
            explanation: 'The replacement is ready, so there are three ready replicas again. The budget once more allows one voluntary eviction. If a replacement cannot become ready, maintenance may remain blocked.',
            output: 'Ready: 3 · allowed voluntary disruptions: 1',
            panels: [budget(3), panel('Replica placement', readyNode('node-b', 'zone-b'), readyNode('node-c', 'zone-c'), readyNode('node-d', 'zone-a'))],
          },
          outage: {
            title: 'A failure can still take a replica down',
            explanation: 'An unexpected node outage bypasses the Eviction API. The disruption budget cannot prevent that loss, but the unavailable replica can leave less room for planned maintenance. Spreading replicas preserves the other two in this example.',
            output: 'Ready: 2 · outage occurred despite the budget',
            panels: [budget(2), panel('Replica placement', tile('node-a', 'Unreachable · involuntary outage', 'blocked'), readyNode('node-b', 'zone-b'), readyNode('node-c', 'zone-c'))],
          },
        },
      },
      gracefulShutdown,
    ],
  },
  recap: {
    title: 'Pick the control that matches the problem',
    takeaways: [
      { title: 'Traffic or recovery', description: 'Use readiness to control traffic eligibility. Use liveness for a condition that a restart can fix. Use startup to cover slow initialization.' },
      { title: 'Load or capacity', description: 'HPA adjusts the number of replicas. Vertical scaling adjusts resources per replica. Node autoscaling changes available cluster capacity.' },
      { title: 'Maintenance or failure', description: 'Use a PDB to limit supported voluntary evictions and placement rules to reduce the impact of losing a node or zone.' },
    ],
    details: [
      { title: 'Choose a shutdown budget that matches real requests', description: 'A typical Service stops routing normal new traffic to an endpoint once its terminating state is reflected in routing. The app still needs to handle its stop signal and finish existing work. The grace period includes any preStop hook time. Test shutdown with representative requests rather than assuming a healthy replacement preserves open connections.', source: { title: 'Pods and endpoints termination flow', href: shutdownDocs } },
      { title: 'Read HPA configuration and use more than CPU', description: 'CPU utilization is measured against resource requests. HPA can also use memory, custom, or external metrics when the relevant APIs are available. With multiple metrics, it generally takes the largest replica recommendation. Set minimums, maximums, stability windows, and scaling policies for the workload.', code: `apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: web
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: web
  minReplicas: 2
  maxReplicas: 6
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 60`, source: { title: 'Kubernetes Horizontal Pod Autoscaling', href: docs } },
      { title: 'Configure probes for the failures you care about', description: 'The kubelet can use HTTP, TCP, gRPC, or an exec check. Configure the period, timeout, and failure threshold around expected behavior. Avoid making liveness depend on a service that your own restart cannot fix. Readiness is the place to decide whether the app should receive normal Service traffic.', source: { title: 'Kubernetes startup, readiness, and liveness probes', href: probes } },
      { title: 'Understand requests, limits, and node capacity', description: 'The scheduler fits Pods using resource requests. CPU limits can throttle usage. A container that exceeds a memory limit can be killed. If scaling raises desired replicas but some stay Pending, examine scheduling events, node capacity, affinity, and volume placement before changing the HPA.', code: 'kubectl get hpa\nkubectl describe pod POD_NAME\nkubectl get nodes', source: { title: 'Kubernetes resource requests and limits', href: 'https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/' } },
      { title: 'Spread replicas and protect planned maintenance', description: 'Topology spread constraints use labels such as hostname or zone and a maxSkew to control placement. A PDB sets a minimum available or maximum unavailable count for selected Pods. It does not constrain direct Pod deletion, involuntary outages, or a Deployment’s own rolling update. Check that enough capacity remains for replacements during maintenance.', source: { title: 'Kubernetes disruptions and PodDisruptionBudgets', href: disruptions } },
      { title: 'Check what node autoscaling can solve', description: 'Node autoscalers typically evaluate unschedulable Pods against node types or groups they can provision. More nodes alone cannot resolve incompatible constraints, unavailable storage, or limits on allowed node groups. Confirm both that Pods fit candidate nodes and that the cluster can acquire those nodes.', source: { title: 'Kubernetes node autoscaling', href: 'https://kubernetes.io/docs/concepts/cluster-administration/node-autoscaling/' } },
    ],
  },
  questions: [
    { prompt: 'A dependency is temporarily unavailable, but restarting the app will not fix it. What should normally fail?', choices: ['Readiness', 'Liveness', 'The disruption budget'], correct: 0, hint: 'Which probe can stop traffic without restarting the app?', explanation: 'Readiness can take the Pod out of normal Service traffic while its container keeps running.' },
    { prompt: 'Two replicas average 120% CPU against a 60% target. What is the simplified HPA recommendation?', choices: ['Two replicas', 'Four replicas', 'Six replicas'], correct: 1, hint: 'Multiply the current count by the ratio of measured utilization to target.', explanation: '120 divided by 60 is 2. Twice the current replica count of 2 is 4, before other policies or scaling rules.' },
    { prompt: 'The HPA wants four replicas and two Pods cannot be scheduled for lack of CPU. What can add capacity?', choices: ['A second Service', 'A liveness probe', 'A node autoscaler'], correct: 2, hint: 'The desired Pod count has already changed. What resource is missing?', explanation: 'Where a compatible node group can grow, a node autoscaler can add machines for the Pending Pods.' },
    { prompt: 'Which event can a PodDisruptionBudget limit?', choices: ['A planned eviction through the Eviction API', 'A hardware failure', 'A direct Pod deletion'], correct: 0, hint: 'Think about what Kubernetes can accept or reject during a planned drain.', explanation: 'The Eviction API checks PDBs. A PDB cannot prevent involuntary failures, and direct deletion bypasses it.' },
    { prompt: 'The replacement is ready, but the old Pod needs 12 seconds for an existing request. What can help that request finish?', choices: ['A shorter liveness interval', 'A 30-second grace period and an app that drains requests', 'Adding the old Pod back to normal Service traffic'], correct: 1, explanation: 'Traffic routing sends new requests elsewhere. The running process needs enough time and shutdown logic to complete the request it already accepted.' },
  ],
  quizSubtitle: 'Practice choosing the right control for traffic, capacity, and planned maintenance.',
  docs,
  docsLabel: 'Kubernetes Horizontal Pod Autoscaling',
  note: 'The lab isolates one change at a time. Real controller loops, probe thresholds, and scheduling constraints can change the timing and outcome.',
}
