import { panel, tile } from '../fixtures'
import type { LessonReading } from '../reading'
import type { LessonContent } from '../types'

const kustomize = 'https://kubernetes.io/docs/tasks/manage-kubernetes-objects/kustomization/'
const apply = 'https://kubernetes.io/docs/reference/using-api/server-side-apply/'
const gitops = 'https://opengitops.dev/'
const preflight = 'kubectl kustomize overlays/production\nkubectl diff --server-side -k overlays/production'

export const delivery: LessonContent = {
  title: 'Release Engineering & GitOps',
  icon: 'layers',
  heading: 'Release from',
  emphasis: 'a reviewable change.',
  intro: 'Promote the same release through environments, understand why a manual fix can disappear, and decide who owns each field in a live object.',
  minutes: 24,
  basics: {
    title: 'Keep three versions in view',
    terms: [
      { title: 'Source', icon: 'book', description: 'A reviewed revision records the intent for each environment and provides a place to make the next change.' },
      { title: 'Rendered YAML', icon: 'layers', description: 'Kustomize combines a shared base with an environment overlay. Inspect the result that will actually be sent to Kubernetes.' },
      { title: 'Live state', icon: 'refresh', description: 'An API object reflects applied intent, defaults, and controller updates. Drift is a difference between intended and live state.' },
    ],
    connection: 'The deployment lab changed hello directly. Now follow the same change from a Git revision to a reconciled Deployment.',
  },
  lab: {
    title: 'The delivery lab',
    prompt: 'Review an overlay, recover from a bad release without drift, and resolve an ownership conflict.',
    diagram: 'Source, rendering, and live state',
    experiments: [
      {
        title: 'Review a promotion',
        frames: {
          start: {
            title: 'Staging ran v2 and production still runs v1',
            explanation: 'The shared base defines hello. Production’s overlay sets its own replica count and image digest. Inspect rendered output before promoting the verified image.',
            output: 'Staging: v2 digest · production: v1 digest · desired replicas: 3',
            panels: [panel('Release inputs', tile('Base', 'Deployment and Service'), tile('Production overlay', '3 replicas · production digest'))],
            actions: [{ label: 'Render and inspect the production diff', to: 'review' }],
          },
          review: {
            title: 'The image changes while the environment settings stay put',
            explanation: 'Update the production overlay to the digest tested in staging. The diff shows an image change and preserves the production replica count. A diff exit code of 1 means there are differences to review.',
            command: preflight,
            output: 'image digest: v1 → v2 · replicas: 3 → 3',
            panels: [panel('Changes under review', tile('Image digest', 'Exactly the image tested in staging', 'healthy'), tile('Replica count', '3 · remains environment specific'))],
            actions: [{ label: 'Merge and observe the rollout', to: 'verified' }],
          },
          verified: {
            title: 'A synced revision still needs a health check',
            explanation: 'The delivery controller has applied the reviewed revision. Check the Deployment’s availability and a request through the Service before calling the release successful.',
            output: 'Desired and live image match · 3 available · request succeeds',
            panels: [panel('Verification', tile('Source revision', 'Applied', 'healthy'), tile('Service request', '200 OK', 'healthy'))],
          },
        },
      },
      {
        title: 'Fix drift at the source',
        frames: {
          start: {
            title: 'A bad v2 release reached production',
            explanation: 'This simulated GitOps controller reconciles drift automatically. Decide whether to change the live Deployment directly or revert the release in the tracked source.',
            output: 'Git desires v2 · live is v2 · errors above baseline',
            panels: [panel('Release', tile('Tracked revision', 'v2'), tile('Client requests', 'Elevated errors', 'blocked'))],
            actions: [{ label: 'Try a manual live rollback', to: 'drift' }, { label: 'Revert the release revision in Git', to: 'synced' }],
          },
          drift: {
            title: 'The live rollback helped until reconciliation',
            explanation: 'A direct rollback restored v1 for a moment. The tracked source still desired v2, so this self-healing controller reapplied v2. A durable recovery updates the source or uses an explicitly coordinated pause and reconciliation procedure.',
            output: 'Live: v2 → v1 → v2 · tracked source remains v2',
            panels: [panel('Reconcile loop', tile('Manual edit', 'Replaced by reconciliation', 'notice'), tile('Traffic', 'Errors returned', 'blocked'))],
            actions: [{ label: 'Revert the release revision in Git', to: 'synced' }],
          },
          synced: {
            title: 'Source and live state agree on the recovered version',
            explanation: 'The approved revert changes the desired image back to v1. The controller applies it. Verify the rollout and client traffic. Keep incident evidence and investigate v2 separately.',
            output: 'Git desires v1 · live v1 available · request succeeds',
            panels: [panel('Recovery', tile('Source and live', 'Both on v1', 'healthy'), tile('Traffic', 'Returns to baseline', 'healthy'))],
          },
        },
      },
      {
        title: 'Resolve field ownership',
        frames: {
          start: {
            title: 'Two managers want different replica counts',
            explanation: 'The autoscaler owns the Deployment’s replicas field. The delivery overlay is trying to apply a different number with Server-Side Apply and receives a conflict.',
            command: 'kubectl -n kubeplay-lab get deploy hello -o yaml --show-managed-fields',
            output: 'Apply conflict on .spec.replicas · current manager: horizontal-pod-autoscaler',
            panels: [panel('Field ownership', tile('HPA', 'Manages replica count', 'notice'), tile('Delivery controller', 'Wants to set replicas to 3', 'blocked'))],
            actions: [{ label: 'Give replicas a single owner', to: 'separate' }, { label: 'Consider forcing ownership', to: 'forced' }],
          },
          forced: {
            title: 'Forcing the apply would transfer ownership',
            explanation: 'A forced apply deliberately overrides the conflicting value. It would leave two automation loops with competing intentions. In this exercise the HPA should own replicas, so coordinate removing the replica setting from the delivery source.',
            output: 'Proposed force would take ownership and write 3 replicas',
            panels: [panel('Proposed change', tile('Force conflicts', 'Field ownership would transfer', 'notice'), tile('HPA', 'Would still continue scaling', 'blocked'))],
            actions: [{ label: 'Give replicas a single owner', to: 'separate' }],
          },
          separate: {
            title: 'Delivery manages the image and the HPA manages the count',
            explanation: 'The overlay stops declaring replicas and the HPA remains responsible for the live count, within its configured bounds. Verify the resulting ownership and what happens during the handoff in staging.',
            output: 'Apply succeeds · HPA continues managing replicas',
            panels: [panel('Owners', tile('Delivery', 'Image and workload configuration', 'healthy'), tile('HPA', 'Replica count', 'healthy'))],
          },
        },
      },
    ],
  },
  recap: {
    title: 'What to check before declaring a release done',
    takeaways: [
      { title: 'Render before you apply', description: 'Read the environment-specific output and verify the exact artifact being deployed.' },
      { title: 'Roll back the tracked intent', description: 'Use the Git revision to make a recovery durable when self-healing reconciliation is enabled.' },
      { title: 'Give fields an owner', description: 'Coordinate which manager sets each changing value. Treat conflicts as evidence of competing ownership.' },
    ],
    details: [
      { title: 'Preflight an overlay with the API server', description: 'Use a sandbox namespace or an authorized environment. Review server-side differences, then dry-run the apply to check validation and compatible admission behavior.', code: preflight + '\nkubectl apply --server-side --dry-run=server -k overlays/production', source: { title: 'Kustomize workflows with kubectl', href: kustomize } },
    ],
  },
  questions: [
    { prompt: 'What makes a rollback durable under self-healing GitOps?', choices: ['Revert the release in the tracked source', 'Only replace one Pod', 'Raise the Deployment replica count'], correct: 0, explanation: 'Reconciliation follows the desired source. Updating it stops the controller from restoring the broken revision.' },
    { prompt: 'An HPA and a delivery controller disagree about spec.replicas. What should you do first?', choices: ['Force every apply', 'Decide who owns the field and coordinate the change', 'Delete the HPA’s metrics'], correct: 1, explanation: 'A deliberate ownership boundary avoids competing controllers writing the same field.' },
    { prompt: 'The delivery controller reports that the revision is synced. What evidence finishes the release check?', choices: ['The last commit message', 'The number of YAML files', 'Available replicas and a successful client request'], correct: 2, explanation: 'Applied configuration records controller progress. Availability and request checks confirm the outcome the release was meant to deliver.' },
  ],
  quizSubtitle: 'Use the source revision, rendered configuration, and live health together.',
  docs: apply,
  docsLabel: 'Server-Side Apply',
  note: 'Controller synchronization and health signals are simulated. Reconciliation and pruning policies depend on the actual delivery system.',
}

