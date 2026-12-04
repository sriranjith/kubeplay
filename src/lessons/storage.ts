import { panel, tile } from './fixtures'
import type { LessonContent } from './types'

const docs = 'https://kubernetes.io/docs/concepts/storage/persistent-volumes/'
const classes = 'https://kubernetes.io/docs/concepts/storage/storage-classes/'
const data = (temporary: string, persistent: string) => panel('File at /data/score.txt', tile('emptyDir', temporary, temporary === 'Missing' ? 'notice' : 'healthy'), tile('Mounted PVC', persistent, 'healthy'))
const storageClass = panel('StorageClass', tile('fast-zonal', 'CSI provisioner · WaitForFirstConsumer'))
const disk = (policy: string) => panel('Bound claim and backing storage', tile('PVC db-data', 'Bound to pv-db', 'healthy'), tile('PV pv-db', `Reclaim policy: ${policy}`, 'notice'), tile('Disk', 'Contains database files', 'healthy'))

export const storage: LessonContent = {
  title: 'Storage',
  icon: 'database',
  heading: 'Keep the',
  emphasis: 'data.',
  intro: 'Pods come and go. Choose which files can disappear with a Pod, which should outlive it, and what Kubernetes should do with the disk when its claim is deleted.',
  minutes: 16,
  level: 'Intermediate',
  basics: {
    title: 'From a file path to a disk',
    terms: [
      { title: 'Volume and mount', icon: 'layers', description: 'A Pod declares a volume. Each container chooses where to mount it. An emptyDir volume shares files for that Pod’s lifetime.' },
      { title: 'PersistentVolumeClaim', icon: 'book', description: 'A namespaced request for storage, usually specifying size, access mode, and a StorageClass. Pods reference the claim by name.' },
      { title: 'PV and StorageClass', icon: 'database', description: 'A PersistentVolume represents backing storage. A StorageClass says how to provision storage and can specify when to bind it.' },
    ],
    connection: 'The Pods lesson showed that a container restart leaves the Pod in place. Storage has its own lifetimes. Test what happens to the same file when a container, a Pod, or a claim goes away.',
  },
  lab: {
    title: 'The storage lab',
    prompt: 'Write a file, bind a claim, then compare what Retain and Delete do.',
    diagram: 'Storage state',
    experiments: [
      {
        title: 'Keep a file',
        frames: {
          start: {
            title: 'Two Pods write the same file',
            explanation: 'One Pod writes to emptyDir. The other writes to a mounted PVC. Predict what will happen to each file when its container restarts inside the same Pod.',
            output: 'Both write /data/score.txt → 42',
            panels: [data('score = 42', 'score = 42'), panel('Workloads', tile('Temporary Pod', 'UID t-01'), tile('Persistent Pod', 'UID p-01'))],
            actions: [{ label: 'Restart both containers', to: 'restart' }],
          },
          restart: {
            title: 'Both files survive the restart',
            explanation: 'The container processes restarted, but both Pods and their volumes still exist. Now replace both Pods, with the persistent replacement mounting the same claim.',
            output: 'emptyDir → 42 · PVC → 42',
            panels: [data('score = 42', 'score = 42'), panel('Same Pods', tile('Temporary Pod', 'UID t-01 · container restarted'), tile('Persistent Pod', 'UID p-01 · container restarted'))],
            actions: [{ label: 'Replace both Pods', to: 'replace' }],
          },
          replace: {
            title: 'The claim keeps the file across Pods',
            explanation: 'The new temporary Pod gets a fresh emptyDir. The new persistent Pod mounts the same bound claim, so it sees the existing file. A replacement must be scheduled where the storage can actually be attached or mounted.',
            output: 'emptyDir → file missing · same PVC → 42',
            panels: [data('Missing', 'score = 42'), panel('New Pods', tile('Temporary Pod', 'UID t-02 · new emptyDir'), tile('Persistent Pod', 'UID p-02 · same PVC', 'healthy'))],
          },
        },
      },
      {
        title: 'Bind a claim',
        frames: {
          start: {
            title: 'The claim is Pending by design',
            explanation: 'The claim requests 5 GiB from a zonal class configured with WaitForFirstConsumer. This class waits to see where a Pod can run before binding or provisioning its disk.',
            output: 'db-data · Pending · waiting for a consumer',
            panels: [storageClass, panel('Claim and consumer', tile('PVC db-data', 'Pending · 5Gi requested', 'notice'), tile('Consumer Pod', 'Not created'))],
            actions: [{ label: 'Create a Pod in zone-b', to: 'bind' }],
          },
          bind: {
            title: 'The disk is created where the Pod can use it',
            explanation: 'In this example, the scheduler finds a suitable node in zone-b and the class’s CSI provisioner creates a compatible disk there. The claim binds to a PV and the Pod can mount it.',
            output: 'db-data · Bound → pv-b-01',
            panels: [storageClass, panel('Claim and consumer', tile('PVC db-data', 'Bound · 5Gi', 'healthy'), tile('PV pv-b-01', 'Disk in zone-b', 'healthy'), tile('db Pod', 'Mounted at /data', 'healthy'))],
            actions: [{ label: 'Try mounting from zone-a', to: 'zone' }],
          },
          zone: {
            title: 'A bound claim still has topology constraints',
            explanation: 'The existing disk remains in zone-b. A new Pod constrained to zone-a cannot use it in this example. Check both the Pod’s scheduling events and the PV’s topology before assuming the driver failed.',
            output: 'Pod Pending · volume node affinity conflict',
            panels: [panel('Existing volume', tile('PV pv-b-01', 'Bound · zone-b', 'healthy')), panel('Replacement request', tile('db Pod', 'Requires zone-a · Pending', 'blocked'))],
          },
        },
      },
      {
        title: 'Reclaim a disk',
        frames: {
          start: {
            title: 'The database no longer mounts the claim',
            explanation: 'Assume the consuming Pod is gone and the claim can be deleted. Compare reclaim policy choices before deleting it. This example uses a driver that supports Delete.',
            output: 'PVC Bound · no active consumer',
            panels: [disk('Retain or Delete')],
            actions: [{ label: 'Choose Retain, then delete the claim', to: 'retain' }, { label: 'Choose Delete, then delete the claim', to: 'delete' }],
          },
          retain: {
            title: 'The data stays for manual recovery',
            explanation: 'Retain leaves the disk and its data for an administrator to handle. The PV is Released after the claim is removed. A different claim does not automatically take over that released volume.',
            output: 'PVC removed · PV Released · disk retained',
            panels: [panel('After claim deletion', tile('PVC db-data', 'Removed'), tile('PV pv-db', 'Released', 'notice'), tile('Disk', 'Data retained', 'healthy'))],
          },
          delete: {
            title: 'The storage is removed',
            explanation: 'For a driver that supports this policy, Delete removes the PV and the backing storage after claim deletion. Protect required data before deleting a claim. A volume reclaim policy and a backup serve different purposes.',
            output: 'PVC removed · PV removed · backing disk deleted',
            panels: [panel('After claim deletion', tile('PVC db-data', 'Removed'), tile('PV pv-db', 'Removed'), tile('Disk', 'Deleted', 'blocked'))],
          },
        },
      },
    ],
  },
  recap: {
    title: 'Choose storage by lifetime and access',
    takeaways: [
      { title: 'Scratch files or a shared workspace', description: 'Use emptyDir for data that can disappear with the Pod. A ConfigMap or Secret volume projects configuration instead of storing app writes.' },
      { title: 'Data across Pod replacements', description: 'Use a PVC backed by a compatible PV. The same claim can be mounted by a replacement when scheduling and access rules allow it.' },
      { title: 'Stable storage for each replica', description: 'A StatefulSet can create per-replica claims from volumeClaimTemplates. Its stable Pod names let a replacement reconnect to its own claim.' },
    ],
    details: [
      { title: 'Read a PVC and choose an access mode', description: 'ReadWriteOnce allows read-write mounts from one node, including multiple Pods on that node when supported. ReadWriteOncePod restricts read-write use to one Pod and requires CSI support. ReadWriteMany and ReadOnlyMany describe multi-node access. Check what your driver offers. A class named fast-zonal must exist for this example.', code: `apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: db-data
spec:
  storageClassName: fast-zonal
  accessModes: [ReadWriteOnce]
  resources:
    requests:
      storage: 5Gi`, source: { title: 'Kubernetes persistent volume access modes', href: docs + '#access-modes' } },
      { title: 'Understand a Pending claim and storage topology', description: 'Static provisioning starts with a PV provided by an administrator. Dynamic provisioning uses the class’s storage driver. If a claim stays Pending unexpectedly, inspect PVC events, check the class and driver, and compare requested size and access modes. With WaitForFirstConsumer, also check whether a consuming Pod can be scheduled.', code: 'kubectl get pvc,pv\nkubectl describe pvc db-data\nkubectl get storageclass', source: { title: 'Kubernetes StorageClasses', href: classes } },
      { title: 'Plan for expansion, snapshots, and recovery', description: 'Expansion requires allowVolumeExpansion and a driver that supports it. Request a larger size on the claim. PersistentVolumes cannot be shrunk through the normal expansion workflow. Snapshots require the relevant snapshot components and a supporting CSI driver. Test restoration separately from creating a snapshot.', source: { title: 'Kubernetes VolumeSnapshots', href: 'https://kubernetes.io/docs/concepts/storage/volume-snapshots/' } },
      { title: 'See how StatefulSet retention differs from PV reclaim', description: 'By default, StatefulSet claims are retained when replicas are scaled down or the StatefulSet is deleted. A configured claim-retention policy can delete those claims in specified cases. After a claim is deleted, the PV reclaim policy determines what happens to its storage.', source: { title: 'Kubernetes StatefulSets', href: 'https://kubernetes.io/docs/concepts/workloads/controllers/statefulset/#persistentvolumeclaim-retention' } },
    ],
  },
  questions: [
    { prompt: 'When does a file written to emptyDir disappear in the lab?', choices: ['After a container restart', 'When its Pod is replaced', 'When a Service selector changes'], correct: 1, hint: 'Look for the event that ends the lifetime of the whole Pod.', explanation: 'emptyDir is tied to the Pod. Container restarts leave it in place, while a replacement Pod gets a new one.' },
    { prompt: 'Which object asks for 5 GiB of storage and is referenced by a Pod?', choices: ['StorageClass', 'PersistentVolume', 'PersistentVolumeClaim'], correct: 2, hint: 'Identify the storage request rather than the backing volume or provisioning recipe.', explanation: 'The PVC asks for storage. It binds to a PV, which represents the storage the Pod can mount.' },
    { prompt: 'What does ReadWriteOnce allow?', choices: ['Read-write mounts from one node', 'Exactly one Pod across every node', 'Read-write mounts from every node'], correct: 0, hint: 'The limit applies to a node. Another mode limits access to one Pod.', explanation: 'ReadWriteOnce is scoped to a node. ReadWriteOncePod is the mode intended to restrict it to one Pod.' },
    { prompt: 'The claim is deleted under Retain. What happens to the backing disk?', choices: ['It is removed immediately', 'It remains for manual recovery', 'It automatically mounts in a new Pod'], correct: 1, hint: 'Compare the disk status in the two reclaim branches.', explanation: 'Retain leaves the storage and data for manual recovery or cleanup. It does not automatically bind the old disk to a new claim.' },
  ],
  quizSubtitle: 'Decide what survives a restart, a replacement, or claim deletion.',
  docs,
  docsLabel: 'Kubernetes PersistentVolumes',
  note: 'The lab assumes a zonal CSI driver and working storage provisioning. Volume features depend on the installed driver.',
}
