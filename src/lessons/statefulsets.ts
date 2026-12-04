import { panel, tile } from './fixtures'
import type { LessonReading } from './reading'
import type { LessonContent } from './types'

const docs = 'https://kubernetes.io/docs/concepts/workloads/controllers/statefulset/'
const dns = 'https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/'
const volumes = 'https://kubernetes.io/docs/concepts/storage/persistent-volumes/'
const claim = 'data-hello-db-0'
const ownedClaim = panel('Persistent storage', tile(claim, 'Bound · contains the saved record', 'healthy'))
const inspect = 'kubectl -n kubeplay-lab get pod hello-db-0\nkubectl -n kubeplay-lab get pvc data-hello-db-0'
const versions = (...images: string[]) => panel('Ready replicas', ...images.map((image, ordinal) => tile(`hello-db-${ordinal}`, image, 'healthy')))

export const statefulsets: LessonContent = {
  title: 'StatefulSets',
  icon: 'database',
  heading: 'Keep a replica’s',
  emphasis: 'identity.',
  intro: 'Give each copy its own name and storage. Replace a Pod, test what happens to its claim during a scale-down, and roll out a change to one ordinal at a time.',
  minutes: 19,
  basics: {
    title: 'A name, an address, and a claim',
    terms: [
      { title: 'Ordinal', icon: 'layers', description: 'The number at the end of an instance name. A StatefulSet named hello-db can own hello-db-0, hello-db-1, and hello-db-2.' },
      { title: 'Governing Service', icon: 'network', description: 'A headless Service can give each replica a predictable DNS name. Its address can change when Kubernetes replaces the Pod.' },
      { title: 'Claim template', icon: 'database', description: 'A storage recipe that creates a separate PersistentVolumeClaim for each instance. A replacement can mount the retained claim for its ordinal.' },
    ],
    connection: 'The Storage lesson remounted a claim by name after replacing a standalone Pod. A StatefulSet manages that connection for each ordinal as the workload changes.',
  },
  lab: {
    title: 'The stateful workload lab',
    prompt: 'Replace a replica, compare claim retention policies, and roll out a new version in stages.',
    diagram: 'Replica identities and volumes',
    experiments: [
      {
        title: 'Replace a database Pod',
        frames: {
          start: {
            title: 'Replica zero has a name and its own saved record',
            explanation: 'The app wrote a record to the claim for hello-db-0. Note the Pod UID, claim name, and DNS name before you replace it.',
            output: 'hello-db-0 · UID a7c · data-hello-db-0 · record saved',
            panels: [
              panel('Replica identity', tile('hello-db-0', 'UID a7c · IP 10.244.1.8', 'healthy'), tile('DNS', 'hello-db-0.hello-db.kubeplay-lab.svc.cluster.local')),
              ownedClaim,
            ],
            actions: [{ label: 'Replace hello-db-0', to: 'waiting' }],
          },
          waiting: {
            title: 'The old Pod is leaving and the claim stays',
            explanation: 'The old Pod must finish terminating before its replacement can take the same name. The StatefulSet still wants ordinal zero. The retained claim is independent of the Pod object being deleted.',
            command: inspect,
            output: 'Old hello-db-0 Terminating · data-hello-db-0 still Bound',
            panels: [panel('Replica identity', tile('Old hello-db-0', 'Terminating · UID a7c', 'notice'), tile('Replacement', 'Waiting for the ordinal to be free', 'notice')), ownedClaim],
            actions: [{ label: 'Start the replacement and read the record', to: 'replaced' }],
          },
          replaced: {
            title: 'The name is the same and the Pod object is new',
            explanation: 'The StatefulSet recreates hello-db-0 with a different UID. Its IP can change. It retains the ordinal’s name and mounts the same claim, so the app can read its saved record.',
            output: 'hello-db-0 · new UID f3a · same PVC · record still present',
            panels: [panel('Replica identity', tile('hello-db-0', 'UID f3a · IP 10.244.1.21', 'healthy'), tile('DNS', 'Same name · resolves to the replacement')), ownedClaim],
          },
        },
      },
      {
        title: 'Scale down and check the claims',
        frames: {
          start: {
            title: 'Three instances exist and each has its own claim',
            explanation: 'The workload is about to scale from three replicas to two. Compare what happens when the scale-down policy retains claims versus deletes the claim for the removed ordinal.',
            output: 'Ordinals 0, 1, 2 · one claim per ordinal',
            panels: [panel('Storage', tile('data-hello-db-0', 'In use', 'healthy'), tile('data-hello-db-1', 'In use', 'healthy'), tile('data-hello-db-2', 'In use', 'healthy'))],
            actions: [{ label: 'Scale down with Retain', to: 'retain' }, { label: 'Scale down with Delete', to: 'delete' }],
          },
          retain: {
            title: 'Ordinal two leaves its claim behind',
            explanation: 'Retain is the default. When hello-db-2 is removed, its claim remains. If you scale up later, the ordinal can use that existing claim again when the storage is available.',
            output: 'hello-db-2 removed · data-hello-db-2 remains Bound',
            panels: [panel('Storage', tile('Claims for ordinals 0 and 1', 'In use by the remaining replicas', 'healthy'), tile('data-hello-db-2', 'Retained · no running consumer', 'notice'))],
            actions: [{ label: 'Scale back up', to: 'restore' }],
          },
          restore: {
            title: 'Ordinal two mounts its retained claim again',
            explanation: 'Scaling back up recreates hello-db-2. The claim for ordinal two still holds its earlier data. Your application determines how to read or reconcile that data.',
            output: 'hello-db-2 Ready · reused data-hello-db-2',
            panels: [panel('Restored replica', tile('hello-db-2', 'New Pod UID', 'healthy'), tile('data-hello-db-2', 'Same claim as before scale-down', 'healthy'))],
          },
          delete: {
            title: 'The removed ordinal’s claim is deleted',
            explanation: 'With whenScaled: Delete, Kubernetes deletes the template-generated claim for the scaled-down replica after the Pod is removed. The volume’s reclaim policy then determines whether the backing storage is deleted or retained.',
            output: 'hello-db-2 removed · data-hello-db-2 deleted',
            panels: [panel('Storage', tile('Claims for ordinals 0 and 1', 'In use by the remaining replicas', 'healthy'), tile('data-hello-db-2', 'Claim removed · PV policy applies', 'blocked'))],
          },
        },
      },
      {
        title: 'Roll out to one ordinal first',
        frames: {
          start: {
            title: 'All three replicas run v1',
            explanation: 'This StatefulSet uses an ordered rolling update. Set partition to 2 to test v2 on the highest ordinal. A partition updates ordinals at or above that number.',
            output: '0=v1 · 1=v1 · 2=v1',
            panels: [versions('v1', 'v1', 'v1')],
            actions: [{ label: 'Set partition to 2 and publish v2', to: 'one' }],
          },
          one: {
            title: 'Only ordinal two uses the new template',
            explanation: 'hello-db-2 has been replaced and is Ready on v2. Ordinals zero and one still use v1. Verify app behavior on ordinal two before moving the boundary.',
            output: 'partition: 2 · 0=v1 · 1=v1 · 2=v2',
            panels: [versions('v1', 'v1', 'v2')],
            actions: [{ label: 'Lower the partition to 1', to: 'two' }],
          },
          two: {
            title: 'Two replicas run v2 and ordinal zero waits',
            explanation: 'The controller has updated hello-db-1 and waited for it to become Ready. The partition intentionally keeps hello-db-0 on v1. Lower it to zero when you want the whole set to adopt the new template.',
            output: 'partition: 1 · 0=v1 · 1=v2 · 2=v2',
            panels: [versions('v1', 'v2', 'v2')],
            actions: [{ label: 'Lower the partition to 0', to: 'all' }],
          },
          all: {
            title: 'Every ordinal now runs v2',
            explanation: 'The rollout has reached ordinal zero. Every replacement retained its ordinal identity and reused its own claim. Your app still needs to handle any data format or replication changes that come with the new version.',
            output: 'partition: 0 · 0=v2 · 1=v2 · 2=v2',
            panels: [versions('v2', 'v2', 'v2')],
          },
        },
      },
    ],
  },
  recap: {
    title: 'Track what belongs to the ordinal',
    takeaways: [
      { title: 'Stable across ordinary replacement', description: 'The same ordinal keeps its StatefulSet Pod name and can reuse its retained storage claim.' },
      { title: 'New on each Pod creation', description: 'The Pod UID changes. Its IP may change, so clients should follow the intended DNS model.' },
      { title: 'Application responsibilities', description: 'Replication, backups, and data migrations belong to the workload. Check these separately from Kubernetes placement and rollout.' },
    ],
    details: [
      { title: 'Read the storage and rollout fields together', description: 'This is an excerpt of a StatefulSet spec. A headless Service named hello-db supplies the governing DNS name. The claim template creates a data claim for each ordinal.', code: `serviceName: hello-db
replicas: 3
updateStrategy:
  type: RollingUpdate
  rollingUpdate:
    partition: 2
persistentVolumeClaimRetentionPolicy:
  whenScaled: Retain
  whenDeleted: Retain
volumeClaimTemplates:
  - metadata:
      name: data
    spec:
      accessModes: ["ReadWriteOnce"]
      resources:
        requests:
          storage: 1Gi`, source: { title: 'StatefulSet update and retention policies', href: docs } },
    ],
  },
  questions: [
    { prompt: 'Which value changes when hello-db-0 is replaced?', choices: ['Ordinal zero', 'Pod UID', 'The name hello-db-0'], correct: 1, explanation: 'Each new Pod object has a new UID. The StatefulSet can recreate the same ordinal and name.' },
    { prompt: 'Under default retention, what happens to the template-generated PVC when its replica is scaled down?', choices: ['The Service owns it', 'It must be erased', 'It stays behind'], correct: 2, explanation: 'Retain is the default. A later scale-up can reuse the claim for that ordinal.' },
    { prompt: 'A set has ordinals 0, 1, and 2. What is updated when the partition is 2?', choices: ['Only ordinal 2', 'Ordinals 0 and 1', 'All three'], correct: 0, explanation: 'Only ordinals at or above the partition are eligible for the new template.' },
    { prompt: 'What does the StatefulSet provide for a database replica?', choices: ['Automatic database backups', 'Stable identity and a per-replica claim', 'Built-in database replication'], correct: 1, explanation: 'The controller keeps identities and storage associations. Database backup and replication are separate responsibilities.' },
  ],
  quizSubtitle: 'Predict what stays the same when a stateful workload changes.',
  docs,
  docsLabel: 'Kubernetes StatefulSets',
  note: 'The simulated claims have compatible storage. In a real cluster, a replacement Pod can stay Pending if its volume cannot mount on an eligible node.',
}

