import { panel, tile } from './fixtures'
import type { LessonContent } from './types'

const docs = 'https://kubernetes.io/docs/concepts/services-networking/service/'
const policies = 'https://kubernetes.io/docs/concepts/services-networking/network-policies/'
const address = panel('Stable entry point', tile('web Service', 'ClusterIP 10.96.0.50 · port 80', 'healthy'), tile('Service name', 'web.apps.svc.cluster.local'))
const backend = (id: string, ip: string) => tile(`web-${id}`, `${ip}:8080 · Ready`, 'healthy')
const appLabel = (label: string) => panel('Pod labels', tile('web-a', label, 'healthy'), tile('web-b', label, 'healthy'))
const noEndpoints = panel('EndpointSlices', tile('Matching backends', '0 ready endpoints', 'blocked'))
const policyClients = (allowed = false) => panel('Connections to api:8080', tile('frontend · role=frontend', allowed ? 'Connection allowed' : 'Connection blocked', allowed ? 'healthy' : 'blocked'), tile('debug · role=debug', 'Connection blocked', 'blocked'))

export const networking: LessonContent = {
  title: 'Services & Networking',
  icon: 'network',
  heading: 'Follow a',
  emphasis: 'request.',
  intro: 'Pods and their IP addresses can change. Learn how a stable Service name finds ready backends, how traffic gets into the cluster, and where NetworkPolicy fits.',
  minutes: 17,
  level: 'Intermediate',
  basics: {
    title: 'From name to container',
    terms: [
      { title: 'Pod network', icon: 'cube', description: 'Each Pod has its own network identity. Containers inside one Pod share localhost. Other Pods use IP networking.' },
      { title: 'Service', icon: 'network', description: 'For a typical ClusterIP Service, Kubernetes gives clients a stable virtual IP and DNS name for a changing set of backends.' },
      { title: 'EndpointSlice', icon: 'layers', description: 'Tracks backend addresses, ports, and conditions. For a selector-based Service, Kubernetes updates those entries from matching Pods.' },
    ],
    connection: 'A Deployment keeps the Pods available. A Service gives clients a steady place to send requests as those Pods come and go.',
  },
  lab: {
    title: 'The traffic lab',
    prompt: 'Trace a request, diagnose an empty Service, and decide which client should reach an API.',
    diagram: 'Traffic path',
    experiments: [
      {
        title: 'Follow a request',
        frames: {
          start: {
            title: 'Send to the Service name',
            explanation: 'A client in the apps namespace asks for web on port 80. The Service sets targetPort: 8080. Predict which port the app actually receives the connection on.',
            output: 'client → http://web:80',
            panels: [address, panel('Ready backends · targetPort 8080', backend('a', '10.244.1.8'), backend('b', '10.244.2.9'))],
            actions: [{ label: 'Send the request', to: 'reply' }],
          },
          reply: {
            title: 'Port 80 connects to port 8080',
            explanation: 'Cluster DNS resolves the name to the Service IP. The cluster’s Service data plane routes this connection to web-a on port 8080. EndpointSlices describe the backends. They are API objects, so packets never pass through them.',
            output: 'web:80 → 10.244.1.8:8080 · HTTP 200',
            panels: [address, panel('Example backend selected', tile('web-a', '10.244.1.8:8080 · HTTP 200', 'healthy'), backend('b', '10.244.2.9'))],
            actions: [{ label: 'Replace web-a and send again', to: 'replace' }],
          },
          replace: {
            title: 'New backend, same Service address',
            explanation: 'web-a was removed and a replacement became ready at another IP. Kubernetes updates the backend list. New connections can use the updated backends while clients keep using the original name and Service port.',
            output: 'web:80 → 10.244.1.12:8080 · HTTP 200',
            panels: [address, panel('Updated backends', backend('c', '10.244.1.12'), backend('b', '10.244.2.9'))],
          },
        },
      },
      {
        title: 'Fix missing backends',
        frames: {
          start: {
            title: 'DNS works, but the app is unreachable',
            explanation: 'Both Pods are ready, yet the Service has no backends. Compare the Service selector with the Pod labels before choosing a fix.',
            output: 'DNS resolves · EndpointSlices have no matching endpoints',
            panels: [panel('Service selector', tile('web', 'app=frontend', 'notice')), appLabel('app=web'), noEndpoints],
            actions: [{ label: 'Inspect the selector', to: 'inspect' }],
          },
          inspect: {
            title: 'The labels disagree',
            explanation: 'The Service selects app=frontend, but the Pods are labeled app=web. Changing the exposed port leaves that mismatch in place.',
            output: 'Selector app=frontend ≠ Pod labels app=web',
            panels: [panel('Service selector', tile('web', 'app=frontend', 'blocked')), appLabel('app=web'), noEndpoints],
            actions: [{ label: 'Change selector to app=web', to: 'fix' }, { label: 'Try a different Service port', to: 'port' }],
          },
          fix: {
            title: 'The Service found its Pods',
            explanation: 'The Service selector now matches the ready Pods. Kubernetes updates the EndpointSlices, so the Service can route to those backends again.',
            output: 'kubectl get endpointslices -l kubernetes.io/service-name=web → endpoints present',
            panels: [panel('Service selector', tile('web', 'app=web', 'healthy')), panel('EndpointSlices', backend('a', '10.244.1.8'), backend('b', '10.244.2.9'))],
          },
          port: {
            title: 'The backend list is still empty',
            explanation: 'The Service port is the client-facing port. It does not decide which Pods match the selector. Put the port back and fix the selector.',
            output: 'Service port now 8081 · 0 ready endpoints',
            panels: [panel('Service selector', tile('web:8081', 'app=frontend', 'blocked')), appLabel('app=web'), noEndpoints],
            actions: [{ label: 'Restore port 80 and fix the selector', to: 'fix' }],
          },
        },
      },
      {
        title: 'Allow one client',
        frames: {
          start: {
            title: 'Both clients can reach the API',
            explanation: 'In this example, no policy isolates the API Pods, and the network plugin supports NetworkPolicy. Try adding default-deny ingress before opening a narrow exception.',
            output: 'frontend → allowed · debug → allowed',
            panels: [panel('API Pods', tile('api', 'No ingress isolation')), panel('Connections to api:8080', tile('frontend · role=frontend', 'Connection allowed', 'healthy'), tile('debug · role=debug', 'Connection allowed', 'healthy'))],
            actions: [{ label: 'Add default-deny ingress', to: 'deny' }],
          },
          deny: {
            title: 'The Service still exists, but both clients are blocked',
            explanation: 'The policy isolates ingress for the selected Pods. A Service provides an address. It does not grant network access to those Pods.',
            output: 'frontend → blocked · debug → blocked',
            panels: [panel('API Pods', tile('api', 'Ingress isolated', 'notice')), policyClients()],
            actions: [{ label: 'Allow frontend on TCP 8080', to: 'allow' }],
          },
          allow: {
            title: 'Only the labeled frontend can connect',
            explanation: 'Allow rules from matching policies are additive. A same-namespace selector for role=frontend allows that client on TCP 8080. If the frontend were also isolated for egress, its egress rules would have to allow the connection too.',
            output: 'frontend → allowed · debug → blocked',
            panels: [panel('API Pods', tile('api', 'Allow role=frontend · TCP 8080', 'healthy')), policyClients(true)],
          },
        },
      },
    ],
  },
  recap: {
    title: 'Choose the right networking object',
    takeaways: [
      { title: 'Expose a Service', description: 'Use ClusterIP for internal access, NodePort for a port on each node, or LoadBalancer with a supported external load balancer implementation.' },
      { title: 'Route external HTTP traffic', description: 'An Ingress or Gateway API route can direct requests by host or path to a Service when a compatible controller is installed.' },
      { title: 'Restrict who can connect', description: 'Use NetworkPolicy with a compatible network plugin to restrict selected Pods’ ingress or egress. It works at the network and transport layers.' },
    ],
    details: [
      { title: 'Read a Service manifest and troubleshoot it', description: 'port is what clients use. targetPort is the destination port on the backend. A named targetPort can point to a named container port. For a selector-based Service with no traffic, check the selector, Pod readiness, and EndpointSlices before debugging the app port.', code: `apiVersion: v1
kind: Service
metadata:
  name: web
spec:
  selector:
    app: web
  ports:
    - port: 80
      targetPort: 8080`, source: { title: 'Kubernetes Service guide', href: docs } },
      { title: 'Understand DNS, headless Services, and ExternalName', description: 'Within a namespace you can normally use the short Service name. For another namespace, use name.namespace or the full DNS name with your cluster’s configured domain. A headless Service sets clusterIP: None and DNS can return individual backend addresses. ExternalName instead maps the Service name to an external DNS name through a CNAME.', source: { title: 'Kubernetes DNS for Services and Pods', href: 'https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/' } },
      { title: 'Choose Gateway API or Ingress for HTTP routing', description: 'With Gateway API, a Gateway declares entry points and an HTTPRoute describes rules and backend Services. Ingress covers common HTTP and HTTPS routing and requires its own controller. Check which features your implementation supports before relying on cross-namespace references, TLS, or other route types.', source: { title: 'Kubernetes Gateway API overview', href: 'https://kubernetes.io/docs/concepts/services-networking/gateway/' } },
      { title: 'Read the boundaries of NetworkPolicy', description: 'Ingress and egress isolation are separate. A connection must be allowed by both sides if both sides are isolated. Default-deny egress can also block DNS until you allow it. Use network policies for IP and port controls. Authentication and HTTP-level access rules belong elsewhere.', source: { title: 'Kubernetes NetworkPolicy guide', href: policies } },
    ],
  },
  questions: [
    { prompt: 'A Pod is replaced and gets a new IP. What should another app keep calling?', choices: ['The old Pod IP', 'The Service name', 'The old container ID'], correct: 1, hint: 'Which address was unchanged in the traffic lab?', explanation: 'The Service name identifies the stable entry point while EndpointSlices track changes to the backends.' },
    { prompt: 'A Service uses port: 80 and targetPort: 8080. Where does its app listen?', choices: ['8080', '80', 'An arbitrary NodePort'], correct: 0, hint: 'The target is the backend, while clients connect to the Service port.', explanation: 'Clients use port 80. The Service forwards to port 8080 on an eligible backend.' },
    { prompt: 'The Pods are ready but a selector-based Service has zero backends. What do you compare first?', choices: ['The CPU limit and CPU request', 'The node names and Service name', 'The Service selector and Pod labels'], correct: 2, hint: 'The Service finds its Pods using a label query.', explanation: 'A selector mismatch can leave the Service with no backends even while the Pods are healthy.' },
    { prompt: 'What must the cluster have for NetworkPolicy rules to affect traffic?', choices: ['An external load balancer', 'A network plugin that enforces NetworkPolicy', 'A StatefulSet'], correct: 1, hint: 'Kubernetes stores the rules. The network has to enforce them.', explanation: 'A NetworkPolicy object alone has no effect if the cluster’s network implementation does not enforce it.' },
  ],
  quizSubtitle: 'Check how requests find backends and how access is controlled.',
  docs,
  docsLabel: 'Kubernetes Services',
  note: 'Names, IPs, and routing decisions are examples. The lab shows which objects are involved in each request.',
}
