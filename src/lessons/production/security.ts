import { panel, tile } from '../fixtures'
import type { LessonReading } from '../reading'
import type { LessonContent } from '../types'

const admission = 'https://kubernetes.io/docs/concepts/security/pod-security-admission/'
const standards = 'https://kubernetes.io/docs/concepts/security/pod-security-standards/'
const policy = 'https://kubernetes.io/docs/reference/access-authn-authz/validating-admission-policy/'
const networkPolicy = 'https://kubernetes.io/docs/concepts/services-networking/network-policies/'

export const security: LessonContent = {
  title: 'Admission & Workload Security',
  icon: 'lock',
  heading: 'Make the safe',
  emphasis: 'configuration work.',
  intro: 'See which checks run after a request is authorized, fix a workload that fails Pod admission, and roll out policy with evidence.',
  minutes: 22,
  basics: {
    title: 'Match each boundary to the right question',
    terms: [
      { title: 'Authorization', icon: 'lock', description: 'Checks whether this identity can make the requested API call.' },
      { title: 'Admission', icon: 'check', description: 'Checks whether the requested object meets policy before the API persists the change.' },
      { title: 'NetworkPolicy', icon: 'network', description: 'Constrains selected Pods’ network connections when the cluster network plugin enforces it.' },
    ],
    connection: 'The permissions lesson narrowed who could call the API. Here the user already has that permission and the workload still has to meet policy.',
  },
  lab: {
    title: 'The workload security lab',
    prompt: 'Read a Pod admission rejection, stage an image policy, and prove which network path is blocked.',
    diagram: 'Policy decisions and workload state',
    experiments: [
      {
        title: 'Fix a blocked Pod template',
        frames: {
          start: {
            title: 'The Deployment exists, but the ReplicaSet cannot create a Pod',
            explanation: 'The namespace enforces the Restricted Pod Security Standard. The web image can run without root, but the manifest is missing required security settings. Inspect the ReplicaSet’s Events.',
            command: 'kubectl -n kubeplay-lab describe rs HELLO_REPLICASET',
            output: 'FailedCreate · violates PodSecurity restricted · security context requirements missing',
            panels: [panel('API objects', tile('Deployment', 'Accepted'), tile('ReplicaSet', 'FailedCreate', 'blocked'), tile('Pod', 'Rejected by admission', 'blocked'))],
            actions: [{ label: 'Make the Pod meet Restricted', to: 'fixed' }],
          },
          fixed: {
            title: 'The template meets policy and the Pod starts',
            explanation: 'The revised template sets non-root execution and RuntimeDefault seccomp. Its containers disable privilege escalation and drop all Linux capabilities. The app is configured to listen on 8080 and has the writable paths it needs.',
            output: 'Pod admission accepted · hello Ready',
            panels: [panel('Workload', tile('Pod Security', 'Restricted checks pass', 'healthy'), tile('Application', 'Non-root process · serving port 8080', 'healthy'))],
          },
        },
      },
      {
        title: 'Roll out an admission rule',
        frames: {
          start: {
            title: 'An image rule will require the approved registry',
            explanation: 'A ValidatingAdmissionPolicy checks image references. Its binding currently uses Warn and Audit, so a violation can be reported while the request proceeds. Review the findings before enforcing it.',
            output: 'Unapproved image · warning returned · audit annotation recorded',
            panels: [panel('Binding', tile('Actions', 'Warn + Audit'), tile('Legacy workload', 'Would violate the image rule', 'notice'))],
            actions: [{ label: 'Fix the matching workload first', to: 'ready' }, { label: 'Try enforcement before fixing it', to: 'blocked' }],
          },
          blocked: {
            title: 'The next matching request is denied',
            explanation: 'With Deny enabled, the API refuses this create or update. An existing workload is not automatically removed. Fix its source configuration before using this rule for routine updates.',
            output: 'New request denied · already running Pod still exists',
            panels: [panel('Admission', tile('New request', 'Rejected', 'blocked'), tile('Existing Pod', 'Still running'))],
            actions: [{ label: 'Fix the source and test it', to: 'ready' }],
          },
          ready: {
            title: 'The corrected request passes under enforcement',
            explanation: 'The source now uses the approved registry. Check a valid request and a known violation. This proves the rule still accepts intended workloads and rejects the cases it was written to catch.',
            output: 'Approved image: allowed · unapproved image: denied',
            panels: [panel('Policy checks', tile('Expected workload', 'Admitted', 'healthy'), tile('Policy violation', 'Rejected as intended', 'healthy'))],
          },
        },
      },
      {
        title: 'Keep DNS under default-deny',
        frames: {
          start: {
            title: 'Hello lost name resolution after egress isolation',
            explanation: 'The connection to the database was allowed by its exact network rule, but the app also needs to resolve the database name. Check DNS from an affected Pod. This cluster uses a DNS Service backed by labeled CoreDNS Pods.',
            output: 'DNS lookup times out · egress isolation active',
            panels: [panel('Client checks', tile('DB IP and port', 'Allowed by the existing policy', 'healthy'), tile('DNS lookup', 'Blocked', 'blocked'))],
            actions: [{ label: 'Allow the cluster DNS path', to: 'dns' }, { label: 'Allow every destination', to: 'broad' }],
          },
          broad: {
            title: 'Resolution works, but the change opens much more egress',
            explanation: 'An unrestricted rule solves the visible symptom and permits traffic outside the app’s intended paths. Scope the exception to the actual DNS backend and ports supported by this cluster’s network setup.',
            output: 'DNS succeeds · unrelated destinations are also allowed',
            panels: [panel('Client checks', tile('DNS', 'Allowed', 'healthy'), tile('Other egress', 'Broader than required', 'notice'))],
            actions: [{ label: 'Use the scoped DNS exception', to: 'dns' }],
          },
          dns: {
            title: 'The name resolves and the remaining egress rules stay in place',
            explanation: 'Allow the DNS path used by the Pod, including UDP and TCP port 53 when appropriate. Verify name resolution and the database request, then test that an unrelated destination stays blocked. DNS routing can differ with NodeLocal DNSCache or different plugin behavior.',
            output: 'DNS: allowed · expected database path: allowed · unrelated egress: denied',
            panels: [panel('Client checks', tile('Name and database', 'Reachable', 'healthy'), tile('Other egress', 'Still isolated', 'healthy'))],
          },
        },
      },
    ],
  },
  recap: {
    title: 'Confirm the boundary with a working and a failing case',
    takeaways: [
      { title: 'Find the rejection point', description: 'An authorized Deployment write can be followed by a failed Pod create. Read the owner’s Events.' },
      { title: 'Stage policy before enforcing it', description: 'Collect warnings, fix the source, and verify a known good and known bad object.' },
      { title: 'Test real network paths', description: 'A Pod often needs DNS as well as its application port. Keep the exception as narrow as the runtime allows.' },
    ],
    details: [
      { title: 'Read a security-context excerpt', description: 'Configure the Pod and each container appropriately for the Restricted standard. The image must support non-root execution, and its required ports and writable paths must still work.', code: `securityContext:
  runAsNonRoot: true
  seccompProfile:
    type: RuntimeDefault
containers:
  - name: web
    securityContext:
      allowPrivilegeEscalation: false
      capabilities:
        drop: ["ALL"]`, source: { title: 'Pod Security Standards', href: standards } },
    ],
  },
  questions: [
    { prompt: 'A Deployment exists, but its ReplicaSet says FailedCreate due to PodSecurity. What should you inspect?', choices: ['The Pod template’s security context', 'Service DNS alone', 'The HPA scale-up policy'], correct: 0, explanation: 'The rejection applies to the created Pod. Fix the owning Pod template so the controller can submit a compliant Pod.' },
    { prompt: 'What does switching a matching admission policy binding to Deny do?', choices: ['Deletes all matching existing Pods', 'Rejects matching requests that violate its rule', 'Removes the identity’s RoleBinding'], correct: 1, explanation: 'Deny blocks the violating request at admission. Existing objects are not removed automatically.' },
    { prompt: 'After default-deny egress, the database IP works and its name times out. What should you check?', choices: ['The Deployment update strategy', 'The PVC reclaim policy', 'The Pod’s DNS network path'], correct: 2, explanation: 'The contrast isolates name resolution. Verify and permit the actual DNS path needed by the workload.' },
  ],
  quizSubtitle: 'Distinguish identity, admission policy, and traffic enforcement.',
  docs: admission,
  docsLabel: 'Pod Security Admission',
  note: 'The labs simulate validation and network policy. The DNS rules that fit a live cluster depend on its networking and DNS configuration.',
}

