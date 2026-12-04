import { panel, tile } from './fixtures'
import type { LessonContent } from './types'

const docs = 'https://kubernetes.io/docs/concepts/workloads/controllers/deployment/'
const oldSet = (count: number) => tile('v1 ReplicaSet', `${count} available`, count ? 'healthy' : 'idle')
const newSet = (status: string, healthy = false) => tile('v2 ReplicaSet', status, healthy ? 'healthy' : 'notice')
const rollout = (...sets: ReturnType<typeof tile>[]) => panel('web · desired replicas: 3', ...sets)

export const deployments: LessonContent = {
  title: 'Deployments',
  icon: 'layers',
  heading: 'Ship a new',
  emphasis: 'version.',
  intro: 'Keep enough copies of your app running while you change what those copies run. Follow the handoff between a Deployment, its ReplicaSets, and its Pods.',
  minutes: 15,
  level: 'Beginner',
  basics: {
    title: 'Who keeps the app running?',
    terms: [
      { title: 'Deployment', icon: 'layers', description: 'Declares how many copies you want, what each copy should run, and how to update those copies.' },
      { title: 'ReplicaSet', icon: 'refresh', description: 'Manages a group of Pods made from one template. When a Pod disappears, it can create a replacement.' },
      { title: 'Pod template', icon: 'cube', description: 'The labels and Pod specification used for new copies, including container images, probes, and resource settings.' },
    ],
    connection: 'In the Pods lab, a ReplicaSet replaced a deleted Pod. Now change the Deployment and watch it adjust one or more ReplicaSets to match.',
  },
  lab: {
    title: 'The rollout lab',
    prompt: 'Change the replica count, ship a new image, or recover from a stalled release.',
    diagram: 'Deployment and ReplicaSets',
    experiments: [
      {
        title: 'Scale replicas',
        frames: {
          start: {
            title: 'One app, two copies',
            explanation: 'The Deployment asks for two replicas of the same Pod template. Increase the desired count to four and predict whether that creates a new revision.',
            output: 'web · 2 desired / 2 available',
            panels: [panel('Deployment', tile('Spec', 'replicas: 2'), tile('Revision', '1 · template v1')), panel('ReplicaSets', oldSet(2))],
            actions: [{ label: 'Scale to four', to: 'pending' }],
          },
          pending: {
            title: 'The two new Pods are starting',
            explanation: 'The controller scales the existing ReplicaSet. It creates two more Pods, which still need to start and become available. The template is unchanged, so this is still revision 1.',
            output: 'web · 4 desired / 2 available',
            panels: [panel('Deployment', tile('Spec', 'replicas: 4'), tile('Revision', '1 · template v1')), panel('ReplicaSets', oldSet(2), tile('New v1 Pods', '2 starting', 'notice'))],
            actions: [{ label: 'Finish starting the Pods', to: 'ready' }],
          },
          ready: {
            title: 'Four copies of the same version',
            explanation: 'All four replicas are available. Scaling changes capacity. Editing the Pod template, for example changing the image, triggers a rollout.',
            output: 'web · 4 desired / 4 available',
            panels: [panel('Deployment', tile('Spec', 'replicas: 4'), tile('Revision', '1 · unchanged')), panel('ReplicaSets', oldSet(4))],
          },
        },
      },
      {
        title: 'Roll out v2',
        frames: {
          start: {
            title: 'Set the rollout budget',
            explanation: 'This Deployment wants three available copies. The lab uses maxSurge: 1 and maxUnavailable: 0. Predict whether Kubernetes starts a v2 Pod or removes a v1 Pod first.',
            output: '3 available · up to 1 extra · 0 unavailable allowed',
            panels: [rollout(oldSet(3), tile('v2 ReplicaSet', 'Not created yet'))],
            actions: [{ label: 'Update the image to v2', to: 'starting' }],
          },
          starting: {
            title: 'A fourth Pod fits temporarily',
            explanation: 'The Deployment creates a new ReplicaSet for v2. Surge allows one extra Pod. With zero unavailable allowed, it keeps all three old Pods while the first new Pod is still starting.',
            output: '3 available · 4 Pods in the example',
            panels: [rollout(oldSet(3), newSet('1 starting · 0 available'))],
            actions: [{ label: 'First v2 Pod becomes available', to: 'swap' }],
          },
          swap: {
            title: 'Available capacity is preserved',
            explanation: 'Once v2 contributes an available replica, there is room to remove a v1 Pod while keeping three available. The controller repeats that handoff until every replica uses v2.',
            output: '2 available on v1 + 1 available on v2',
            panels: [rollout(oldSet(2), newSet('1 available', true))],
            actions: [{ label: 'Finish the rollout', to: 'done' }],
          },
          done: {
            title: 'All replicas are on v2',
            explanation: 'The new ReplicaSet now has all three available copies. The old one is scaled to zero. Kubernetes can retain old ReplicaSets as revision history for rollback.',
            output: 'kubectl rollout status deployment/web → complete',
            panels: [rollout(oldSet(0), newSet('3 available', true))],
          },
        },
      },
      {
        title: 'Recover a release',
        frames: {
          start: {
            title: 'The new Pods won’t become available',
            explanation: 'The new image cannot be pulled. With this rollout budget, the old replicas keep serving. Inspect the rollout first, then choose whether to restore the previous revision or fix the image.',
            output: 'v2 Pod · ImagePullBackOff',
            panels: [rollout(oldSet(3), tile('v2 ReplicaSet', '0 available · image pull blocked', 'blocked'))],
            actions: [{ label: 'Check rollout status', to: 'inspect' }],
          },
          inspect: {
            title: 'The deadline reports a stalled rollout',
            explanation: 'After progressDeadlineSeconds expires without progress, the Deployment reports ProgressDeadlineExceeded. That condition alerts you to the problem. Kubernetes keeps retrying instead of automatically rolling back.',
            output: 'Progressing=False · ProgressDeadlineExceeded',
            panels: [rollout(oldSet(3), tile('v2 ReplicaSet', '0 available · deadline exceeded', 'blocked'))],
            actions: [{ label: 'Restore the previous revision', to: 'rollback' }, { label: 'Fix the image reference', to: 'fix' }],
          },
          rollback: {
            title: 'The previous template is active again',
            explanation: 'A rollout undo uses a retained revision to restore the earlier Pod template. Check the status again to confirm the recovered release is available.',
            output: 'kubectl rollout undo deployment/web',
            panels: [rollout(oldSet(3), tile('v2 ReplicaSet', 'Scaled to zero'))],
          },
          fix: {
            title: 'The corrected template starts a new rollout',
            explanation: 'Updating the image reference changes the current template. The same rolling update rules apply to this corrected version. Follow the rollout status until it has enough available replicas.',
            output: 'kubectl rollout status deployment/web',
            panels: [rollout(oldSet(3), tile('Corrected ReplicaSet', '1 starting', 'notice'))],
          },
        },
      },
    ],
  },
  recap: {
    title: 'How to reason about a rollout',
    takeaways: [
      { title: 'Change the count', description: 'Scaling sets a new desired replica count. The existing template and its revision stay the same.' },
      { title: 'Change the template', description: 'A template change triggers a rollout. Ready, available, and updated replicas describe different parts of the handoff.' },
      { title: 'Choose the update strategy', description: 'RollingUpdate gradually replaces replicas. Recreate terminates existing Pods before starting the new version during an update.' },
    ],
    details: [
      { title: 'Read the important fields in a Deployment manifest', description: 'The selector must match the template labels and is immutable in apps/v1. Keep controllers’ selectors from overlapping. The template contains the Pod spec. This example uses a replaceable image reference.', code: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  replicas: 3
  selector:
    matchLabels:
      app: web
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0
  template:
    metadata:
      labels:
        app: web
    spec:
      containers:
        - name: web
          image: example/web:v2`, source: { title: 'Deployment specification', href: docs } },
      { title: 'Check progress, inspect revisions, and roll back', description: 'Use rollout status for live progress. Inspect Pod events when a replica cannot start. Use history to find a retained revision and undo to restore it. minReadySeconds controls how long a new Pod must remain ready before it counts as available. revisionHistoryLimit controls how many old ReplicaSets Kubernetes keeps.', code: 'kubectl rollout status deployment/web\nkubectl describe pod POD_NAME\nkubectl rollout history deployment/web\nkubectl rollout undo deployment/web --to-revision=1', source: { title: 'Kubernetes rolling update guide', href: 'https://kubernetes.io/docs/tasks/run-application/update-deployment-rolling/' } },
      { title: 'Pause a rollout or choose a different workload', description: 'Pause and resume a Deployment when you want to group template changes before they roll out. A StatefulSet is a better starting point when stable replica identities or per-replica storage matter. Use a DaemonSet for a Pod on each eligible node, or a Job for work that runs to completion.', source: { title: 'Kubernetes workload management', href: 'https://kubernetes.io/docs/concepts/workloads/controllers/' } },
    ],
  },
  questions: [
    { prompt: 'Which change starts a new Deployment rollout?', choices: ['Change the container image', 'Change only the replica count', 'Read the rollout status'], correct: 0, hint: 'Look for the change that edits the Pod template.', explanation: 'The image is part of the Pod template. Scaling the same template changes replica count without starting a new revision.' },
    { prompt: 'You want three replicas, maxSurge: 1, and maxUnavailable: 0. What happens first?', choices: ['All old Pods stop', 'One new Pod can start before an old one is removed', 'The Deployment must wait for a fourth node'], correct: 1, hint: 'Surge is the number of temporary extra replicas the rollout can use.', explanation: 'The extra Pod can start while the original three remain available, as long as the cluster has capacity for it.' },
    { prompt: 'The rollout exceeds its progress deadline. What does Kubernetes do?', choices: ['Automatically restore the previous revision', 'Delete the Deployment', 'Report that progress stalled'], correct: 2, hint: 'The deadline changes the reported condition. Recovery is a separate action.', explanation: 'The Deployment reports ProgressDeadlineExceeded. You can inspect the cause and choose to fix the template or roll back.' },
    { prompt: 'Which object creates a replacement when a managed Pod disappears?', choices: ['ReplicaSet', 'Service', 'Scheduler'], correct: 0, hint: 'Find the object in the lab that tracks copies of one template.', explanation: 'The ReplicaSet controller creates the Pod. The scheduler then decides where it runs.' },
  ],
  quizSubtitle: 'Practice reading rollout behavior before you change a live release.',
  docs,
  docsLabel: 'Kubernetes Deployments',
  note: 'The lab groups controller updates into steps so you can inspect them. Actual timing depends on scheduling, startup, and readiness.',
}
