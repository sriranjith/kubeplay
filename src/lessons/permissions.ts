import { panel, tile } from './fixtures'
import type { LessonReading } from './reading'
import type { LessonContent } from './types'

const rbac = 'https://kubernetes.io/docs/reference/access-authn-authz/rbac/'
const accounts = 'https://kubernetes.io/docs/concepts/security/service-accounts/'
const accessCheck = 'https://kubernetes.io/docs/reference/access-authn-authz/authorization/#checking-api-access'
const hello = '--as=system:serviceaccount:kubeplay-lab:hello'
const canReadSettings = `kubectl auth can-i get configmaps/hello-settings -n kubeplay-lab ${hello}`
const checks = (read: boolean) => panel('Authorization checks',
  tile('Read hello-settings', read ? 'Allowed' : 'Forbidden', read ? 'healthy' : 'blocked'),
  tile('Delete hello-settings', 'Forbidden', 'blocked'),
  tile('Read other ConfigMaps', 'Forbidden', 'blocked'),
)

export const permissions: LessonContent = {
  title: 'Permissions & Service Accounts',
  icon: 'lock',
  heading: 'Give hello',
  emphasis: 'only the access it needs.',
  intro: 'An app can be healthy and still get a Forbidden response from the Kubernetes API. Find out who made the request, what permission it needs, and where that permission applies.',
  minutes: 18,
  basics: {
    title: 'Read a request as who, what, and where',
    terms: [
      { title: 'ServiceAccount', icon: 'cube', description: 'A namespaced identity for a workload. A Pod selects one with serviceAccountName when it needs to act as that identity.' },
      { title: 'Role', icon: 'book', description: 'A set of allowed API actions within a namespace. A rule can describe the verb, resource, and sometimes the name of the object.' },
      { title: 'RoleBinding', icon: 'lock', description: 'Grants a Role’s rules to a user, group, or ServiceAccount in the binding’s namespace.' },
    ],
    connection: 'The Configuration lesson mounted a value into a Pod. Here, hello calls the Kubernetes API directly to retrieve a value. Its own API calls go through authorization.',
  },
  lab: {
    title: 'The access lab',
    prompt: 'Start with a denied request, grant the smallest useful permission, and run the checks again.',
    diagram: 'Identity and API authorization',
    experiments: [
      {
        title: 'Fix a Forbidden response',
        frames: {
          start: {
            title: 'Hello can identify itself, but its read is denied',
            explanation: 'The workload uses the hello ServiceAccount in kubeplay-lab and needs to read one ConfigMap called hello-settings. The API recognized the account and returned Forbidden. Check that one action from the account’s point of view.',
            command: canReadSettings,
            output: 'no · get ConfigMap hello-settings is forbidden',
            panels: [panel('Request', tile('Identity', 'kubeplay-lab:hello'), tile('Requested action', 'get configmaps/hello-settings')), checks(false)],
            actions: [{ label: 'Define a role for this read', to: 'role' }],
          },
          role: {
            title: 'A Role defines the rule but grants nobody access yet',
            explanation: 'The new Role allows get on the single ConfigMap hello-settings. The ServiceAccount still needs a RoleBinding that points to the Role and names the account.',
            output: 'hello-settings-reader exists · authorization check still returns no',
            panels: [panel('Rule', tile('Role', 'get configmaps/hello-settings', 'healthy'), tile('RoleBinding', 'Missing', 'notice')), checks(false)],
            actions: [{ label: 'Bind the role to hello', to: 'allowed' }],
          },
          allowed: {
            title: 'The intended read works and other actions stay denied',
            explanation: 'The RoleBinding grants this read to hello in kubeplay-lab. Recheck the intended action and a few actions the app should never need. The object must also exist when the real app performs the authorized read.',
            command: `${canReadSettings}
kubectl auth can-i delete configmaps/hello-settings -n kubeplay-lab ${hello}
kubectl auth can-i get configmaps/other-settings -n kubeplay-lab ${hello}`,
            output: 'get hello-settings: yes · delete: no · get other-settings: no',
            panels: [panel('Grant', tile('RoleBinding', 'hello → hello-settings-reader', 'healthy')), checks(true)],
          },
        },
      },
      {
        title: 'Choose the namespace scope',
        frames: {
          start: {
            title: 'A shared rule can be reused with different scopes',
            explanation: 'A ClusterRole contains a reusable rule for reading Pods. A support ServiceAccount should read Pods only in staging. Choose the kind of binding to see how far the same rule reaches.',
            output: 'Desired access: read Pods in staging only',
            panels: [panel('Reusable rule', tile('ClusterRole', 'get and list Pods'), tile('Support account', 'No binding yet', 'notice'))],
            actions: [{ label: 'Bind it only in staging', to: 'namespaced' }, { label: 'Try a cluster-wide binding', to: 'all' }],
          },
          namespaced: {
            title: 'A RoleBinding limits the grant to staging',
            explanation: 'A RoleBinding may reference a ClusterRole. The binding’s namespace still limits namespaced permissions. Another namespace can reuse the same rule with its own explicit binding.',
            output: 'list Pods in staging: yes · list Pods in production: no',
            panels: [panel('Namespace checks', tile('staging', 'RoleBinding exists · allowed', 'healthy'), tile('production', 'No grant · forbidden', 'blocked'))],
          },
          all: {
            title: 'The same rule now reaches production too',
            explanation: 'The simulated ClusterRoleBinding grants the namespaced Pod rules across the cluster. That exceeds this account’s intended access. Use a RoleBinding in staging for this request.',
            output: 'list Pods in staging: yes · list Pods in production: yes',
            panels: [panel('Namespace checks', tile('staging', 'Allowed', 'healthy'), tile('production', 'Allowed beyond the requested scope', 'notice'))],
            actions: [{ label: 'Use the staging-only binding instead', to: 'namespaced' }],
          },
        },
      },
      {
        title: 'Allow logs without writes',
        frames: {
          start: {
            title: 'A support account can list Pods but cannot read their logs',
            explanation: 'Reading a Pod object and fetching its logs are separate API requests. The support account’s current role lists Pods. Decide which extra permission is needed to fetch their logs.',
            output: 'list pods: yes · get pods/log: no',
            panels: [panel('Access checks', tile('Pods list', 'Allowed', 'healthy'), tile('Pod log subresource', 'Forbidden', 'blocked'))],
            actions: [{ label: 'Add get for pods/log', to: 'logs' }, { label: 'Add get for pods only', to: 'pods' }],
          },
          pods: {
            title: 'Pod details work, while logs still fail',
            explanation: 'The new rule grants get on Pod objects. kubectl logs calls a separate subresource, so the logs remain denied.',
            output: 'get pods: yes · get pods/log: no',
            panels: [panel('Access checks', tile('Pod object', 'Allowed', 'healthy'), tile('Pod log subresource', 'Forbidden', 'blocked'))],
            actions: [{ label: 'Grant only the missing log read', to: 'logs' }],
          },
          logs: {
            title: 'Logs are now readable and Pod writes stay denied',
            explanation: 'The support Role now grants get on pods/log. Keep the check for write access alongside the one for logs to make sure the fix matches the intended job.',
            command: 'kubectl auth can-i get pods --subresource=log -n staging --as=system:serviceaccount:staging:support',
            output: 'get pods/log: yes · delete pods: no',
            panels: [panel('Access checks', tile('Pod log subresource', 'Allowed', 'healthy'), tile('Delete Pods', 'Forbidden', 'blocked'))],
          },
        },
      },
    ],
  },
  recap: {
    title: 'Make an access change you can verify',
    takeaways: [
      { title: 'Read Forbidden carefully', description: 'Find the requester, verb, resource or subresource, and namespace before editing a policy.' },
      { title: 'Choose the binding scope', description: 'Use a RoleBinding when the permission belongs in one namespace. Reuse a ClusterRole when the same rules should be available to bind elsewhere.' },
      { title: 'Check a denial as well', description: 'Verify the intended request and an operation the identity should not be able to perform.' },
    ],
    details: [
      { title: 'Read a Role and its corresponding binding', description: 'This assumes the hello ServiceAccount exists in kubeplay-lab. The role name and the roleRef must agree. The Pod must select that ServiceAccount to use the grant.', code: `apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: hello-settings-reader
  namespace: kubeplay-lab
rules:
  - apiGroups: [""]
    resources: ["configmaps"]
    resourceNames: ["hello-settings"]
    verbs: ["get"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: hello-reads-settings
  namespace: kubeplay-lab
subjects:
  - kind: ServiceAccount
    name: hello
    namespace: kubeplay-lab
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: Role
  name: hello-settings-reader`, source: { title: 'Roles and role bindings', href: rbac } },
    ],
  },
  questions: [
    { prompt: 'What connects a Role’s rules to the hello ServiceAccount?', choices: ['RoleBinding', 'Deployment', 'Secret'], correct: 0, explanation: 'The Role specifies actions. The RoleBinding grants them to the named ServiceAccount.' },
    { prompt: 'A RoleBinding in staging points at a ClusterRole for reading Pods. Where does that binding grant access?', choices: ['Every namespace', 'Staging', 'The control plane only'], correct: 1, explanation: 'The binding limits this grant to staging even when the rule is defined in a ClusterRole.' },
    { prompt: 'kubectl logs is forbidden even though get pods is allowed. Which permission is missing?', choices: ['update pods', 'get secrets', 'get pods/log'], correct: 2, explanation: 'Logs are a Pod subresource, with their own resource permission.' },
    { prompt: 'What should you check after granting a read on one named ConfigMap?', choices: ['The intended read works and writes remain denied', 'The ServiceAccount can approve deployments', 'The namespace has a default Service'], correct: 0, explanation: 'A positive and a negative test confirm that the change grants the intended access without broadening it.' },
  ],
  quizSubtitle: 'Check what an identity may do and how far a binding reaches.',
  docs: rbac,
  docsLabel: 'Kubernetes RBAC',
  note: 'The authorization replies are simulated. On a real cluster, using kubectl auth can-i --as requires permission to impersonate that identity.',
}

