import { reference, state } from './compose'
import type { LessonContent, Tone } from '../types'

type Result = {
  action: string
  title: string
  explanation: string
  command: string
  output: string
  yaml?: string
}

type Challenge = {
  title: string
  diagram: string
  symptom: string
  command: string
  output: string
  detour: Result
  diagnosis: Result
  resolution: Result
  mechanism: { title: string; text: string; source: ReturnType<typeof reference> }
}

export function challengeLab(challenge: Challenge): LessonContent['lab'] {
  const { title, diagram, symptom, command, output, detour, diagnosis, resolution } = challenge
  const inspect = { label: diagnosis.action, to: 'diagnosis' }
  const result = ({ title, explanation, command, output, yaml }: Result, label: string, tone: Tone, actions?: Parameters<typeof state>[5]) => ({
    ...state(title, explanation, command, output, [[label, title, tone]], actions),
    yaml,
  })
  return {
    title,
    diagram,
    prompt: 'Choose what to inspect, then verify the outcome. You can replay the other path.',
    experiments: [{ title: 'Production challenge', frames: {
      start: state('Read the first signal', symptom, command, output, [['Current incident', diagram, 'notice']], [inspect, { label: detour.action, to: 'detour' }]),
      detour: result(detour, 'Still investigating', 'notice', [inspect]),
      diagnosis: result(diagnosis, 'Evidence found', 'notice', [{ label: resolution.action, to: 'resolution' }]),
      resolution: result(resolution, 'Outcome', 'healthy'),
    } }],
  }
}

const doc = (title: string, path: string) => reference(title, `https://kubernetes.io/docs/${path}`)

