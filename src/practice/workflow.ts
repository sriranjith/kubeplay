const cluster = 'kubectl --context kind-kubeplay'
const lab = cluster + ' -n kubeplay-lab'
const clusterArgs = ['--context', 'kind-kubeplay']
const labArgs = [...clusterArgs, '-n', 'kubeplay-lab']

export type PracticeStep = {
  title: string
  task: string
  commands: readonly (readonly string[])[]
  expectedFailure?: number
  output: string
  before: string
  after: string
  why: string
  diagnose: string
}

export type PracticeStage = {
  id: string
  title: string
  goal: string
  lesson: string
  manifest?: string
  docs: { title: string; href: string }
  steps: readonly PracticeStep[]
}

export const practiceStages: readonly PracticeStage[] = [
  {
    id: 'connect',
    title: 'Connect to a cluster',
    goal: 'Start where day-to-day Kubernetes work starts: confirm where your commands will go before creating anything.',
    lesson: 'architecture',
    manifest: 'namespace.yaml',
    docs: { title: 'kubectl command reference', href: 'https://kubernetes.io/docs/reference/kubectl/' },
    steps: [
      {
        title: 'Verify the target',
        task: 'Check that kubectl knows the practice context and that the cluster has a ready node. In a terminal, a context selects the cluster and credentials.',
        commands: [
          ['config', 'get-contexts', 'kind-kubeplay'],
          [...clusterArgs, 'get', 'nodes'],
        ],
        output: `CURRENT   NAME            CLUSTER
*         kind-kubeplay   kind-kubeplay

NAME                     STATUS   ROLES
kubeplay-control-plane   Ready    control-plane`,
        before: 'You have a local practice cluster and have yet to check the connection.',
        after: 'The API server answered, and the local node reports Ready.',
        why: 'kubectl talks to the API server. The Ready condition describes the node’s health as seen by Kubernetes. The single local node can also run Pods.',
        diagnose: 'If the context is missing, create the practice cluster using the setup instructions. If the connection fails, check that your local container runtime and kind cluster are running.',
      },
      {
        title: 'Create a workspace',
        task: 'Create the kubeplay-lab namespace, then ask Kubernetes to list the Pods inside it.',
        commands: [
          [...clusterArgs, 'apply', '-f', 'namespace.yaml'],
          [...labArgs, 'get', 'pods'],
        ],
        output: 'namespace/kubeplay-lab created\nNo resources found in kubeplay-lab namespace.',
        before: 'The cluster is ready. The project has no namespace yet.',
        after: 'kubeplay-lab exists and contains no Pods.',
        why: 'A namespace groups resources such as Pods, Deployments, Services, and claims. Every workload command in this project targets both the practice context and this namespace.',
        diagnose: 'If an existing namespace from an earlier run already contains resources, inspect them first. For a clean run, use a fresh practice cluster.',
      },
    ],
  },
  {
    id: 'pods',
    title: 'Start and inspect a Pod',
    goal: 'Run a tiny HTTP app, watch it start, and verify it from inside its container.',
    lesson: 'pods',
    manifest: 'pod.yaml',
    docs: { title: 'Debug running Pods', href: 'https://kubernetes.io/docs/tasks/debug/debug-application/debug-running-pod/' },
    steps: [
      {
        title: 'Submit the Pod manifest',
        task: 'Apply pod.yaml and inspect the Pod. In this example snapshot, the container is still starting.',
        commands: [
          [...labArgs, 'apply', '-f', 'pod.yaml'],
          [...labArgs, 'get', 'pods'],
        ],
        output: `pod/hello-preview created
NAME            READY   STATUS              RESTARTS
hello-preview   0/1     ContainerCreating   0`,
        before: 'The namespace is empty.',
        after: 'The Pod object exists. Its container has not passed readiness yet.',
        why: 'The scheduler assigns the Pod to a node. Its kubelet and container runtime then prepare the container, mount any declared volumes, and start the process. STATUS is a helpful kubectl display column. ContainerCreating is a waiting reason, while the Pod phase here is usually Pending.',
        diagnose: `Run ${lab} describe pod hello-preview and read Events. Look for image pull errors or scheduling problems if startup does not progress.`,
      },
      {
        title: 'Verify the app is serving',
        task: 'Wait for the Pod to become Ready, read the app’s startup log, and make a real HTTP request from inside that container.',
        commands: [
          [...labArgs, 'wait', '--for=condition=Ready', 'pod/hello-preview', '--timeout=120s'],
          [...labArgs, 'logs', 'pod/hello-preview'],
          [...labArgs, 'exec', 'pod/hello-preview', '--', 'wget', '-qO-', 'http://127.0.0.1:8080/'],
        ],
        output: 'pod/hello-preview condition met\nServing the preview on port 8080\nHello from the preview Pod',
        before: 'The Pod exists. Startup or the readiness check may still be in progress.',
        after: 'The readiness check passed and the app returned its greeting over HTTP.',
        why: 'The manifest asks the kubelet to check GET /. The exec command runs wget inside the container, so 127.0.0.1 reaches that Pod’s own network.',
        diagnose: 'If readiness times out, inspect Events for probe failures and read the container logs. If the container restarts, try logs --previous to inspect the last instance.',
      },
    ],
  },
  {
    id: 'deployments',
    title: 'Deploy and release v2',
    goal: 'Move from a preview Pod to a managed workload. Watch a replica update before considering the release complete.',
    lesson: 'deployments',
    manifest: 'deployment.yaml',
    docs: { title: 'Update a Deployment', href: 'https://kubernetes.io/docs/tasks/run-application/update-deployment-rolling/' },
    steps: [
      {
        title: 'Deploy two v1 replicas',
        task: 'Apply the Deployment and wait for the rollout. Inspect the Deployment, ReplicaSet, and Pods together.',
        commands: [
          [...labArgs, 'apply', '-f', 'deployment.yaml'],
          [...labArgs, 'rollout', 'status', 'deployment/hello', '--timeout=120s'],
          [...labArgs, 'get', 'deploy,rs,pods', '-l', 'app=hello'],
        ],
        output: `deployment.apps/hello created
deployment "hello" successfully rolled out

NAME                    READY   UP-TO-DATE   AVAILABLE
deployment.apps/hello   2/2     2            2

NAME                               DESIRED   CURRENT   READY
replicaset.apps/hello-66d8d5f5cc    2         2         2

NAME                           READY   STATUS
pod/hello-66d8d5f5cc-km2qg      1/1     Running
pod/hello-66d8d5f5cc-xc8n4      1/1     Running`,
        before: 'Only the standalone hello-preview Pod is serving.',
        after: 'The hello Deployment owns a ReplicaSet with two ready v1 Pods.',
        why: 'The template labels match the Deployment selector. The ReplicaSet creates Pods for the desired count. The hello-preview Pod has a separate label, so the app selector ignores it.',
        diagnose: 'If ready replicas remain below the desired count, get the Pods and describe one that is not ready. Check its Events and app logs before submitting another change.',
      },
      {
        title: 'Change what the app serves',
        task: 'Change APP_MESSAGE in the Pod template. The preview shows the rollout while the v2 Pods are being created.',
        commands: [
          [...labArgs, 'set', 'env', 'deployment/hello', 'APP_MESSAGE=Hello from v2'],
          [...labArgs, 'get', 'rs', '-l', 'app=hello'],
        ],
        output: `deployment.apps/hello env updated
NAME               DESIRED   CURRENT   READY
hello-66d8d5f5cc    2         2         2
hello-7f6ddd4c99    1         1         0`,
        before: 'Two v1 replicas are ready.',
        after: 'A new ReplicaSet can start one extra Pod while both v1 replicas stay ready.',
        why: 'Changing a template environment value triggers a rollout. maxSurge: 1 permits one extra replica and maxUnavailable: 0 keeps the existing available capacity during the update.',
        diagnose: 'A fast cluster may finish before you run get. Use rollout status and check the ReplicaSets to confirm the update instead of relying on seeing this exact intermediate state.',
      },
      {
        title: 'Confirm the release',
        task: 'Wait for v2 and check the startup logs across the Deployment’s Pods. Look for the new greeting.',
        commands: [
          [...labArgs, 'rollout', 'status', 'deployment/hello', '--timeout=120s'],
          [...labArgs, 'logs', '-l', 'app=hello', '-c', 'web', '--prefix', '--tail=5'],
        ],
        output: 'deployment "hello" successfully rolled out\n[pod/hello-7f6ddd4c99-cn5bm/web] Serving: Hello from v2\n[pod/hello-7f6ddd4c99-m8rtq/web] Serving: Hello from v2',
        before: 'The v2 rollout is progressing alongside older replicas.',
        after: 'Two v2 replicas are available. Kubernetes has scaled the v1 ReplicaSet down.',
        why: 'Rollout status tells you whether the new template is fully deployed. Pods from v1 can still be terminating, so logs selected by label may include both versions briefly. The prefixes tell you which Pod printed each greeting. Teams often make the template change in version control and deploy through CI.',
        diagnose: 'If rollout status times out, read the newest Pods’ Events for pull or readiness errors. A timeout in this command does not undo the release.',
      },
    ],
  },
  {
    id: 'networking',
    title: 'Reach the app by name',
    goal: 'Use a Service to address the managed v2 replicas, then verify a real request from inside the cluster.',
    lesson: 'networking',
    manifest: 'service.yaml',
    docs: { title: 'Kubernetes Services', href: 'https://kubernetes.io/docs/concepts/services-networking/service/' },
    steps: [
      {
        title: 'Create a Service and inspect its backends',
        task: 'Apply service.yaml and compare the Service address with the Pod addresses in the EndpointSlice.',
        commands: [
          [...labArgs, 'apply', '-f', 'service.yaml'],
          [...labArgs, 'get', 'svc', 'hello'],
          [...labArgs, 'get', 'endpointslice', '-l', 'kubernetes.io/service-name=hello', '-o', 'jsonpath={range .items[*].endpoints[*]}{.addresses[0]}{" ready="}{.conditions.ready}{"\\n"}{end}'],
        ],
        output: `service/hello created
NAME    TYPE        CLUSTER-IP    PORT(S)
hello   ClusterIP   10.96.42.17   80/TCP

10.244.0.7 ready=true
10.244.0.8 ready=true`,
        before: 'Two v2 Pods are ready, with their own IP addresses.',
        after: 'The hello Service has a stable cluster address and two backend endpoints.',
        why: 'The selector app=hello selects the managed Pods. EndpointSlices can briefly include terminating Pods; check ready=true to identify the backends serving normal traffic. Clients use Service port 80, and the named target port http maps to 8080 in the Pod template.',
        diagnose: 'EndpointSlices are reconciled asynchronously, so recheck if they are initially empty. Compare the Service selector with kubectl get pods --show-labels, and check whether matching Pods are Ready.',
      },
      {
        title: 'Call the Service from another Pod',
        task: 'Use the preview Pod as a client and send an HTTP request to the hello Service name.',
        commands: [
          [...labArgs, 'exec', 'pod/hello-preview', '--', 'wget', '-qO-', 'http://hello/'],
        ],
        output: 'Hello from v2',
        before: 'The Service has ready backends. You have not tested traffic from a client.',
        after: 'The client resolved hello in the same namespace and received a v2 response.',
        why: 'Kubernetes DNS finds the Service and the cluster network routes the connection to a ready backend. A successful request checks more than a list of Pods in Running state.',
        diagnose: 'If the short name does not resolve, check the client’s namespace and use hello.kubeplay-lab if needed. If it resolves but fails, check EndpointSlices, targetPort, and any applicable network policies.',
      },
    ],
  },
  {
    id: 'storage',
    title: 'Persist app data',
    goal: 'Give the same HTTP app a small stateful instance. Write a page, replace the Pod, and verify the file survived.',
    lesson: 'storage',
    manifest: 'storage.yaml',
    docs: { title: 'Dynamic volume provisioning', href: 'https://kubernetes.io/docs/concepts/storage/dynamic-provisioning/' },
    steps: [
      {
        title: 'Create the claim and consumer',
        task: 'Apply storage.yaml to create a 1 GiB claim and a separate hello-data Pod. This exercise needs a default StorageClass that can provision a volume.',
        commands: [
          [...clusterArgs, 'get', 'storageclass'],
          [...labArgs, 'apply', '-f', 'storage.yaml'],
          [...labArgs, 'wait', '--for=condition=Ready', 'pod/hello-data', '--timeout=120s'],
          [...labArgs, 'get', 'pvc', 'hello-data'],
        ],
        output: `NAME                 PROVISIONER
standard (default)   rancher.io/local-path

persistentvolumeclaim/hello-data created
pod/hello-data created
pod/hello-data condition met
NAME         STATUS   VOLUME       CAPACITY   ACCESS MODES
hello-data   Bound    pvc-…        1Gi        RWO`,
        before: 'The app has a stateless Service. There is no practice claim.',
        after: 'The hello-data claim is Bound and its volume is mounted at /www.',
        why: 'The claim asks for storage. The class provisions it when the cluster supports dynamic provisioning. A class using WaitForFirstConsumer may wait for the Pod to be scheduled before binding.',
        diagnose: 'If the claim is still Pending or the Pod cannot start, check get storageclass, describe pvc hello-data, and describe pod hello-data. Look for a missing default class, provisioning errors, or scheduling constraints.',
      },
      {
        title: 'Write a page onto the volume',
        task: 'Write index.html and ask the app to serve it.',
        commands: [
          [...labArgs, 'exec', 'pod/hello-data', '--', 'sh', '-c', 'echo "Saved across Pods" > /www/index.html'],
          [...labArgs, 'exec', 'pod/hello-data', '--', 'wget', '-qO-', 'http://127.0.0.1:8080/'],
        ],
        output: 'Saved across Pods',
        before: 'The persistent volume is mounted at /www and has no practice page.',
        after: 'The app serves a file from the mounted volume.',
        why: 'The shell inside the container writes into the mounted filesystem. The HTTP process serves the same path. The hello Service still selects only the stateless replicas.',
        diagnose: 'If the write fails, inspect the Pod’s mount, claim status, and permissions. If the HTTP request returns 404, check that the file is present at /www/index.html.',
      },
      {
        title: 'Replace the Pod and reread the page',
        task: 'Print the Pod UID, delete only the hello-data Pod, then recreate it with the same claim. Compare the UIDs and reread the saved page.',
        commands: [
          [...labArgs, 'get', 'pod', 'hello-data', '-o', 'custom-columns=UID:.metadata.uid'],
          [...labArgs, 'delete', 'pod', 'hello-data'],
          [...labArgs, 'apply', '-f', 'storage.yaml'],
          [...labArgs, 'wait', '--for=condition=Ready', 'pod/hello-data', '--timeout=120s'],
          [...labArgs, 'get', 'pod', 'hello-data', '-o', 'custom-columns=UID:.metadata.uid'],
          [...labArgs, 'exec', 'pod/hello-data', '--', 'wget', '-qO-', 'http://127.0.0.1:8080/'],
        ],
        output: `UID
a512…   (original)
pod "hello-data" deleted
persistentvolumeclaim/hello-data unchanged
pod/hello-data created
pod/hello-data condition met
UID
b734…   (replacement)
Saved across Pods`,
        before: 'The original Pod serves the page from a bound claim.',
        after: 'A new Pod UID uses the same claim and still serves the saved page.',
        why: 'Deleting a standalone Pod does not recreate it automatically, so you reapply the manifest. The Pod is new and the claim still exists.',
        diagnose: 'If the data is missing, compare the claim and mount path before and after. Replacing a Pod and deleting a PVC have different consequences.',
      },
    ],
  },
  {
    id: 'reliability',
    title: 'Scale, break, and recover',
    goal: 'Practice a common operations loop: change capacity, inspect a failed release, recover, and verify the customer-facing path.',
    lesson: 'reliability',
    docs: { title: 'Troubleshoot applications', href: 'https://kubernetes.io/docs/tasks/debug/debug-application/' },
    steps: [
      {
        title: 'Scale after checking current capacity',
        task: 'Check the Deployment, request three replicas, and verify that all three become available.',
        commands: [
          [...labArgs, 'get', 'deploy', 'hello'],
          [...labArgs, 'scale', 'deployment/hello', '--replicas=3'],
          [...labArgs, 'rollout', 'status', 'deployment/hello', '--timeout=120s'],
          [...labArgs, 'get', 'deploy', 'hello'],
        ],
        output: `NAME    READY   UP-TO-DATE   AVAILABLE
hello   2/2     2            2
deployment.apps/hello scaled
deployment "hello" successfully rolled out

NAME    READY   UP-TO-DATE   AVAILABLE
hello   3/3     3            3`,
        before: 'Two v2 Pods are available behind the Service.',
        after: 'Three v2 Pods are available behind the same Service.',
        why: 'Scaling changes desired replicas without changing the Pod template. HPA automates a replica decision using metrics, but this exercise sets the count manually so you can see the behavior without a metrics add-on.',
        diagnose: 'If a Pod stays Pending, describe it and look for insufficient CPU or another scheduling constraint. Extra requested replicas only help once they can run and pass readiness.',
      },
      {
        title: 'Inspect a failed release',
        expectedFailure: 1,
        task: 'In the practice cluster, deliberately select a nonexistent image tag. Wait briefly for a rollout check, then inspect Pods and Events.',
        commands: [
          [...labArgs, 'set', 'image', 'deployment/hello', 'web=docker.io/library/busybox:kubeplay-intentionally-missing'],
          [...labArgs, 'rollout', 'status', 'deployment/hello', '--timeout=20s'],
          [...labArgs, 'get', 'pods', '-l', 'app=hello'],
          [...labArgs, 'describe', 'pods', '-l', 'app=hello'],
        ],
        output: `deployment.apps/hello image updated
error: timed out waiting for the condition

NAME                     READY   STATUS
hello-7f6ddd4c99-cn5bm   1/1     Running
hello-7f6ddd4c99-m8rtq   1/1     Running
hello-7f6ddd4c99-vj4pw   1/1     Running
hello-5c6dbfc87c-s8nbw   0/1     ImagePullBackOff

Events for the new Pod (excerpt):
Warning  Failed   Failed to pull image: tag not found
Normal   BackOff  Back-off pulling image`,
        before: 'Three v2 Pods can serve traffic.',
        after: 'The new Pod is unavailable. The old Pods keep serving under this rollout budget.',
        why: 'The Deployment sees a template change and makes a new ReplicaSet. The kubelet cannot start the new image, so the Pod never becomes available. The old revision stays up in this example because maxUnavailable is zero.',
        diagnose: 'ImagePullBackOff means Kubernetes is retrying. Events can distinguish a nonexistent tag from missing credentials or registry connectivity. Logs may be empty if the container never started. ErrImagePull may appear first.',
      },
      {
        title: 'Roll back and verify traffic',
        task: 'Restore the last working template, wait for a successful rollout, and send a request through the original Service name.',
        commands: [
          [...labArgs, 'rollout', 'undo', 'deployment/hello'],
          [...labArgs, 'rollout', 'status', 'deployment/hello', '--timeout=120s'],
          [...labArgs, 'exec', 'pod/hello-preview', '--', 'wget', '-qO-', 'http://hello/'],
        ],
        output: 'deployment.apps/hello rolled back\ndeployment "hello" successfully rolled out\nHello from v2',
        before: 'The failed revision is active, with v2 still serving.',
        after: 'The working v2 template is active again and the customer-facing request succeeds.',
        why: 'Undo restores a retained Pod template. Checking the Service afterward verifies a user-visible outcome, independent of the Deployment summary.',
        diagnose: 'If rollback is unavailable, inspect the retained rollout history. In a Git-managed environment, also revert the source change so the next sync does not reapply the broken template.',
      },
    ],
  },
]

export const practiceSequence = practiceStages.flatMap((stage) => stage.steps.map((step, index) => ({ stage: stage.id, index, step })))

export function formatCommand(tool: string, args: readonly string[]) {
  return [tool, ...args.map((arg) => /^[\w./:@=,+%\-]+$/.test(arg) ? arg : "'" + arg.replaceAll("'", "'\"'\"'") + "'")].join(' ')
}