export const securityReading: LessonReading = {
  opening: { title: 'Hello can deploy only if its settings meet policy', text: 'Being allowed to ask Kubernetes to run hello is one check. Kubernetes can also require settings that keep the process from gaining privileges it does not need.' },
  example: {
    title: 'Inspect the controller that tried to create the Pod',
    task: 'Find the ReplicaSet with a FailedCreate event. Replace HELLO_REPLICASET with its real name. If you have a standalone test Pod manifest that matches the template, use server dry-run to inspect admission without persisting the Pod.',
    command: 'kubectl -n kubeplay-lab get rs -l app=hello\nkubectl -n kubeplay-lab describe rs HELLO_REPLICASET\nkubectl -n kubeplay-lab apply --dry-run=server -f hello-test-pod.yaml',
    output: 'ReplicaSet: FailedCreate\nReason: violates PodSecurity restricted',
    clues: [{ label: 'The owner object exists', text: 'A Deployment can be accepted before its controller’s created Pod hits enforcement.' }, { label: 'Test the resource that actually gets rejected', text: 'A matching test Pod can exercise enforcement for a Pod create request.' }],
  },
  details: [
    { title: 'Choose policy actions explicitly', text: 'Pod Security Admission supports enforce, audit, and warn modes. A ValidatingAdmissionPolicyBinding separately chooses Deny, Warn, or Audit actions for its CEL rules. Test both a passing object and a deliberate violation, using the real match scope.', source: { title: 'Validating Admission Policy actions', href: policy } },
    { title: 'Check the cluster’s DNS design before copying a rule', text: 'The Pod’s resolver and the way Service traffic is translated determine what a policy must allow. Check the DNS endpoints and test from an isolated Pod. Namespace selectors, Pod selectors, ports, and the network plugin all affect matching.', source: { title: 'Kubernetes NetworkPolicy', href: networkPolicy } },
  ],
}