export const challenges = {
  architecture: {
    title: 'Find the control-plane boundary',
    diagram: 'API server → scheduler → kubelet',
    symptom: 'An existing request succeeds, but a new Pod has stayed Pending for several minutes. Find out which handoff stalled.',
    command: 'kubectl get --raw=/readyz\nkubectl -n storefront get pods -o wide',
    output: 'ok\nhello-old   Running   worker-a\nhello-new   Pending   <none>',
    detour: { action: 'Inspect the serving container logs', title: 'The serving container is healthy', explanation: 'The running Pod is serving. The new Pod has no assigned node or container logs to read.', command: 'kubectl -n storefront logs hello-old', output: 'GET / 200\nGET / 200' },
    diagnosis: { action: 'Read scheduling events', title: 'The scheduler considered the Pod', explanation: 'FailedScheduling shows the scheduler tried to place the Pod. No eligible worker satisfies the memory request.', command: 'kubectl -n storefront describe pod hello-new', output: 'PodScheduled: False\nFailedScheduling: 0/3 nodes are available: 3 Insufficient memory' },
    resolution: { action: 'Bring eligible capacity online', title: 'Scheduling and startup resume', explanation: 'One suitable worker joined the pool. Verify the assignment and the separate Ready transition.', command: 'kubectl -n storefront get pod hello-new -o wide', output: 'hello-new   1/1   Running   worker-d' },
    mechanism: { title: 'Separate API readiness from component progress', text: 'The API server readiness endpoint describes whether that server is ready to accept requests. A Pending object persisted by the API still depends on scheduler progress, eligible capacity, and later kubelet actions.', source: doc('API server health endpoints', 'reference/using-api/health-checks/') },
  },
  pods: {
    title: 'Stop a startup restart loop',
    diagram: 'Startup probe → liveness → readiness',
    symptom: 'A new version needs 55 seconds to initialize, but its restart count keeps increasing.',
    command: 'kubectl -n storefront describe pod hello-new',
    output: 'Ready: False\nRestart Count: 7\nWarning Unhealthy: Liveness probe failed\nNormal Killing: Container failed liveness probe',
    detour: { action: 'Increase the readiness threshold', title: 'The kubelet still restarts the container', explanation: 'Readiness affects traffic eligibility. The event that precedes each restart is the liveness failure.', command: 'kubectl -n storefront get pod hello-new', output: 'READY 0/1   STATUS Running   RESTARTS 8' },
    diagnosis: { action: 'Read previous logs and the liveness timing', title: 'Startup is slower than the liveness allowance', explanation: 'The previous instance was killed during initialization. Use a startup probe to keep the normal checks gated while initialization completes.', command: 'kubectl -n storefront logs hello-new --previous', output: 'Loading catalog into memory\nInitialization still in progress at 30 seconds' },
    resolution: { action: 'Apply a startup probe and observe the roll', title: 'The container finishes initialization', explanation: 'The startup probe now has time to pass. Readiness can then assess whether the initialized container should take requests.', command: 'kubectl -n storefront rollout status deployment/hello', output: 'deployment "hello" successfully rolled out\nNew Pod Ready   Restarts: 0', yaml: '# Container spec\nstartupProbe:\n  httpGet: {path: /started, port: 8080}\n  periodSeconds: 5\n  failureThreshold: 18' },
    mechanism: { title: 'Use different checks for different recovery actions', text: 'A configured startup probe gates liveness and readiness until it succeeds. Once startup completes, use readiness for traffic eligibility and liveness for failures a restart can recover from.', source: doc('Liveness, readiness, and startup probes', 'concepts/workloads/pods/probes/') },
  },
  deployments: {
    title: 'Decide when to roll back',
    diagram: 'Deployment → ReplicaSets → available Pods',
    symptom: 'A rollout crossed its progress deadline. Users still reach the previous revision. Inspect the stalled revision before deciding to wait or roll back.',
    command: 'kubectl -n storefront describe deployment hello',
    output: 'Progressing: False (ProgressDeadlineExceeded)\nOld replicas available: 3\nUpdated replicas: 1, available: 0',
    detour: { action: 'Wait for an automatic rollback', title: 'The deployment still reports stalled', explanation: 'The progress deadline reports failure. The Deployment controller does not automatically roll back on that condition.', command: 'kubectl -n storefront rollout status deployment/hello --timeout=10s', output: 'error: deployment "hello" exceeded its progress deadline' },
    diagnosis: { action: 'Read Events on the new replica', title: 'The new image cannot be pulled', explanation: 'The new tag is missing from the registry. The old replicas are preserving availability under the rollout settings.', command: 'kubectl -n storefront describe pod hello-v2-xq9', output: 'ErrImagePull: manifest unknown\nBack-off pulling image registry.example/hello:2026-12-04' },
    resolution: { action: 'Revert the image in the owning source', title: 'The previous image serves again', explanation: 'This app is managed in Git. Revert the image there, wait for reconciliation, then check the observed generation and the Service response.', command: 'kubectl -n storefront rollout status deployment/hello', output: 'Successfully rolled out\nService check: 200 OK', yaml: '# Deployment spec.template.spec\ncontainers:\n- name: web\n  image: registry.example/hello:2026-12-03' },
    mechanism: { title: 'Treat the progress deadline as a signal', text: 'ProgressDeadlineExceeded describes a stalled rollout. Deployment availability depends on rollout settings, readiness, and minReadySeconds. Choose an explicit recovery action through whichever system manages the Pod template.', source: doc('Deployment failed and progressing conditions', 'concepts/workloads/controllers/deployment/#failed-deployment') },
  },
  networking: {
    title: 'Trace a Service port mismatch',
    diagram: 'DNS → Service port → EndpointSlice port',
    symptom: 'The checkout Service resolves and Pods are Ready, yet clients cannot connect to its Service port.',
    command: 'kubectl -n storefront get svc checkout\nkubectl -n storefront get pods -l app=checkout',
    output: 'checkout   ClusterIP   10.96.24.7   80/TCP\ncheckout-a   1/1   Running',
    detour: { action: 'Investigate DNS resolution', title: 'The client already gets an address', explanation: 'DNS returns the expected ClusterIP. Follow the forwarding path beyond name resolution.', command: 'kubectl -n storefront exec pod/probe -- nslookup checkout', output: 'Name: checkout.storefront.svc.cluster.local\nAddress: 10.96.24.7' },
    diagnosis: { action: 'Compare the endpoint port with the listener', title: 'Traffic is forwarded to the wrong port', explanation: 'The readiness check calls the actual listener on 8080. The Service targetPort maps client traffic to 8081.', command: 'kubectl -n storefront get endpointslice -l kubernetes.io/service-name=checkout -o yaml', output: 'ports: [{port: 8081, protocol: TCP}]\nendpoints: ready=true\nApplication startup log: listening on :8080' },
    resolution: { action: 'Fix the Service mapping and retest', title: 'The original client reaches checkout', explanation: 'Recheck the EndpointSlice and repeat the request from the same source.', command: 'kubectl -n storefront exec pod/probe -- wget -qO- http://checkout/', output: 'Hello from checkout', yaml: '# Service spec.ports\n- port: 80\n  targetPort: 8080' },
    mechanism: { title: 'Follow generated EndpointSlices', text: 'Inspect the Service selector, EndpointSlice conditions, and endpoint ports. A named targetPort can map a single Service port to different numeric ports on different Pod revisions.', source: doc('Service port definitions', 'concepts/services-networking/service/#defining-a-service') },
  },
  storage: {
    title: 'Unblock a topology-aware volume',
    diagram: 'Pod scheduling constraints ↔ StorageClass ↔ zone',
    symptom: 'A new PVC and its consumer are Pending. The StorageClass delays binding until placement can be considered.',
    command: 'kubectl get storageclass zonal\nkubectl -n data get pvc records',
    output: 'zonal   WaitForFirstConsumer\nrecords   Pending',
    detour: { action: 'Recheck only the PVC', title: 'The claim is waiting for its first consumer', explanation: 'This is expected while the scheduler cannot find a suitable worker. Read the consumer’s Events and the storage topology together.', command: 'kubectl -n data describe pvc records', output: 'WaitForFirstConsumer: waiting for first consumer to be created before binding' },
    diagnosis: { action: 'Compare topology with the Pod constraints', title: 'The Pod requests the wrong zone', explanation: 'The class allows provisioning in zone-a. The Pod selects zone-b, so there is no feasible placement for both resources.', command: 'kubectl -n data describe pod records-0\nkubectl get storageclass zonal -o yaml', output: 'FailedScheduling: no feasible nodes\nallowedTopologies: zone-a\nPod nodeSelector: zone-b' },
    resolution: { action: 'Schedule in the supported zone', title: 'The volume binds and the Pod mounts it', explanation: 'The allowed zone has capacity and meets this workload’s placement needs. Confirm the bound volume’s topology and that the app can read it.', command: 'kubectl -n data get pvc records\nkubectl -n data get pod records-0 -o wide', output: 'records   Bound\nrecords-0   1/1 Running   worker-a', yaml: '# Pod spec\nnodeSelector:\n  topology.kubernetes.io/zone: zone-a' },
    mechanism: { title: 'Let the scheduler coordinate delayed binding', text: 'WaitForFirstConsumer lets provisioning consider the Pod’s constraints. Directly setting spec.nodeName bypasses the scheduler and can leave the PVC Pending. Use a scheduler-visible constraint when targeting a node.', source: doc('StorageClass volume binding modes', 'concepts/storage/storage-classes/#volume-binding-mode') },
  },
  reliability: {
    title: 'Check whether scaling can preserve availability',
    diagram: 'HPA → desired replicas → scheduler → Ready endpoints',
    symptom: 'Checkout traffic rises. The HPA asks for six replicas, but only three are Ready and users see rising latency.',
    command: 'kubectl -n storefront get hpa,deploy',
    output: 'HPA CPU: 88% / 60%\nDeployment: 3/6 Ready',
    detour: { action: 'Raise maxReplicas immediately', title: 'More headroom in the HPA does not place Pods', explanation: 'Several Pods already exist and cannot schedule. A higher ceiling would still require capacity.', command: 'kubectl -n storefront get pods -l app=checkout', output: '3 Ready\n3 Pending' },
    diagnosis: { action: 'Inspect the pending replicas', title: 'The scheduler is short of resources', explanation: 'Check CPU requests and capacity in the eligible node pool. An autoscaler’s desired replicas are distinct from healthy serving endpoints.', command: 'kubectl -n storefront describe pod checkout-new', output: 'FailedScheduling: 0/3 nodes are available: 3 Insufficient cpu' },
    resolution: { action: 'Add eligible capacity and verify traffic', title: 'Requested replicas become usable', explanation: 'New workers can fit the requested workloads. Verify readiness and client latency before declaring recovery.', command: 'kubectl -n storefront rollout status deployment/checkout', output: '6/6 Ready\nClient p95 returned to baseline' },
    mechanism: { title: 'Trace each scaling controller’s output', text: 'HPA updates the workload scale target. The scheduler places the resulting Pods. Node autoscaling, when installed, can provision eligible capacity for unschedulable Pods within its configured constraints.', source: doc('Kubernetes node autoscaling', 'concepts/cluster-administration/node-autoscaling/') },
  },
  configuration: {
    title: 'Roll out a ConfigMap without mixed settings',
    diagram: 'ConfigMap update → Pod configuration → app readiness',
    symptom: 'A timeout value changed. Two Pods still report the old value and one newly created Pod reports the new one.',
    command: 'kubectl -n storefront get configmap hello-config -o yaml',
    output: 'data:\n  TIMEOUT_MS: "150"\nApp diagnostic: hello-a=25, hello-b=25, hello-c=150',
    detour: { action: 'Wait for the Pods to refresh environment variables', title: 'Older processes keep their startup value', explanation: 'Environment variables populated from a ConfigMap are set at container start. Waiting does not restart the Pods.', command: '# Read diagnostics after several minutes', output: 'hello-a=25, hello-b=25, hello-c=150' },
    diagnosis: { action: 'Check how the app gets its value', title: 'The app reads a startup environment variable', explanation: 'The Pod has an envFrom reference. The same name can refer to different values over the lifetime of different Pods.', command: 'kubectl -n storefront get deploy hello -o yaml', output: 'envFrom:\n- configMapRef: {name: hello-config}' },
    resolution: { action: 'Roll out a versioned ConfigMap reference', title: 'All replicas use the intended value', explanation: 'Create the new versioned object, then change the Deployment template to reference it. Keep the previous ConfigMap available until rollback is no longer needed.', command: 'kubectl -n storefront rollout status deployment/hello', output: '3/3 Ready\nApp diagnostic: every replica reports 150 ms', yaml: '# Container spec\nenvFrom:\n- configMapRef:\n    name: hello-config-v2' },
    mechanism: { title: 'Know how each configuration mode refreshes', text: 'Environment variables need replacement Pods to pick up updated values. ConfigMap volumes usually update eventually, while a subPath mount does not receive those updates. Applications using files still need a reload strategy.', source: doc('ConfigMaps and update behavior', 'concepts/configuration/configmap/#using-configmaps-as-files-from-a-pod') },
  },
  jobs: {
    title: 'Make a scheduled export safe to retry',
    diagram: 'CronJob → Job → Pod → external result',
    symptom: 'A daily export produced two entries for the same date. Check whether the repeated work came from Job scheduling or a Pod retry.',
    command: 'kubectl -n reports get jobs,pods -l app=daily-export',
    output: 'One Job\nPod A: Failed\nPod B: Succeeded\nExternal system: two entries for 2026-12-04',
    detour: { action: 'Set CronJob concurrencyPolicy to Forbid', title: 'One Job can still retry its work', explanation: 'Forbid guards overlapping Jobs from this CronJob. Here the duplicate came from two attempts in the same Job.', command: 'kubectl -n reports describe job daily-export-29183040', output: 'Created Pod A\nCreated Pod B after failure' },
    diagnosis: { action: 'Read the failed attempt’s logs', title: 'The first attempt committed before it failed', explanation: 'The export was accepted before the process exited. The retry ran the same operation again without a stable key.', command: 'kubectl -n reports logs daily-export-29183040-a', output: 'Export accepted\nClient timed out recording result locally\nExit code: 1' },
    resolution: { action: 'Replay with the same business-level idempotency key', title: 'Both attempts resolve to one export', explanation: 'Use a stable key for the intended date and customer, with atomic deduplication in the target system.', command: '# Run the export twice in staging with key 2026-12-04:storefront', output: 'First attempt: created export-183\nSecond attempt: reused export-183' },
    mechanism: { title: 'Design batch work for repeated execution', text: 'CronJobs may create two Jobs or none for a schedule. A single Job can also start replacement Pods. Use stable identities and repeatable writes where the workload has external side effects.', source: doc('CronJob limitations and idempotent Jobs', 'concepts/workloads/controllers/cron-jobs/#cronjob-limitations') },
  },
  troubleshooting: {
    title: 'Diagnose a container killed for memory',
    diagram: 'Restart count → last termination → memory evidence',
    symptom: 'A reporting Pod runs now but restarts whenever it processes the largest file.',
    command: 'kubectl -n reports get pod export-8vf2',
    output: 'export-8vf2   1/1   Running   4 restarts',
    detour: { action: 'Look only at the current memory sample', title: 'The latest sample misses the failure peak', explanation: 'Current usage is low after restart. Read the termination reason and historical memory from the same time window.', command: 'kubectl -n reports top pod export-8vf2', output: 'MEMORY: 48Mi' },
    diagnosis: { action: 'Check the last termination and historical memory', title: 'File parsing hit the container memory limit', explanation: 'The Pod status says OOMKilled. Historical usage climbed to the configured limit during parsing. Compare with node pressure and other containers to confirm scope.', command: 'kubectl -n reports describe pod export-8vf2\nkubectl -n reports logs export-8vf2 --previous', output: 'Last State: Terminated (OOMKilled)\nMemory limit: 256Mi\nHistorical container memory approached 256Mi during large-file parsing' },
    resolution: { action: 'Test streaming parsing against the same file', title: 'The original workload finishes without a restart', explanation: 'Peak memory stays below the limit and the output matches. Recheck the same request after deploying the tested change.', command: '# Replay the original file in staging and compare the result', output: 'Peak memory: 112Mi\nRestarts during run: 0\nOutput verified' },
    mechanism: { title: 'Separate container OOM from node-pressure eviction', text: 'Inspect the last container state and Pod-level reason separately. A terminated container may restart in the same Pod. An evicted Pod is terminated and its controller may create a replacement.', source: doc('Kubelet node-pressure eviction', 'concepts/scheduling-eviction/node-pressure-eviction/') },
  },
  permissions: {
    title: 'Grant one service account one read permission',
    diagram: 'ServiceAccount → RoleBinding → Role → API request',
    symptom: 'A reporter in storefront needs to read one ConfigMap in reports. The API replies Forbidden.',
    command: 'kubectl auth can-i get configmap/export-settings -n reports --as=system:serviceaccount:storefront:reporter',
    output: 'no',
    detour: { action: 'Check the administrator’s own permission', title: 'The administrator can read it', explanation: 'Your identity has different access. Repeat checks for the workload identity using authorized impersonation, or from the workload with its normal credentials.', command: 'kubectl auth can-i get configmap/export-settings -n reports', output: 'yes (current user)' },
    diagnosis: { action: 'Check bindings in the object’s namespace', title: 'No matching binding exists in reports', explanation: 'A RoleBinding can refer to a ServiceAccount in another namespace. Its permissions apply in the binding’s namespace.', command: 'kubectl -n reports get rolebinding', output: 'No binding for storefront:reporter' },
    resolution: { action: 'Bind a named-resource Role and check both outcomes', title: 'The required read works and neighboring reads are denied', explanation: 'Create the role in reports and bind it there to storefront:reporter. Verify both the authorized read and a read outside the rule.', command: 'kubectl auth can-i get configmap/export-settings -n reports --as=system:serviceaccount:storefront:reporter\nkubectl auth can-i get configmap/other -n reports --as=system:serviceaccount:storefront:reporter', output: 'yes\nno', yaml: '# Role rules in reports\n- apiGroups: [""]\n  resources: ["configmaps"]\n  resourceNames: ["export-settings"]\n  verbs: ["get"]' },
    mechanism: { title: 'Check what resourceNames can scope', text: 'For list and watch, a resourceNames-restricted rule needs a matching metadata.name field selector in the request. Create and deletecollection cannot be restricted by resource name this way.', source: doc('RBAC resource names', 'reference/access-authn-authz/rbac/#referring-to-resources') },
  },
  scheduling: {
    title: 'Fix a rollout blocked by zone spread',
    diagram: 'ReplicaSet → topology spread constraint → scheduler',
    symptom: 'Two zones each have one Ready checkout replica. A third replica is Pending. Its strict spread policy needs a third eligible zone.',
    command: 'kubectl -n storefront describe pod checkout-new',
    output: 'FailedScheduling: node(s) did not match pod topology spread constraints\nmaxSkew: 1, minDomains: 3, whenUnsatisfiable: DoNotSchedule',
    detour: { action: 'Check whether the existing workers have free CPU', title: 'Free CPU alone cannot satisfy the spread rule', explanation: 'The two eligible domains each contain one matching Pod. With fewer than three domains, the global minimum is zero, and adding another to either domain would exceed the skew.', command: 'kubectl top nodes', output: 'worker-a: 28% CPU\nworker-b: 32% CPU' },
    diagnosis: { action: 'Compare eligible node labels and zones', title: 'The third zone has no eligible worker', explanation: 'Inspect node affinity, taints, zone labels, and the spread policy. In this case there are only two workers in the target pool.', command: 'kubectl get nodes -L topology.kubernetes.io/zone,nodepool', output: 'worker-a   zone-a   apps\nworker-b   zone-b   apps' },
    resolution: { action: 'Add an eligible worker in the third zone', title: 'The scheduler can keep the skew within bounds', explanation: 'The scheduler places the next matching Pod in the empty third zone. Check the distribution before declaring the rollout healthy.', command: 'kubectl -n storefront get pods -l app=checkout -o wide', output: 'checkout-a   1/1   worker-a\ncheckout-b   1/1   worker-b\ncheckout-c   1/1   worker-c (zone-c)' },
    mechanism: { title: 'Work out the global minimum before changing a spread rule', text: 'Under DoNotSchedule, when eligible domains are fewer than minDomains, the global minimum is zero. Otherwise it is the smallest matching Pod count in an eligible domain. Node inclusion policies determine which domains enter that calculation.', source: doc('Pod topology spread constraints', 'concepts/scheduling-eviction/topology-spread-constraints/') },
  },
  statefulsets: {
    title: 'Recover an ordered rollout that will not advance',
    diagram: 'StatefulSet → highest updated ordinal → readiness → next ordinal',
    symptom: 'An OrderedReady StatefulSet is updating from the highest ordinal. The updated cache-2 never becomes Ready and cache-0 and cache-1 remain on the previous revision.',
    command: 'kubectl -n data get statefulset cache\nkubectl -n data get pods -l app=cache',
    output: 'cache: 2/3 Ready\ncache-0: v1 Ready\ncache-1: v1 Ready\ncache-2: v2 Unready',
    detour: { action: 'Wait for the rollout to continue', title: 'The StatefulSet is still waiting on cache-2', explanation: 'The ordered rollout waits for the updated Pod to be Running and Ready before continuing to the next lower ordinal.', command: 'kubectl -n data rollout status statefulset/cache --timeout=10s', output: 'Waiting for 1 pods to be ready' },
    diagnosis: { action: 'Inspect cache-2 and revert the bad template', title: 'The template is reverted and the broken Pod remains', explanation: 'This StatefulSet is using the default ordered behavior. Reverting the template may leave the controller waiting on the unhealthy Pod it already tried to create.', command: 'kubectl -n data describe pod cache-2\n# Revert the template in Git and wait for reconciliation', output: 'cache-2: Readiness probe failed\nStatefulSet template: v1\ncache-2 template: v2' },
    resolution: { action: 'Replace the failed ordinal after data safety checks', title: 'cache-2 returns on the reverted template', explanation: 'Check cluster membership, backups, and workload-specific safety first. In this rehearsal only the failed Pod is recreated. Its existing PVC is retained and remounted.', command: 'kubectl -n data delete pod cache-2\nkubectl -n data rollout status statefulset/cache', output: 'cache-2: v1 Ready, original PVC mounted\nStatefulSet: 3/3 Ready' },
    mechanism: { title: 'Understand the forced rollback edge case', text: 'With OrderedReady and a template that never becomes Ready, the controller can keep waiting even after you revert the template. The StatefulSet documentation describes deleting failed Pods already attempted with the bad configuration once you verify recovery safety.', source: doc('StatefulSet forced rollback', 'concepts/workloads/controllers/statefulset/#forced-rollback') },
  },
} satisfies Record<string, Challenge>