export const statefulsetsReading: LessonReading = {
  opening: {
    title: 'Database replica zero needs its own disk back',
    text: 'When a website copy disappears, another copy can usually take over. Database copies may each have their own records. Kubernetes can recreate replica zero with the same name and reconnect it to its own claim, so the app can find that copy’s data.',
  },
  example: {
    title: 'Compare the Pod UID with the claim after replacement',
    task: 'Read the name and UID of hello-db-0 before and after a replacement. Then inspect the claim for ordinal zero. In this example it is still Bound to the same backing PV.',
    command: 'kubectl -n kubeplay-lab get pod hello-db-0 -o custom-columns=NAME:.metadata.name,UID:.metadata.uid\nkubectl -n kubeplay-lab get pvc data-hello-db-0',
    output: 'Before: hello-db-0 · UID a7c\nAfter:  hello-db-0 · UID f3a\nClaim:  data-hello-db-0 · Bound · PV pvc-7bac unchanged',
    clues: [
      { label: 'Separate the name from the object identity', text: 'The ordinal keeps the same name while Kubernetes creates a new Pod object.' },
      { label: 'Verify the claim before assuming the disk changed', text: 'The replacement can mount the original claim. Kubernetes can still restrict placement according to the backing volume’s topology.' },
    ],
  },
  details: [
    { title: 'Why a DNS lookup can still miss a replacement that just started', text: 'The governing headless Service gives the ordinal a readable name. DNS can cache an earlier failed lookup, and readiness affects which Pod records are typically published. If immediate discovery matters, consider watching the Kubernetes API as well as using DNS.', source: { title: 'DNS for Services and Pods', href: dns } },
    { title: 'A retained volume can still restrict where the replacement runs', text: 'A local PV requires node affinity, and some disks can only attach in their original zone. A StatefulSet’s stable identity and retained claim do not change those physical constraints. Investigate the Pending Pod and PV together before editing the workload.', source: { title: 'Persistent volumes and node affinity', href: volumes } },
    { title: 'A failed ordered rollout may need a separate recovery step', text: 'If an ordered rollout gets stuck on a Pod that never becomes Ready, reverting the Pod template may still leave that failed Pod in place. After reverting, identify any failed/update-attempt Pods the controller is waiting on and follow the documented rollback recovery for those replicas.', source: { title: 'StatefulSet forced rollback', href: docs + '#forced-rollback' } },
  ],
}
