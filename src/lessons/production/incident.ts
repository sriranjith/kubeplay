import { productionLesson, reference, state } from './compose'

const telemetry = reference('Kubernetes observability', 'https://kubernetes.io/docs/concepts/cluster-administration/observability/')
const routing = reference('Gateway API traffic splitting', 'https://gateway-api.sigs.k8s.io/guides/user-guides/traffic-splitting/')
const disruption = reference('Kubernetes Pod disruptions', 'https://kubernetes.io/docs/concepts/workloads/pods/disruptions/')
const gitops = reference('OpenGitOps principles', 'https://opengitops.dev/')

export const [incident, incidentReading] = productionLesson({
  title: 'Incident Response', icon: 'bolt', heading: 'Take the', emphasis: 'on-call shift.',
  intro: 'A rollout goes live during scheduled maintenance. Diagnose the customer impact, stabilize traffic, and leave a verifiable handoff.',
  minutes: 25,
  opening: { title: 'Checkout started failing after a release', text: 'You get a page for increased checkout errors. An app release and a worker maintenance window overlap. Diagnose which change affected visitors, then make the smallest change that restores service.' },
  terms: [
    { title: 'Impact', description: 'Which customers, routes, and operations are affected, and since when.', icon: 'target' },
    { title: 'Mitigation', description: 'An action that reduces customer impact while you investigate the cause.', icon: 'bolt' },
    { title: 'Verification', description: 'Fresh evidence that the mitigation reached the data plane and restored service.', icon: 'check' },
  ],
  connection: 'Scope impact → mitigate → verify → preserve evidence → hand off the remaining work.',
  lab: {
    title: 'Run a checkout incident',
    prompt: 'Choose what to inspect and how to respond. Follow the state of customer traffic and the maintenance window.',
    diagram: 'Checkout clients → Gateway → release backends → inventory',
    experiments: [{ title: 'Respond to the page', frames: {
      start: state('Checkout errors rise at 14:03', 'The canary began at 14:02. A worker drain is scheduled, and all checkout Pods are Ready. Compare what users receive by revision before assuming which change caused the spike.', '# Read checkout alerts and the deployment timeline', 'Checkout bad requests: 4.2%\nCanary share: 20%\nDrain: scheduled, not started', [['Checkout', 'Errors above alert threshold', 'blocked'], ['Maintenance', 'Drain has not begun', 'idle']], [{ label: 'Compare errors by backend', to: 'compare' }, { label: 'Check if checkout needs more Pods', to: 'scale' }]),
      scale: state('The regression persists with compute headroom', 'CPU and replica availability look healthy. Compare request failures by backend so capacity and release regressions do not get conflated.', 'kubectl -n storefront get deploy checkout-stable checkout-canary\nkubectl -n storefront get hpa', 'Stable: 6/6 Ready\nCanary: 2/2 Ready\nCPU: 42% / 65%', [['Replicas', 'All Ready', 'healthy'], ['Customers', 'Still seeing errors', 'blocked']], [{ label: 'Compare errors by backend', to: 'compare' }]),
      compare: state('The failures concentrate on the canary', 'Stable has headroom and its error rate is within its objective. Send traffic to stable while preserving the canary Pods for investigation.', '# Group edge errors by backend for the same checkout path', 'Stable: 0.1% errors\nCanary: 20.6% errors\nStable capacity: checked for full traffic', [['Stable', 'Acceptable error rate', 'healthy'], ['Canary', 'High error rate', 'blocked']], [{ label: 'Reconcile the stable-only route', to: 'mitigated' }, { label: 'Investigate the canary before mitigating', to: 'delay' }]),
      delay: state('A trace gives a lead while traffic is still failing', 'The failing calls time out on inventory. Save a representative trace, then act on the traffic evidence to limit ongoing impact.', '# Sample a slow checkout v2 trace', 'checkout → inventory: deadline exceeded\nCheckout bad requests remain elevated', [['Cause', 'Dependency timeout under investigation', 'notice'], ['Customers', 'Mitigation pending', 'blocked']], [{ label: 'Reconcile the stable-only route', to: 'mitigated' }]),
      mitigated: state('Traffic recovers after the Git-backed route change', 'This team can reconcile a reviewed rollback commit quickly. Check fresh client outcomes as well as current route conditions. Keep the canary in place for diagnosis.', 'kubectl -n storefront describe httproute checkout\n# Read a fresh checkout SLI window', 'Stable/canary weights: 100/0\nLatest generation applied\nCheckout bad requests: 0.1%', [['Checkout', 'Recovered over the observed window', 'healthy'], ['Canary Pods', 'Available for investigation', 'idle']], [{ label: 'Assess the scheduled drain', to: 'budget' }]),
      budget: state('Stable has no voluntary disruption headroom', 'Stable now carries all traffic. Its PDB allows zero disruptions. Defer the drain and communicate when you will revisit it.', 'kubectl -n storefront get pdb checkout-stable', 'NAME              MIN AVAILABLE  ALLOWED DISRUPTIONS\ncheckout-stable   6              0', [['Customer traffic', 'Stable backend only', 'healthy'], ['Worker maintenance', 'Eviction budget exhausted', 'blocked']], [{ label: 'Defer drain and write the handoff', to: 'handoff' }]),
      handoff: state('Impact is mitigated and follow-up work has an owner', 'Record the symptom, timeline, rollback commit, and measured recovery. Assign the release team the timeout investigation and the platform team the drain reschedule.', '# Record the incident handoff', '14:03 checkout errors rose\n14:09 stable-only route verified; 0.1% bad requests\nRelease team: investigate inventory timeout\nPlatform team: reassess capacity and PDB before drain', [['Checkout', 'Verified healthy', 'healthy'], ['Follow-up', 'Owners and exit criteria recorded', 'healthy']]),
    } }],
  },
  example: {
    title: 'Write a handoff someone can act on',
    task: 'Name the affected path and release, give the observed time window, and link the source change and measured recovery. Include any operational work that’s still blocked.',
    command: '# Compare the same checkout route before and after mitigation\n14:03–14:08 → 4.2% bad requests\n14:09–14:19 → 0.1% bad requests',
    output: 'Stable-only route reconciled from the rollback commit\nDrain deferred until stable has eviction headroom',
    clues: [{ label: 'Separate cause and mitigation', text: 'The release cohort identifies where the errors concentrate. The exact reason for the timeout is still being investigated.' }, { label: 'State who acts next', text: 'Give the release and platform teams separate actions with evidence each can verify.' }],
  },
  takeaways: [{ title: 'Pick the smallest verified mitigation', description: 'Isolate a failing release while preserving evidence and checking the remaining capacity.' }, { title: 'Record how you know recovery happened', description: 'Use a fresh customer-facing window, a real request, and the state of the owning automation.' }],
  details: [
    { title: 'Measure impact where users experience it', description: 'Break down request outcomes by route and backend, then compare comparable windows. Use logs and traces to investigate once the blast radius is understood.', source: telemetry },
    { title: 'Verify traffic after a rollback', description: 'Check route status and observe the actual distribution and error rate. An accepted change can take time to show up in customer measurements.', source: routing },
    { title: 'Make the intended state durable', description: 'If an emergency process patches the live route first, reconcile the rollback in the versioned desired state through that process so automation does not reintroduce bad traffic.', source: gitops },
    { title: 'Revisit maintenance after stabilization', description: 'When a backend is carrying full traffic, confirm replacement capacity and the eviction budget before taking a worker out of service.', source: disruption },
  ],
  questions: [
    { prompt: 'A ready canary has a 20.6% error rate. Stable has capacity and a 0.1% error rate. Which action reduces impact fastest in this scenario?', choices: ['Raise the canary weight', 'Reconcile a stable-only route and verify requests', 'Start the worker drain'], correct: 1, explanation: 'Shifting traffic away from the failing backend reduces exposure while its Pods remain available for investigation.' },
    { prompt: 'The route change is applied. What evidence closes the mitigation step?', choices: ['The new client-facing window shows service recovered', 'The rollback commit exists', 'Some Pods have a newer age'], correct: 0, explanation: 'An applied change is an intermediate state. Customer outcomes demonstrate recovery.' },
  ],
  quizSubtitle: 'Choose a mitigation and decide what evidence is enough to hand off.',
})
