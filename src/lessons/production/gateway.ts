import { productionLesson, reference, state } from './compose'

const weights = reference('Gateway API traffic splitting', 'https://gateway-api.sigs.k8s.io/guides/user-guides/traffic-splitting/')
const grant = reference('Gateway API ReferenceGrant', 'https://gateway-api.sigs.k8s.io/reference/api-types/referencegrant/')
const routing = reference('Kubernetes Gateway API', 'https://kubernetes.io/docs/concepts/services-networking/gateway/')

export const [gateway, gatewayReading] = productionLesson({
  title: 'Gateway API & Traffic',
  icon: 'network',
  heading: 'Send the right',
  emphasis: 'traffic.',
  intro: 'Ship hello v2 to a small share of requests, take it out of rotation, and trace why a route can be accepted while its backend is unresolved.',
  minutes: 19,
  opening: { title: 'Let some visitors try the new version', text: 'The stable version of hello serves visitors through one Service. You start the new version behind a second Service and give it a small share of incoming requests. If that version fails, you can send traffic back to stable while keeping the new Pods around for investigation.' },
  terms: [
    { title: 'Gateway', description: 'A listener for incoming traffic, backed by an implementation associated with its GatewayClass.', icon: 'network' },
    { title: 'HTTPRoute', description: 'Rules that match HTTP requests and forward them to one or more backends.', icon: 'target' },
    { title: 'ReferenceGrant', description: 'Permission granted by the owner of a target namespace for certain cross-namespace references.', icon: 'lock' },
  ],
  connection: 'Request → Gateway listener → matching HTTPRoute rule → Service → ready endpoint. Read each boundary before editing the next one.',
  lab: {
    title: 'Shift a release and debug its route',
    prompt: 'Check what the controller has accepted, then test which version responds.',
    diagram: 'Gateway → HTTPRoute → stable and canary Services',
    experiments: [
      { title: 'Move 5% of requests to v2', frames: {
        start: state('Stable handles the live traffic', 'Both Services have ready endpoints. Change only the HTTPRoute so the new version receives a small share.', 'kubectl -n storefront get httproute hello -o yaml', 'backendRefs:\n- name: hello-stable\n  port: 80\n  weight: 100\n- name: hello-canary\n  port: 80\n  weight: 0', [['Stable', 'Weight 100', 'healthy'], ['Canary', 'Weight 0', 'idle']], [{ label: 'Apply the 95/5 route', to: 'sample' }]),
        sample: state('The sample exposes a canary error', 'Relative weights describe a distribution across requests. Measure the error rate by backend so the stable majority can’t hide a failing canary.', 'kubectl -n storefront apply -f hello-traffic-95-5.yaml\n# Read gateway HTTP metrics grouped by backend', 'Sample of 2,000 requests\nstable: 1,894 requests, 2 errors\ncanary: 106 requests, 18 errors', [['Stable', '0.1% errors', 'healthy'], ['Canary', '17.0% errors', 'blocked']], [{ label: 'Return traffic to stable', to: 'rolledBack' }, { label: 'Check Pod readiness first', to: 'pods' }]),
        pods: state('Readiness missed this failure', 'The canary passes its readiness probe. A real low-volume application request still fails, so use the traffic results to make the release decision.', 'kubectl -n storefront get deploy hello-canary', 'NAME           READY   AVAILABLE\nhello-canary   2/2     2', [['Canary', 'Ready with high user errors', 'notice']], [{ label: 'Return traffic to stable', to: 'rolledBack' }]),
        rolledBack: state('The canary still exists for diagnosis', 'At weight zero the canary receives no traffic from this rule. Check live request outcomes after the Gateway controller applies the change.', 'kubectl -n storefront apply -f hello-traffic-stable.yaml\n# Read a fresh gateway metrics window', 'Current route generation accepted\nStable requests resumed at full share\nCanary requests from this rule: 0', [['Stable', 'Handles all traffic from this rule', 'healthy'], ['Canary', 'Pods remain available for investigation', 'idle']]),
      } },
      { title: 'Find the missing cross-namespace permission', frames: {
        start: state('The route attaches but reports a broken reference', 'The Gateway listener already permits routes from storefront. The HTTPRoute now points to a Service in apps, a separate permission boundary.', 'kubectl -n storefront describe httproute hello', 'Parent: edge/public\nAccepted:     True\nResolvedRefs: False (RefNotPermitted)', [['Route attachment', 'Accepted', 'healthy'], ['Backend reference', 'RefNotPermitted', 'blocked']], [{ label: 'As the apps owner, grant the reference', to: 'recheck' }]),
        recheck: state('The target namespace permits the reference', 'The apps owner grants HTTPRoutes from storefront permission to reference the named Service. Inspect status for the correct parent and verify with a request.', 'kubectl -n apps apply -f allow-storefront-hello.yaml\nkubectl -n storefront describe httproute hello', 'Parent: edge/public\nAccepted:     True\nResolvedRefs: True\nTest request: 200 OK', [['ReferenceGrant', 'Applies in apps', 'healthy'], ['Client', '200 OK', 'healthy']]),
      } },
    ],
  },
  example: {
    title: 'Read the exact fields you are changing',
    task: 'Use these snippets in the matching HTTPRoute rule and ReferenceGrant. The latter is needed only if the Service is in another namespace.',
    command: '# HTTPRoute spec.rules[0]\nbackendRefs:\n- {name: hello-stable, port: 80, weight: 95}\n- {name: hello-canary, port: 80, weight: 5}\n\n# ReferenceGrant in apps, spec\nfrom:\n- {group: gateway.networking.k8s.io, kind: HTTPRoute, namespace: storefront}\nto:\n- {group: "", kind: Service, name: hello}',
    output: 'Canary share: 5 / (95 + 5)\nGrant scope: storefront HTTPRoutes → apps Service hello',
    clues: [{ label: 'A Service port', text: 'The backend port matches the Service port. Kubernetes maps it onward to the targetPort.' }, { label: 'A status scope', text: 'Inspect status.parents for the Gateway you actually use. When shown, compare each condition’s observedGeneration to the route’s metadata.generation.' }],
  },
  takeaways: [
    { title: 'Separate attachment and forwarding', description: 'Start with Accepted, then ResolvedRefs, ready endpoints, and a request that exercises the actual hostname and path.' },
    { title: 'Verify after changing weights', description: 'Check cohort-level error and latency metrics after the controller applies the update.' },
  ],
  details: [
    { title: 'How weights apply', description: 'The share of a backend is its weight divided by the sum of all backend weights in that rule. Use enough traffic to see a sample converge and consult your implementation’s behavior for protocol and connection reuse.', source: weights },
    { title: 'Which namespace grants access?', description: 'For an HTTPRoute to attach to a Gateway in another namespace, the listener controls allowedRoutes. For an HTTPRoute to reference a Service in another namespace, place the ReferenceGrant in the Service namespace.', source: grant },
    { title: 'What has to be installed?', description: 'Gateway API uses custom resources and a compatible controller. Check the features reported by your implementation before relying on optional behavior.', source: routing },
  ],
  questions: [
    { prompt: 'The rule has weights 9 and 1. What fraction targets the second backend?', choices: ['1%', '10%', 'Exactly every tenth request'], correct: 1, explanation: 'The second weight is one out of ten. Individual requests may arrive in any order.' },
    { prompt: 'A route is Accepted, but ResolvedRefs is False with RefNotPermitted for a Service in apps. Where is the grant?', choices: ['In the Service namespace apps', 'In the HTTPRoute namespace', 'Inside the GatewayClass'], correct: 0, explanation: 'The namespace that owns the referenced Service grants access.' },
  ],
  quizSubtitle: 'Read traffic weights and separate route attachment from backend access.',
})