export const permissionsReading: LessonReading = {
  opening: {
    title: 'Hello needs to read one setting',
    text: 'A workload that asks Kubernetes for data needs a name the API recognizes. A ServiceAccount gives the app that identity. A Role and binding can give it just the right to read its greeting, while leaving other actions denied.',
  },
  example: {
    title: 'Test the same permission from two angles',
    task: 'Check a named read and then ask whether the same account can list all ConfigMaps. Use an identity with impersonation permission for the --as check.',
    command: `${canReadSettings}
kubectl auth can-i list configmaps -n kubeplay-lab ${hello}`,
    output: 'yes\nno',
    clues: [
      { label: 'A named read can be narrow', text: 'A role limited to get on hello-settings allows that request. The app can fetch the known object by name.' },
      { label: 'Listing is a different operation', text: 'A client that lists objects needs list permission. Check the app’s actual API requests before widening the rule.' },
    ],
  },
  details: [
    { title: 'Several bindings can grant the same action', text: 'RBAC rules add together. A narrow Role does not subtract privileges granted by a broader binding. If a check still returns yes after one binding is removed, look for roles granted through other bindings or group membership.', source: { title: 'Kubernetes RBAC authorization', href: rbac } },
    { title: 'Skip the API credential for a workload that never calls Kubernetes', text: 'A Pod can set automountServiceAccountToken: false when it does not need an automatically mounted ServiceAccount credential. Pods that do need one can use a projected, time-limited token. Treat access to the workload identity as part of the workload’s design.', source: { title: 'ServiceAccount credentials', href: accounts } },
    { title: 'Read a permission check as a single question', text: 'kubectl auth can-i asks the API about an action for a specific identity and scope. An allowed result does not say that the object exists or that later validation or admission will accept a write.', source: { title: 'Checking Kubernetes API access', href: accessCheck } },
  ],
}
