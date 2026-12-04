import { productionLesson, reference, state } from './compose'

const signals = reference('Kubernetes observability', 'https://kubernetes.io/docs/concepts/cluster-administration/observability/')
const metrics = reference('Resource metrics pipeline', 'https://kubernetes.io/docs/tasks/debug/debug-cluster/resource-metrics-pipeline/')
const hpa = reference('Horizontal Pod Autoscaling', 'https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/')

export const [observability, observabilityReading] = productionLesson({
  title: 'Observability & SLOs',
  icon: 'target',
  heading: 'Follow a',
  emphasis: 'slow request.',
  intro: 'Start with what the customer sees, narrow it to a release, and follow a trace to the dependency that explains the delay.',
  minutes: 19,
  opening: { title: 'The Pods are ready and visitors are waiting', text: 'A status page says hello is running, but checkout takes seconds. Start by measuring successful and fast requests at the edge. Once you know the symptom and when it began, follow one representative request through the system.' },
  terms: [
    { title: 'SLI and SLO', description: 'An SLI measures an outcome. An SLO sets an objective for that measure over a defined window.', icon: 'target' },
    { title: 'Metrics', description: 'Counts and distributions summarize what happened across many requests.', icon: 'chip' },
    { title: 'Logs and traces', description: 'Logs record events. Traces connect the work that systems did for the same request.', icon: 'terminal' },
  ],
  connection: 'User outcome → compare revisions → sample slow traces → read correlated logs → verify a new window.',
  lab: {
    title: 'Locate the source of checkout latency',
    prompt: 'Choose the evidence that answers the current question. Read each signal in the context of the same traffic window.',
    diagram: 'Gateway metrics → checkout trace → dependency span → app logs',
    experiments: [
      { title: 'Follow the regression', frames: {
        start: state('Checkout exceeds its latency objective', 'The alert measures eligible requests that complete successfully under 300 ms. Compare the revision cohorts or look at the current CPU sample.', '# Read the edge request dashboard for the last 10 minutes', 'Eligible: 10,000\nSuccessful under 300 ms: 9,700 (97.0%)\nObjective: 99.9% over 30 days', [['Edge SLI', '97.0% in this window', 'blocked'], ['Pods', 'All reported Ready', 'healthy']], [{ label: 'Compare by revision', to: 'revisions' }, { label: 'Look at CPU', to: 'cpu' }]),
        cpu: state('CPU is an incomplete view', 'kubectl top samples resource usage. A waiting request can use little CPU. Use request metrics to localize the symptom.', 'kubectl -n storefront top pods -l app=checkout', 'NAME           CPU(cores)   MEMORY(bytes)\ncheckout-v1    92m          98Mi\ncheckout-v2    88m          97Mi', [['Compute', 'Similar in this sample', 'healthy'], ['Latency', 'Still elevated', 'blocked']], [{ label: 'Compare by revision', to: 'revisions' }]),
        revisions: state('The regression follows v2', 'Group by a bounded release label. Inspect slow traces from v2 and compare with a representative v1 baseline.', '# Compare the same path and time window by backend revision', 'Cohort   Requests   Good   p95\nv1          8,000  7,992  121 ms\nv2          2,000  1,708  916 ms', [['v1', '99.9% good', 'healthy'], ['v2', '85.4% good', 'blocked']], [{ label: 'Open a slow v2 trace', to: 'trace' }]),
        trace: state('Most of the time is in inventory', 'The inventory span contains retries. Compare the app configuration and logs for this exact trace before deciding whether inventory itself is degraded.', '# Filter application logs and traces by trace ID 8c347a', 'checkout HTTP handler: 907 ms\n└─ inventory GET: 864 ms, 3 attempts\ncheckout log: retries=3, retry_reason=deadline_exceeded', [['Checkout v2', 'Retries concentrated in v2', 'blocked'], ['Inventory', 'Compare dependency metrics across callers', 'notice']], [{ label: 'Review the release diff', to: 'confirmed' }]),
        confirmed: state('A version-specific timeout explains the retries', 'The diff shows v2’s attempt timeout fell below normal inventory latency. Restore the tested timeout and confirm recovery using the original SLI, grouped by revision.', '# Review the rollout diff and compare a fresh edge metrics window', 'INVENTORY_TIMEOUT_MS: 150 → 25 in v2\nv2 with tested timeout: 1,998 / 2,000 good', [['Release configuration', 'Timeout restored to 150 ms', 'healthy'], ['Edge SLI', '99.9% good for v2 in new window', 'healthy']]),
      } },
      { title: 'Explain why CPU-based scaling stalled', frames: {
        start: state('The autoscaler has no utilization target reading', 'The Pods have CPU usage samples, but the sidecar omitted a CPU request. The utilization calculation needs requests as its denominator.', 'kubectl -n storefront describe hpa checkout\nkubectl -n storefront top pods --containers', 'Metrics: resource cpu on pods: <unknown> / 65%\nScalingActive: False (FailedGetResourceMetric)\nWarning: missing request for cpu in container proxy', [['Metrics API', 'Usage samples available', 'healthy'], ['CPU utilization', 'Missing container request', 'blocked']], [{ label: 'Set the measured sidecar request and recheck', to: 'fixed' }]),
        fixed: state('Utilization is measurable again', 'Wait for the revised Pods to become ready and for a fresh sample. The autoscaler can now compare current utilization with its target.', 'kubectl -n storefront rollout status deploy/checkout\nkubectl -n storefront describe hpa checkout', 'ScalingActive: True (ValidMetricFound)\nresource cpu on pods: 82% / 65%', [['Requests', 'Set for both containers', 'healthy'], ['HPA', 'Receives usable utilization samples', 'healthy']]),
      } },
    ],
  },
  example: {
    title: 'Read a short window without declaring the monthly SLO',
    task: 'Count failed and slow eligible requests together. Compare how fast you spent budget during the incident with the allowance for the full SLO window.',
    command: 'good fraction = good requests / eligible requests\nburn rate = (1 - good fraction) / (1 - SLO target)',
    output: '97.0% good against 99.9% objective\n3.0% bad / 0.1% allowed = 30× burn rate for this sample',
    clues: [{ label: 'Define eligible traffic', text: 'Use the same definition and measurement point for the objective, dashboards, and alerts.' }, { label: 'Use another time window', text: 'A high short-window burn is evidence of urgency. Use the longer window to determine the remaining budget and guard against noisy alerts.' }],
  },
  takeaways: [
    { title: 'Measure the outcome you want to protect', description: 'Scope by route and revision where those dimensions help explain user-visible changes.' },
    { title: 'Keep telemetry dimensions bounded', description: 'Use trace IDs and request IDs to find individual records. Use a small set of metric label values to keep series counts manageable.' },
  ],
  details: [
    { title: 'Connect signals at the point of failure', description: 'Carry trace context across the dependency call and log the trace ID. Compare representative failing and successful traces, since sampling can omit individual requests.', source: signals },
    { title: 'Know whose measurements kubectl top displays', description: 'The kubelet exposes resource measurements that Metrics Server can aggregate through the Metrics API. Those CPU and memory samples serve basic resource inspection and autoscaling.', source: metrics },
    { title: 'Account for sidecars in HPA', description: 'A utilization-based Pod CPU target needs requests for containers in the Pod. A ContainerResource metric can target a named container if its usage is the scaling signal you intend.', source: hpa },
  ],
  questions: [
    { prompt: 'Pods are Ready and CPU is steady. Which signal demonstrates that checkout slowed down?', choices: ['Latency measured at the edge for checkout', 'The number of Secrets', 'Pod restart counts alone'], correct: 0, explanation: 'The edge measurement observes what visitors experienced for that route.' },
    { prompt: 'During a short sample, 1% of requests are bad against an allowance of 0.1%. What is the sample burn rate?', choices: ['0.1×', '1×', '10×'], correct: 2, explanation: 'Divide the measured bad fraction by the allowed bad fraction.' },
  ],
  quizSubtitle: 'Match each signal to a question and calculate how fast an incident spends budget.',
})
