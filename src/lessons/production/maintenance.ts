import { productionLesson, reference, state } from './compose'

const upgrades = reference('Upgrading kubeadm clusters', 'https://kubernetes.io/docs/tasks/administer-cluster/kubeadm/kubeadm-upgrade/')
const skew = reference('Kubernetes version skew policy', 'https://kubernetes.io/releases/version-skew-policy/')
const disruptions = reference('Kubernetes Pod disruptions', 'https://kubernetes.io/docs/concepts/workloads/pods/disruptions/')
const etcd = reference('etcd disaster recovery', 'https://etcd.io/docs/v3.6/op-guide/recovery/')
const deprecated = reference('Kubernetes deprecated API migration guide', 'https://kubernetes.io/docs/reference/using-api/deprecation-guide/')

export const [maintenance, maintenanceReading] = productionLesson({
  title: 'Upgrades & Recovery',
  icon: 'refresh',
  heading: 'Maintain the',
  emphasis: 'cluster.',
  intro: 'Plan a version upgrade, work through a blocked node drain, and rehearse recovery of cluster state.',
  minutes: 23,
  opening: { title: 'Take one machine out while the app stays up', text: 'To update a worker, stop placing new Pods on it and move existing work away. First check whether the rest of the cluster can run that work. The same maintenance window is a good reason to know what you would do if the control plane lost its stored state.' },
  terms: [
    { title: 'Cordon and drain', description: 'Cordon marks a node unschedulable. Drain also attempts to evict eligible workloads so they can move.', icon: 'refresh' },
    { title: 'PodDisruptionBudget', description: 'Limits eligible voluntary evictions across the Pods it selects.', icon: 'lock' },
    { title: 'etcd quorum', description: 'The majority of members needed for the datastore to make progress.', icon: 'database' },
  ],
  connection: 'Check APIs and compatibility → prove a backup → upgrade components in order → verify workloads and clients after each batch.',
  lab: {
    title: 'Protect availability during maintenance',
    prompt: 'Use the observed cluster state to decide whether the next maintenance step is safe.',
    diagram: 'Upgrade plan → evict and replace Pods → verify APIs and user traffic',
    experiments: [
      { title: 'Work through a blocked node drain', frames: {
        start: state('The node is cordoned but the app cannot move', 'Three checkout Pods must stay available. With three healthy Pods, the eviction is refused. Look for capacity to run a temporary fourth Pod.', 'kubectl drain worker-a --ignore-daemonsets --timeout=2m\nkubectl -n storefront get pdb checkout', 'Cannot evict pod as it would violate the pod disruption budget\nNAME       MIN AVAILABLE   ALLOWED DISRUPTIONS\ncheckout   3               0', [['worker-a', 'SchedulingDisabled', 'notice'], ['Checkout budget', '0 allowed disruptions', 'blocked']], [{ label: 'Read capacity and schedule a replacement', to: 'capacity' }, { label: 'Wait without changing capacity', to: 'wait' }]),
        wait: state('The eviction still has no budget', 'Waiting can help when another Pod is already starting. Here every desired Pod is healthy and no extra one is pending, so the constraint will remain until capacity or the maintenance plan changes.', 'kubectl -n storefront get deploy checkout', 'NAME       READY   UP-TO-DATE   AVAILABLE\ncheckout   3/3     3            3', [['Checkout', 'Only three replicas desired', 'notice']], [{ label: 'Read capacity and schedule a replacement', to: 'capacity' }]),
        capacity: state('The extra Pod becomes Ready on a different node', 'In this lab the team manages replica count in Git. It temporarily raises it once capacity is confirmed. Wait until the disruption budget reflects the fourth healthy Pod.', 'kubectl -n storefront get pods -l app=checkout -o wide\nkubectl -n storefront get pdb checkout', 'checkout replicas: 4 Ready\nNew Pod node: worker-b\nALLOWED DISRUPTIONS: 1', [['Worker capacity', 'Replacement scheduled', 'healthy'], ['Checkout budget', '1 allowed disruption', 'healthy']], [{ label: 'Retry the eviction and verify', to: 'done' }]),
        done: state('The node is ready for maintenance', 'After the worker update, verify kubelet readiness and customer traffic before uncordoning. Restore temporary replica changes only after the cluster is healthy.', 'kubectl drain worker-a --ignore-daemonsets --timeout=2m\nkubectl get node worker-a', 'node/worker-a drained\nworker-a   Ready,SchedulingDisabled', [['Workloads', 'Still serving on other nodes', 'healthy'], ['worker-a', 'Drained for the update', 'idle']]),
      } },
      { title: 'Decide whether to recover etcd', frames: {
        start: state('One member of a three-member cluster is unreachable', 'The remaining two members can still form a majority. Confirm member and API health before deciding on a recovery path.', '# Inspect etcd endpoint health with the cluster’s admin TLS settings', 'etcd-a: healthy\netcd-b: healthy\netcd-c: unreachable', [['Quorum', '2 of 3 members', 'healthy'], ['Redundancy', 'Reduced', 'notice']], [{ label: 'A second member becomes unreachable', to: 'quorumLost' }]),
        quorumLost: state('The remaining member cannot form a quorum', 'First assess whether the original members can return. If permanent loss is confirmed, follow the deployment’s recovery plan. Rehearse on an isolated system using a known-good snapshot.', '# Compare recovery candidates and their snapshot metadata', 'Original quorum: unavailable\nLatest verified snapshot: 12 minutes old\nPersistent volume backups: separate', [['Cluster writes', 'Blocked without majority', 'blocked'], ['Recovery', 'Verified snapshot available', 'notice']], [{ label: 'Verify an isolated restore', to: 'restore' }]),
        restore: state('Recovered API state can be tested', 'Verify objects, controllers, and representative traffic. For Kubernetes consumers of etcd, account for watch caches and revision rollback with the etcd restore guidance for your version.', 'etcdutl snapshot status verified.db -w table\n# Inspect a representative API read in the isolated restore environment', 'Snapshot verified\nDeployments, Services, and Secrets readable\nApplication data recovery verified separately', [['Cluster objects', 'Readable in rehearsal', 'healthy'], ['Data services', 'Separate restore verified', 'healthy']]),
      } },
    ],
  },
  example: {
    title: 'Read the maintenance checklist in order',
    task: 'For a kubeadm-managed cluster, review the target release instructions and compatibility first. This checklist belongs before the first control-plane change.',
    command: 'kubectl version\nkubectl get nodes -o wide\nkubeadm upgrade plan',
    output: 'Record current API server and kubelet versions\nConfirm one supported minor-version step\nCheck add-ons, capacity, backup proof, and workload health',
    clues: [{ label: 'Respect component order', text: 'Follow the target version’s kubeadm procedure and version-skew policy. Use the provider’s process for a managed control plane.' }, { label: 'Look beyond node status', text: 'Test admission, DNS, networking, storage, and a real application request after changes.' }],
  },
  takeaways: [
    { title: 'An eviction refusal is a decision point', description: 'Read the budget, replacement scheduling, and readiness before proceeding.' },
    { title: 'Give recovery a measurable target', description: 'RPO is how much recent data you can lose. RTO is how long it takes to restore service. Measure both in rehearsal.' },
  ],
  details: [
    { title: 'Which version moves first?', description: 'kubeadm minor upgrades must proceed one minor release at a time. Follow the target version’s instructions for the first control-plane node, other control-plane nodes, and workers.', source: upgrades },
    { title: 'What does component version skew allow?', description: 'The supported version differences depend on the component and the versions of all reachable API servers. In a highly available upgrade, a temporary mix of API server versions can narrow the range supported for clients and components.', source: skew },
    { title: 'Find APIs that will disappear', description: 'Check rendered manifests and live client usage, including controllers, automation, and webhooks. Move clients to served replacement API versions before removing an older version.', source: deprecated },
    { title: 'Understand the disruption budget’s scope', description: 'A PDB restricts eviction through the Eviction API for eligible voluntary disruptions. Involuntary disruptions still count against the budget, and workload controllers follow their own rollout settings.', source: disruptions },
    { title: 'Plan for revision changes on restore', description: 'An older snapshot can roll back etcd revisions. The etcd recovery guide describes bumping revisions and marking them compacted for Kubernetes so watches and informer caches refresh. Verify the procedure against your supported etcd release.', source: etcd },
  ],
  questions: [
    { prompt: 'A PDB needs three healthy replicas and exactly three are Ready. What should you check first after a blocked eviction?', choices: ['Capacity to add a Ready replacement', 'How to bypass eviction immediately', 'Whether the node’s name needs changing'], correct: 0, explanation: 'An extra healthy Pod can give you disruption headroom while preserving the availability requirement.' },
    { prompt: 'What does an etcd snapshot cover?', choices: ['Everything on every node', 'Cluster state stored in etcd', 'All data on persistent volumes and external databases'], correct: 1, explanation: 'Plan separate backups and recovery for workload data stored outside etcd.' },
  ],
  quizSubtitle: 'Decide when an eviction can proceed and what a datastore restore can recover.',
})
