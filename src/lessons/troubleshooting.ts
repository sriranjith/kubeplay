import { panel, tile } from './fixtures'
import type { LessonContent } from './types'

const docs = 'https://kubernetes.io/docs/tasks/debug/debug-application/debug-running-pod/'
const services = 'https://kubernetes.io/docs/tasks/debug/debug-application/debug-service/'
const cli = 'kubectl --context kind-kubeplay -n kubeplay-lab'
const crash = panel('hello Pod', tile('Container web', 'CrashLoopBackOff · restarts increasing', 'blocked'))
const pending = panel('hello Pod', tile('Scheduling', 'Pending · no node assigned', 'notice'))

export const troubleshooting: LessonContent = {
  title: 'Troubleshooting',
  icon: 'target',
  heading: 'Find the cause.',
  emphasis: 'Verify the fix.',
  intro: 'Treat each hello incident like a short on-call exercise. Choose the next command, follow the evidence, and prove that the app works again.',
  minutes: 17,
  level: 'Intermediate',
  basics: {
    title: 'Start with the evidence closest to the symptom',
    terms: [
      { title: 'get and describe', icon: 'book', description: 'Use get to see what exists and its status. Use describe for details such as conditions, container states, and recent Events.' },
      { title: 'logs and --previous', icon: 'terminal', description: 'Use logs for an application process. After a crash, --previous lets you inspect the previous container instance if its logs still exist.' },
      { title: 'Test as a client', icon: 'network', description: 'A Pod can be Running while users cannot connect. Test the actual request path and narrow down DNS, Service, backend, and application issues.' },
    ],
    connection: 'The guided practice diagnosed an image pull failure with Pod Events. Here, start with a different symptom in each incident and decide which evidence would distinguish the likely causes.',
  },
  lab: {
    title: 'The incident lab',
    prompt: 'Pick a diagnostic step before changing the workload. The output tells you what to check next.',
    diagram: 'Incident evidence',
    experiments: [
      {
        title: 'Pod is Pending',
        frames: {
          start: {
            title: 'The third replica has no node yet',
            explanation: 'You scaled hello to three copies. Two are ready. In get pods -o wide, the third is Pending and its node is empty. Decide what would explain why the scheduler has not placed it.',
            command: `${cli} get pods -l app=hello -o wide`,
            output: 'hello-new · 0/1 · Pending · NODE <none>',
            panels: [pending, panel('Service', tile('Ready backends', '2 responding', 'healthy'))],
            actions: [{ label: 'Inspect Pod events', to: 'events' }, { label: 'Look for app logs', to: 'logs' }],
          },
          logs: {
            title: 'There is no application process to inspect',
            explanation: 'No node has been assigned, so no container is running. The scheduler’s Events are more useful than web logs for this symptom.',
            command: `${cli} logs pod/hello-new -c web`,
            output: 'No container logs · Pod has not been scheduled',
            panels: [pending, panel('Application', tile('web', 'Not started', 'notice'))],
            actions: [{ label: 'Inspect Pod events', to: 'events' }],
          },
          events: {
            title: 'The scheduler reports insufficient CPU',
            explanation: 'The Pod’s CPU request cannot fit on an eligible node. Check requests and available capacity. More replicas would not fix a lack of room. In this example, the request is correct and the cluster needs more capacity.',
            command: `${cli} describe pod hello-new`,
            output: 'Warning FailedScheduling · 0/1 nodes are available: 1 Insufficient cpu',
            panels: [pending, panel('Scheduler event', tile('CPU', 'Request cannot fit on the eligible node', 'blocked'))],
            actions: [{ label: 'Make eligible capacity available', to: 'fixed' }],
          },
          fixed: {
            title: 'The third Pod is ready and serving',
            explanation: 'Once an eligible node can satisfy the request, the scheduler can place the Pod. Confirm that the Pod becomes ready and that the Service gains a ready backend.',
            command: `${cli} get pods -l app=hello -o wide
${cli} get endpointslice -l kubernetes.io/service-name=hello`,
            output: 'hello-new · Running · 1/1 ready · new backend present',
            panels: [panel('Workload', tile('Deployment hello', '3/3 ready', 'healthy')), panel('Service', tile('Ready backends', '3', 'healthy'))],
          },
        },
      },
      {
        title: 'Container keeps crashing',
        frames: {
          start: {
            title: 'The new process starts and then exits',
            explanation: 'The Pod is assigned to a node and the restart count keeps climbing. You need the error from the last failed process, even if the current container is waiting to restart.',
            command: `${cli} get pods -l app=hello`,
            output: 'hello-new · CrashLoopBackOff · 4 restarts',
            panels: [crash, panel('Rolling release', tile('Old version', 'Still serving', 'healthy'))],
            actions: [{ label: 'Read previous container logs', to: 'previous' }, { label: 'Delete the crashing Pod', to: 'replace' }],
          },
          replace: {
            title: 'A replacement repeats the same crash',
            explanation: 'The ReplicaSet creates a replacement from the same faulty template. Deleting this Pod changes its identity, but keeps the launch configuration. Check the last failed process before trying another restart.',
            output: 'Replacement UID · same template · new crash loop',
            panels: [panel('Replacement', tile('Container web', 'Same startup error', 'blocked'))],
            actions: [{ label: 'Read previous container logs', to: 'previous' }],
          },
          previous: {
            title: 'The app reports an invalid port value',
            explanation: 'The last container exited because the new template used a nonnumeric HTTP_PORT. Fix the template, or roll back to restore the last working release while you prepare the correction.',
            command: `${cli} logs pod/HELLO_CRASHING_POD -c web --previous`,
            output: 'startup failed: HTTP_PORT must be a number (received "eighty")',
            panels: [crash, panel('Application error', tile('HTTP_PORT', 'Invalid: eighty', 'blocked'))],
            actions: [{ label: 'Correct the value and verify rollout', to: 'fixed' }],
          },
          fixed: {
            title: 'The replacement starts successfully',
            explanation: 'This example image reads HTTP_PORT, so correcting it creates Pods that can start again. Verify rollout status, readiness, and a request from the preview client. Commit the matching source change for a Git-managed release.',
            command: `${cli} set env deployment/hello HTTP_PORT=8080
${cli} rollout status deployment/hello
${cli} exec pod/hello-preview -- wget -qO- http://hello/`,
            output: 'Rollout complete · HTTP 200 · Hello from v2',
            panels: [panel('Workload', tile('Deployment hello', 'New release available', 'healthy')), panel('Client test', tile('GET http://hello/', '200 OK', 'healthy'))],
          },
        },
      },
      {
        title: 'Service won’t respond',
        frames: {
          start: {
            title: 'The Pods are ready, but the request fails',
            explanation: 'The preview client resolves hello and cannot connect. All web Pods say Ready. Compare the port the app listens on with the port the Service sends traffic to.',
            command: `${cli} exec pod/hello-preview -- nslookup hello
${cli} get pods -l app=hello`,
            output: 'hello resolves to ClusterIP 10.96.42.17 · web Pods Ready · HTTP connection failed',
            panels: [panel('Client', tile('DNS', 'Resolves', 'healthy'), tile('HTTP', 'Connection failed', 'blocked')), panel('Workload', tile('hello', '2/2 Pods Ready', 'healthy'))],
            actions: [{ label: 'Compare Service and backend ports', to: 'ports' }, { label: 'Scale the Deployment', to: 'scale' }],
          },
          scale: {
            title: 'More Pods did not fix routing',
            explanation: 'The new replica becomes ready, but the same Service configuration still routes to a port where the app is not listening. Check the path from the Service to an individual backend.',
            output: '3/3 Pods Ready · request through the Service still fails',
            panels: [panel('Workload', tile('hello', '3/3 Pods Ready', 'healthy')), panel('Client', tile('HTTP', 'Connection still fails', 'blocked'))],
            actions: [{ label: 'Compare Service and backend ports', to: 'ports' }],
          },
          ports: {
            title: 'The Service targets the wrong port',
            explanation: 'The app answers on 8080, but the Service targets 9090. Readiness checks talk directly to the Pod’s configured probe port, so they can pass even when the Service is misconfigured.',
            command: `${cli} describe svc hello
${cli} get endpointslice -l kubernetes.io/service-name=hello`,
            output: 'Service port 80 → targetPort 9090 · app listens on 8080',
            panels: [panel('Traffic path', tile('Service hello', 'Backend port: 9090', 'blocked'), tile('App container', 'Listening on 8080', 'healthy'))],
            actions: [{ label: 'Restore the Service manifest and retest', to: 'fixed' }],
          },
          fixed: {
            title: 'The original client request works again',
            explanation: 'The guided service.yaml targets the named port http, which the hello container declares as 8080. Reapplying that manifest corrects the Service. Repeat the request that exposed the failure to verify recovery.',
            command: `${cli} apply -f service.yaml
${cli} exec pod/hello-preview -- wget -qO- http://hello/`,
            output: 'Updated Service · HTTP 200 · Hello from v2',
            panels: [panel('Traffic path', tile('Service hello', 'port 80 → http:8080', 'healthy'), tile('Preview client', 'GET http://hello/ succeeds', 'healthy'))],
          },
        },
      },
    ],
  },
  recap: {
    title: 'A useful order when something fails',
    takeaways: [
      { title: 'No node assigned', description: 'Check the scheduling Events first. Look for requests, node selectors, taints, or volume constraints.' },
      { title: 'Assigned but failing to start', description: 'Read Events for image or configuration errors. If the process ran and crashed, read the previous logs.' },
      { title: 'Ready but unreachable', description: 'Check DNS, Service ports and selectors, EndpointSlices, and network policy. Test from an actual client when possible.' },
    ],
    details: [
      { title: 'Start with a short, repeatable triage', description: 'Identify the affected resources and namespace. Compare desired and actual state, then narrow your evidence to one Pod or one request. Replace POD_NAME with a name from get pods.', code: `${cli} get deploy,pods,svc
${cli} describe pod POD_NAME
${cli} logs pod/POD_NAME -c web --previous
${cli} get events --sort-by=.metadata.creationTimestamp`, source: { title: 'Debug Kubernetes workloads', href: docs } },
      { title: 'Follow the Service path one hop at a time', description: 'Check that the name resolves and that the Service has ready endpoints. Then compare the configured port to the app’s listening port and test from inside the cluster. A healthy rollout alone does not prove that a user request works.', source: { title: 'Debug Kubernetes Services', href: services } },
    ],
  },
  questions: [
    { prompt: 'A Pod is Pending and has no node. What is usually the best first evidence?', choices: ['The previous container log', 'Scheduling Events in describe pod', 'The Service DNS result'], correct: 1, explanation: 'A Pod that has no node has not started. Scheduler Events can explain why no eligible node can host it.' },
    { prompt: 'A container ran and crashed repeatedly. Which command shows the previous instance output?', choices: ['kubectl logs --previous', 'kubectl get nodes', 'kubectl rollout history'], correct: 0, explanation: 'Use logs --previous when the last container instance is gone but its logs are still available.' },
    { prompt: 'Pods are Ready, DNS resolves, and the Service sends to 9090 while the app listens on 8080. What should you fix?', choices: ['The replica count', 'The readiness probe to use 9090', 'The Service targetPort'], correct: 2, explanation: 'The Service must send traffic to the backend’s listening port. This can be wrong even when readiness probes pass.' },
    { prompt: 'What is the strongest final check after fixing a Service issue?', choices: ['A successful request from the affected client path', 'A new Pod UID', 'A higher revision number'], correct: 0, explanation: 'Repeat the request users could not make. A completed rollout or a new Pod does not by itself prove the path is working.' },
  ],
  quizSubtitle: 'Pick evidence by symptom and verify recovery from the client’s point of view.',
  docs,
  docsLabel: 'Debug Kubernetes Pods',
  note: 'These are simulated incidents. The crash case assumes a variant of hello that reads HTTP_PORT. Use commands with the resource names from your own cluster.',
}