export const deliveryReading: LessonReading = {
  opening: { title: 'A teammate needs to see exactly what you released', text: 'Keep a record of the image and settings you intend to release. When hello behaves differently after a deploy, compare that record with what Kubernetes actually applied.' },
  example: {
    title: 'Compare the reviewed overlay with the running revision',
    task: 'Assume the repository already has a production overlay and the context points at an authorized practice cluster. Render the overlay, inspect the API server diff, and match the live image and availability.',
    command: preflight + '\nkubectl -n kubeplay-lab get deploy hello -o wide',
    output: 'Rendered: v2 digest, 3 replicas\nDiff: image changes\nLive: 3/3 ready after rollout',
    clues: [{ label: 'Review intent', text: 'Check that the diff changes the image and preserves the environment settings you expected.' }, { label: 'Verify the outcome', text: 'Confirm traffic through the Service even after the live image matches.' }],
  },
  details: [
    { title: 'Reconciliation and pruning are separate decisions', text: 'An agent can pull and reconcile stored configuration. Whether removing an object from Git also deletes that object depends on its pruning and ownership rules. Review what a proposed deletion affects before changing source.', source: { title: 'OpenGitOps principles', href: gitops } },
    { title: 'An ownership conflict is about a field, not the whole object', text: 'Server-Side Apply tracks managers and the fields they own. Two managers can own different parts of one Deployment. Read managedFields and coordinate the field handoff before assuming one manager must own everything.', source: { title: 'Server-Side Apply field management', href: apply } },
  ],
}
