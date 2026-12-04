import { permissionsReading } from './permissions'
import { schedulingReading } from './scheduling'
import { statefulsetsReading } from './statefulsets'
import { deliveryReading } from './production/delivery'
import { securityReading } from './production/security'
import { gatewayReading } from './production/gateway'
import { observabilityReading } from './production/observability'
import { maintenanceReading } from './production/maintenance'
import { operatorsReading } from './production/operators'
import { incidentReading } from './production/incident'

export type LessonReading = {
  opening: { title: string; text: string }
  example: {
    title: string
    task: string
    command: string
    output: string
    clues: readonly { label: string; text: string }[]
  }
  details: readonly { title: string; text: string; source: { title: string; href: string } }[]
}

function doc(title: string, path: string) {
  return { title, href: `https://kubernetes.io/docs/${path}` }
}

export const lessonReading = {
  delivery: deliveryReading,
  security: securityReading,
  gateway: gatewayReading,
  observability: observabilityReading,
  maintenance: maintenanceReading,
  operators: operatorsReading,
  incident: incidentReading,
  permissions: permissionsReading,
  scheduling: schedulingReading,
  statefulsets: statefulsetsReading,
  architecture: {
    opening: {
      title: 'You ask Kubernetes to run a website',
      text: 'After you tell Kubernetes what you want, give it a moment to get there. The control plane records the request and decides where the work should run. Each worker node is a machine that runs the app. A cluster is the control plane and its workers working together.',
    },
    example: {
      title: 'Find out who is waiting on whom',
      task: 'The hello Deployment asks for two copies. Read the desired count, the available count, and the node column before changing anything. A cluster that answered both commands may still have an app waiting to start.',
      command: 'kubectl -n kubeplay-lab get deployment hello\nkubectl -n kubeplay-lab get pods -l app=hello -o wide',
      output: 'NAME    READY   UP-TO-DATE   AVAILABLE\nhello   1/2     2            1\n\nNAME          READY   STATUS    NODE\nhello-9f-a    1/1     Running   worker-a\nhello-9f-b    0/1     Pending   <none>',
      clues: [
        { label: 'The request reached the cluster', text: 'The Deployment exists and two Pods have been created. The controllers have started acting on the desired count.' },
        { label: 'The second Pod has no node', text: 'Check its scheduling Events with kubectl describe pod. If it already had a node, container startup and readiness would be the next places to look.' },
      ],
    },
    details: [
      { title: 'What keeps running when the API is unavailable?', text: 'A running container can keep serving existing traffic during a control-plane outage if its node and network still work. New scheduling decisions, reconciliation, and status updates depend on the API. Replicating API servers and maintaining an etcd quorum protect different parts of this path. With three etcd members, a majority of two is needed to commit writes.', source: doc('Highly available control-plane topologies', 'setup/production-environment/tools/kubeadm/ha-topology/') },
      { title: 'How controllers recover when a watch falls behind', text: 'A controller can list objects, then watch for changes from the list’s resourceVersion. If that version is no longer retained, the API can return 410 Gone. The client relists and starts a fresh watch. This is one reason a reconcile loop should converge from the state it sees, even when it cannot replay every individual event.', source: doc('Kubernetes API watches and resource versions', 'reference/using-api/api-concepts/') },
      { title: 'Why there can be multiple schedulers but one active leader', text: 'Replicas of components such as kube-scheduler can coordinate leader election through a Lease. A failed leader can be replaced by another replica. Nodes also use Lease objects for heartbeats. A node heartbeat and a control-plane leader lease serve different purposes.', source: doc('Kubernetes Leases', 'concepts/architecture/leases/') },
    ],
  },
  pods: {
    opening: {
      title: 'A container can start before it’s ready for traffic',
      text: 'Think of hello as a tiny web process. A container gives the process a place to run, and a Pod gives Kubernetes something to place on a worker. Once the process starts, Kubernetes can still wait for an HTTP check to pass before sending it traffic.',
    },
    example: {
      title: 'Read Running, Ready, and Restarts together',
      task: 'The Pod says Running, but the Service has stopped using it. Find the readiness result and inspect the last failed container instance if the restart count has gone up. Copy the real Pod name from the first command.',
      command: 'kubectl -n kubeplay-lab get pods -l app=hello\nkubectl -n kubeplay-lab describe pod POD_NAME\nkubectl -n kubeplay-lab logs POD_NAME -c web --previous',
      output: 'NAME         READY   STATUS    RESTARTS\nhello-9f-a   0/1     Running   2\n\nEvents: Readiness probe failed: HTTP probe returned 503',
      clues: [
        { label: 'Running describes the Pod phase', text: 'The process can be running while the app cannot accept traffic. The 0/1 count tells you this container is currently unready.' },
        { label: 'Two histories matter', text: 'Events describe what Kubernetes observed. Previous logs show what the earlier container wrote, if those logs are still available.' },
      ],
    },
    details: [
      { title: 'When initialization has to finish before the app starts', text: 'Regular init containers run in order and finish successfully before application containers start. Use them for setup that must happen first. A native sidecar is declared under initContainers with restartPolicy: Always, so it can remain running alongside the app. If a sidecar is configured with a startup probe, that probe can gate later initialization.', source: doc('Init containers and sidecar behavior', 'concepts/workloads/pods/sidecar-containers/') },
      { title: 'What happens between a delete and a stopped process', text: 'Kubernetes records a deletion timestamp and the kubelet begins graceful termination. A preStop hook, if configured for a graceful deletion, consumes time from the grace period before the stop signal is sent. Work with the app’s shutdown behavior so it can stop accepting new work and finish in-flight requests before the deadline.', source: doc('Pod termination flow', 'concepts/workloads/pods/pod-termination/') },
    ],
  },
  deployments: {
    opening: {
      title: 'Change a greeting without taking the site down',
      text: 'Suppose hello has two copies serving v1 and you want to ship v2. A Deployment records what each copy should run and how many should be available. It coordinates the handoff through separate ReplicaSets so you can look at the old and new versions independently.',
    },
    example: {
      title: 'Read the rollout while both versions exist',
      task: 'Change an environment value in the Pod template. While the rollout is in progress, compare the ReplicaSets. Then wait for rollout status and read the startup logs with Pod names attached.',
      command: "kubectl -n kubeplay-lab set env deployment/hello APP_MESSAGE='Hello from v2'\nkubectl -n kubeplay-lab get rs -l app=hello\nkubectl -n kubeplay-lab rollout status deployment/hello --timeout=120s\nkubectl -n kubeplay-lab logs -l app=hello -c web --prefix --tail=5",
      output: 'NAME             DESIRED   CURRENT   READY\nhello-6b56dddd    2         2         2\nhello-7f8fcc5c    1         1         0',
      clues: [
        { label: 'The desired counts can briefly add up to three', text: 'An extra Pod is allowed while the new template starts under maxSurge: 1. Availability is a different count from the number of Pods that exist.' },
        { label: 'Logs can include a terminating old Pod', text: 'Use the Pod prefix to identify which version emitted each greeting. Verify the app through its Service after the rollout reports success.' },
      ],
    },
    details: [
      { title: 'Read the revision alongside the generation', text: 'A Deployment revision refers to a history entry for its Pod template. metadata.generation changes as the desired object changes, including a replica count update. Compare it with status.observedGeneration before treating status as a report on your latest edit. A current report can still describe a rollout that is progressing.', source: doc('Deployment status and revision history', 'concepts/workloads/controllers/deployment/') },
      { title: 'What happens when automation owns the same field?', text: 'If an operator or GitOps controller keeps reconciling the image or replica count, a manual change can be overwritten. With Server-Side Apply, managedFields records who owns each field. A conflict tells you which manager owns the field you are trying to apply. Coordinate the desired change in the source that owns it.', source: doc('Field management and conflicts', 'reference/using-api/server-side-apply/') },
    ],
  },
  networking: {
    opening: {
      title: 'Give the app a name that outlives any one Pod',
      text: 'A client needs somewhere to send a request after hello gets a new Pod IP. A Service gives it a name and an address. Kubernetes keeps track of which Pods the Service should reach as those Pods start, become ready, or disappear.',
    },
    example: {
      title: 'Follow one failing request through three checks',
      task: 'Someone reported failed requests during a rollout. Check the Service address, the backends, and a request from the same client to see where traffic can go now.',
      command: 'kubectl -n kubeplay-lab get svc hello\nkubectl -n kubeplay-lab get endpointslice -l kubernetes.io/service-name=hello -o yaml\nkubectl -n kubeplay-lab exec pod/hello-preview -- wget -qO- http://hello/',
      output: 'Service port: 80/TCP\nEndpointSlice port: 8080\nPod A: ready=true\nPod B: ready=false, terminating=true\nClient response: Hello from v2',
      clues: [
        { label: 'DNS answers an address question', text: 'A resolved name tells you the client can find an address. It does not tell you whether any backend accepts the connection.' },
        { label: 'Check ports at both ends', text: 'The client uses port 80 on the Service. The app listens on 8080. Inspect the Service’s targetPort and its resolved endpoint port if the request still fails.' },
      ],
    },
    details: [
      { title: 'Why a terminating Pod still appears in an EndpointSlice', text: 'The endpoint can remain visible during shutdown. For a typical Service, terminating endpoints have ready=false, and serving can still indicate that the Pod can handle requests during draining. Read the conditions instead of counting IPs. Services configured with publishNotReadyAddresses are an exception to how ready is reported.', source: doc('EndpointSlice conditions', 'concepts/services-networking/endpoint-slices/#conditions') },
      { title: 'How a Service can work from one node and fail from another', text: 'With internalTrafficPolicy set to Local, internal clients normally use node-local endpoints. A client on a node that has none can see the Service behave as though it had no endpoints, even with ready Pods elsewhere. Check placement and the Service policy together when failures follow the client’s node.', source: doc('Service internal traffic policy', 'concepts/services-networking/service-traffic-policy/') },
    ],
  },
  storage: {
    opening: {
      title: 'Decide what should survive a restart',
      text: 'If hello writes a page, ask who needs to find that file tomorrow. A scratch file can live with a single Pod. A file that a replacement Pod should still serve belongs on storage it can mount again through a claim.',
    },
    example: {
      title: 'Follow a claim alongside the Pod that uses it',
      task: 'The hello-data Pod is Pending and its claim requests 1 GiB. Inspect both objects, then find the default StorageClass that determines when the volume is provisioned.',
      command: 'kubectl -n kubeplay-lab get pod hello-data -o wide\nkubectl -n kubeplay-lab describe pvc hello-data\nkubectl get storageclass',
      output: 'PVC hello-data: Pending\nEvent: waiting for first consumer to be created before binding\nStorageClass standard: WaitForFirstConsumer',
      clues: [
        { label: 'Pending can be part of the expected workflow', text: 'A class can defer volume binding until the scheduler knows where a consumer can run. Once the Pod can be placed, look for the claim becoming Bound.' },
        { label: 'Separate binding from mounting', text: 'A Bound claim already has a backing volume. If its Pod still cannot start, inspect the Pod Events for attachment, mount, or topology errors.' },
      ],
    },
    details: [
      { title: 'Why a PVC can stay Terminating after a delete', text: 'Kubernetes protects a claim while a Pod is using it. A protection finalizer can keep the claim visible until the reference is gone. Reclaim policy applies to the bound volume after the claim is removed. Inspect the consumers and finalizers before interpreting a stuck deletion as a storage-driver failure.', source: doc('Storage object in-use protection', 'concepts/storage/persistent-volumes/#storage-object-in-use-protection') },
      { title: 'How placement rules affect a persistent disk', text: 'A zonal disk or a local PV can have node affinity. With WaitForFirstConsumer the scheduler can consider those constraints together with the Pod’s needs. Set placement through selectors or affinity. Setting spec.nodeName directly bypasses the scheduler and can leave a claim waiting for its consumer to be scheduled.', source: doc('StorageClass volume binding modes', 'concepts/storage/storage-classes/#volume-binding-mode') },
    ],
  },
  reliability: {
    opening: {
      title: 'Help a slow app and a busy app in different ways',
      text: 'One hello Pod might be warming up, or every replica might be busy with a traffic spike. Those are different signals. Readiness controls whether a Pod should accept requests. Scaling changes how many copies can serve them.',
    },
    example: {
      title: 'Explain why three requested replicas still mean two available',
      task: 'For an app with an HPA named hello, check its recommendation, the Deployment’s available count, and whether the new Pod has a node. This separates a replica decision from the capacity needed to run it.',
      command: 'kubectl -n kubeplay-lab describe hpa hello\nkubectl -n kubeplay-lab get deploy hello\nkubectl -n kubeplay-lab get pods -l app=hello -o wide',
      output: 'HPA: desired replicas 3\nDeployment: 2/3 ready\nNew Pod: Pending, NODE <none>\nScheduling event: Insufficient cpu',
      clues: [
        { label: 'The autoscaler already made a decision', text: 'The desired count increased. Inspect requests, eligible nodes, and spare capacity before raising the HPA maximum.' },
        { label: 'Check what would actually accept traffic', text: 'An extra Pod needs a node and a passing readiness check before it can handle the normal Service load.' },
      ],
    },
    details: [
      { title: 'Why the HPA may recommend less than a simple ratio', text: 'Missing samples and newly started Pods can make a raw average misleading. The HPA makes conservative assumptions when metrics are missing and dampens some changes. A scale-down stabilization window can keep a higher recent recommendation in force after a short dip.', source: doc('HPA algorithm and stabilization', 'concepts/workloads/autoscaling/horizontal-pod-autoscale/#algorithm-details') },
      { title: 'Spread versus scheduling when a zone is full', text: 'A topology spread constraint can enforce a maximum skew with DoNotSchedule, or use ScheduleAnyway to prefer a more even placement. Strict placement can leave a replica Pending when a failure domain runs out of capacity. Test the trade-off with the same pod labels and node labels your service uses.', source: doc('Pod topology spread constraints', 'concepts/scheduling-eviction/topology-spread-constraints/') },
    ],
  },
  configuration: {
    opening: {
      title: 'Change the greeting without rebuilding the image',
      text: 'The same hello image can greet different teams. Put the greeting in a ConfigMap and give the app that value at startup or through a file. Keep credentials in a Secret so access to them can be managed separately.',
    },
    example: {
      title: 'Explain why two Pods show different greetings',
      task: 'Assume hello reads the hello-settings ConfigMap from the lab. A teammate changed it, and one replica was recreated. Check the current ConfigMap value and compare startup logs across the Pods. In this exercise the app reads the value from its environment at startup.',
      command: 'kubectl -n kubeplay-lab get configmap hello-settings -o yaml\nkubectl -n kubeplay-lab logs -l app=hello -c web --prefix --tail=5',
      output: 'Desired greeting: Hello, operators!\nOld Pod startup: Hello, team!\nNew Pod startup: Hello, operators!',
      clues: [
        { label: 'The ConfigMap and container have separate lifetimes', text: 'The running process keeps the environment it started with. A newly created Pod can pick up the changed value.' },
        { label: 'Choose the right update mechanism', text: 'Use a rollout for consistent startup settings. For a mounted directory, give the projection time to refresh and check whether the app actually rereads the file.' },
      ],
    },
    details: [
      { title: 'Version configuration alongside an image', text: 'A workload can reference a versioned, immutable ConfigMap. A configuration change creates a new object and a Pod template revision that points to it. Retain referenced versions for the rollback window. Rolling back a Deployment that points to a mutable ConfigMap cannot restore a previous value stored under the same name.', source: doc('Immutable ConfigMaps', 'concepts/configuration/configmap/#configmap-immutable') },
      { title: 'Treat workload creation as a route to Secret access', text: 'A user who can create Pods in a namespace can often mount or reference Secrets from that namespace. Review workload-creation privileges as well as access to Secret objects. Account for namespace boundaries, encryption at rest, and credential rotation as part of the same design.', source: doc('Practices for Kubernetes Secrets', 'concepts/security/secrets-good-practices/') },
    ],
  },
  jobs: {
    opening: {
      title: 'Let a smoke test finish',
      text: 'Hello should stay online, but a test that checks hello should make a request, report the result, and stop. A Job records successful runs. A CronJob starts Jobs on a schedule, such as a check every five minutes.',
    },
    example: {
      title: 'Find which attempt succeeded and which failed',
      task: 'The Job ran the request twice. Read individual Pod status and logs to find out whether the first attempt failed permanently or the second one recovered. Replace POD_NAME with the failed attempt’s name.',
      command: 'kubectl -n kubeplay-lab get job hello-smoke\nkubectl -n kubeplay-lab get pods -l job-name=hello-smoke\nkubectl -n kubeplay-lab logs POD_NAME',
      output: 'JOB           COMPLETIONS\nhello-smoke   1/1\n\nPOD                 STATUS\nhello-smoke-first   Error\nhello-smoke-next    Completed',
      clues: [
        { label: 'The Job and each attempt have separate outcomes', text: 'The first Pod can fail while the Job still meets its success target on a retry.' },
        { label: 'Use the failed Pod’s logs', text: 'A Job-level log command may choose a different Pod. For an investigation, read the specific attempt you want to understand.' },
      ],
    },
    details: [
      { title: 'Start ten pieces of work with only three running at a time', text: 'The completions count states how many results are needed. Parallelism states how much work the controller may run concurrently. An Indexed Job gives each piece an index so the program can map an attempt to one partition. The same index can appear in more than one attempt, so make writes safe to repeat.', source: doc('Indexed Job completion mode', 'concepts/workloads/controllers/job/#completion-mode') },
      { title: 'Use failure evidence to decide whether to spend a retry', text: 'A Job with restartPolicy: Never can use podFailurePolicy to match exit codes or conditions. FailJob can stop a run on a known permanent error. Ignore can exclude a matched disruption from the retry budget. The controller considers rules in order and uses the first match.', source: doc('Job Pod failure policy', 'concepts/workloads/controllers/job/#pod-failure-policy') },
    ],
  },
  troubleshooting: {
    opening: {
      title: 'Start with what the user tried and what happened',
      text: 'A report that “hello is down” gives you a symptom. Ask which request failed, where it came from, and when it last worked. Then check the cluster and namespace before reading the one resource closest to that symptom.',
    },
    example: {
      title: 'Compare an app-level check with the original failing request',
      task: 'The preview client cannot reach hello through its Service. Gather evidence from that client and from the backend itself before deciding which resource to change.',
      command: 'kubectl config current-context\nkubectl -n kubeplay-lab exec pod/hello-preview -- wget -qO- http://hello/\nkubectl -n kubeplay-lab exec deploy/hello -- wget -qO- http://127.0.0.1:8080/\nkubectl -n kubeplay-lab describe svc hello',
      output: 'Client through hello: connection refused\nDirect app check: Hello from v2\nService port: 80\nTargetPort: 9090/TCP',
      clues: [
        { label: 'The app can answer from its own Pod', text: 'The failure is somewhere on the client-to-Service-to-backend path. The two checks narrow the problem without restarting anything.' },
        { label: 'Retest the original path after correcting it', text: 'A local app check gives useful evidence. Recovery means the preview client can use the Service name again.' },
      ],
    },
    details: [
      { title: 'What to do when the image has no shell', text: 'A minimal production image may omit tools like sh or curl. Where policy and authorization allow it, an ephemeral debugging container can provide tools in the running Pod. The ability to attach one is controlled separately through the pods/ephemeralcontainers subresource. Check the workload’s security restrictions before choosing a debugging image.', source: doc('Debug with ephemeral containers', 'tasks/debug/debug-application/debug-running-pod/#ephemeral-container') },
      { title: 'Use Events as clues and retain longer-lived evidence separately', text: 'Kubernetes Events are temporary. A missing Event can mean it aged out, and a repeated Event can summarize several failures. Capture the relevant logs, Events, timestamps, and rollout revision while investigating, then use your team’s monitoring and logging history to reconstruct older incidents.', source: doc('Kubernetes Event API', 'reference/kubernetes-api/cluster-resources/event-v1/') },
    ],
  },
} satisfies Record<string, LessonReading>
