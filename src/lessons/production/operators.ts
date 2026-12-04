import { productionLesson, reference, state } from './compose'

const pattern = reference('Kubernetes Operator pattern', 'https://kubernetes.io/docs/concepts/extend-kubernetes/operator/')
const finalizers = reference('Kubernetes finalizers', 'https://kubernetes.io/docs/concepts/overview/working-with-objects/finalizers/')
const versions = reference('Versions in CustomResourceDefinitions', 'https://kubernetes.io/docs/tasks/extend-kubernetes/custom-resources/custom-resource-definition-versioning/')

export const [operators, operatorsReading] = productionLesson({
  title: 'Operators & Custom APIs', icon: 'layers', heading: 'Teach Kubernetes', emphasis: 'a new job.',
  intro: 'Follow a backup request through a controller, diagnose a deletion that waits, and plan a custom API migration.',
  minutes: 21,
  opening: { title: 'Ask Kubernetes for a backup', text: 'Imagine creating a Backup object with the target database and destination. A CustomResourceDefinition gives the API a place to store that request. A separate controller watches requests and does the work.' },
  terms: [
    { title: 'CustomResourceDefinition', description: 'Registers an API type and describes its schema and versions.', icon: 'layers' },
    { title: 'Reconcile loop', description: 'Reads the desired and actual state and makes changes until they match.', icon: 'refresh' },
    { title: 'Finalizer', description: 'Keeps a deletion pending while the responsible controller completes cleanup.', icon: 'lock' },
  ],
  connection: 'Create a request → compare status to the current generation → observe dependent resources → verify the outcome.',
  lab: {
    title: 'Follow a custom backup through its lifecycle',
    prompt: 'Inspect what the API stored and what the controller has actually done.',
    diagram: 'Backup request → controller → backup Job → status',
    experiments: [
      { title: 'Read a stale Ready condition', frames: {
        start: state('A new target was saved', 'The controller publishes observedGeneration on its Ready condition. Compare it with the resource generation to see which request the controller evaluated.', 'kubectl -n storefront get backup checkout -o yaml', 'metadata.generation: 7\nReady: True\nReady.observedGeneration: 6', [['Backup request', 'Generation 7', 'notice'], ['Ready condition', 'Calculated for generation 6', 'notice']], [{ label: 'Inspect the backup Job and controller', to: 'running' }, { label: 'Mark the new backup complete', to: 'stale' }]),
        stale: state('The Ready result is stale', 'Generation 6 used the old target. A valid historical backup gives you no evidence that generation 7 completed.', '# Compare generation and the condition again', '7 requested\n6 observed', [['Verification', 'Latest request still unverified', 'blocked']], [{ label: 'Inspect the backup Job and controller', to: 'running' }]),
        running: state('The controller started a Job for generation 7', 'The reported generation now matches. Ready is still False while the new Job runs. Check its result and the backup artifact.', 'kubectl -n storefront get job checkout-backup-g7', 'Ready: False (BackupRunning)\nReady.observedGeneration: 7\nJob completions: 0/1', [['Reconciliation', 'Current generation observed', 'healthy'], ['Backup Job', 'Running', 'notice']], [{ label: 'Verify Job and artifact', to: 'ready' }]),
        ready: state('The new target is verified', 'The controller found its existing Job on retry and updated status after artifact verification. An idempotent reconcile can safely repeat that check.', '# Inspect the completed Job and backup verification result', 'Job completions: 1/1\nReady: True (ArtifactVerified)\nReady.observedGeneration: 7', [['Generation 7', 'Backup verified', 'healthy']]),
      } },
      { title: 'Unblock a pending deletion', frames: {
        start: state('A deletion timestamp is set', 'The Backup is waiting on the controller to clean up a temporary upload. Check the controller and its dependency before editing finalizers.', 'kubectl -n storefront get backup checkout -o yaml', 'deletionTimestamp: 2026-12-01T10:00:00Z\nfinalizers: [backups.example.com/cleanup]\nCleanup: False (DestinationUnavailable)', [['Backup object', 'Deletion pending', 'notice'], ['Destination', 'Unreachable', 'blocked']], [{ label: 'Restore the cleanup dependency', to: 'cleanup' }]),
        cleanup: state('The controller finishes cleanup', 'After the destination returns, reconcile deletes the temporary upload, verifies cleanup, and removes its own finalizer.', 'kubectl -n storefront get backup checkout', 'Error from server (NotFound): backups.example.com "checkout" not found', [['External upload', 'Cleanup verified', 'healthy'], ['Backup object', 'Deletion complete', 'healthy']]),
      } },
    ],
  },
  example: {
    title: 'Audit a custom API migration',
    task: 'You have selected v1 as the storage version and still serve v1beta1. Check what the server has historically written before planning to turn off the old API.',
    command: 'kubectl get crd backups.example.com -o yaml',
    output: 'spec.versions:\n- {name: v1beta1, served: true, storage: false}\n- {name: v1, served: true, storage: true}\nstatus.storedVersions: [v1beta1, v1]',
    clues: [{ label: 'One write format', text: 'New writes use v1. Existing objects need to be migrated to the new storage format.' }, { label: 'Clients are a separate check', text: 'Plan for old clients and conversion. Validate read and write compatibility before retiring the old served version.' }],
  },
  takeaways: [
    { title: 'Reconcile from the state you see', description: 'Use repeatable operations and look up existing work before creating duplicate side effects.' },
    { title: 'Read status in context', description: 'Check the generation and the reason, then verify the dependent resource and its output.' },
  ],
  details: [
    { title: 'Treat the custom resource as an API contract', description: 'Use schema validation for inputs and a status subresource for controller-owned reports. A controller should handle retries, missing dependencies, and restarts.', source: pattern },
    { title: 'Keep cleanup repeatable', description: 'Once deletion begins, the responsible controller can retry cleanup and remove its own finalizer after verifying completion. Removing it by hand without checking the cleanup can orphan external resources.', source: finalizers },
    { title: 'Migrate storage and clients separately', description: 'Migrate persisted objects, verify the migration, then update status.storedVersions as directed by the migration procedure. Verify client compatibility and conversion before dropping an older served version.', source: versions },
  ],
  questions: [
    { prompt: 'Ready is True for observedGeneration 6, but generation is 7. What is confirmed?', choices: ['The controller reported Ready for generation 6', 'Generation 7 is ready', 'The object was deleted'], correct: 0, explanation: 'The condition explicitly describes an earlier revision of the desired state.' },
    { prompt: 'You switch the storage version to v1. What happens to existing stored objects immediately?', choices: ['All objects are automatically rewritten', 'They remain until rewritten or migrated', 'They become finalizers'], correct: 1, explanation: 'The storage flag governs writes. Verify a migration before removing an older stored version.' },
  ],
  quizSubtitle: 'Read controller status and reason about a custom API change.',
})
