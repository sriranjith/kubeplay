import { panel, tile } from './fixtures'
import type { LessonContent } from './types'

const docs = 'https://kubernetes.io/docs/concepts/configuration/configmap/'
const secrets = 'https://kubernetes.io/docs/concepts/configuration/secret/'
const cli = 'kubectl --context kind-kubeplay -n kubeplay-lab'
const config = (value: string) => tile('ConfigMap hello-settings', `APP_MESSAGE = "${value}"`)
const pod = (value: string, tone: 'healthy' | 'notice' = 'healthy') => tile('hello Pod', value, tone)

export const configuration: LessonContent = {
  title: 'Configuration & Secrets',
  icon: 'lock',
  heading: 'Change settings.',
  emphasis: 'Protect credentials.',
  intro: 'Change the greeting in hello without building another image. See when a running Pod receives new settings and what happens if the next release needs a missing credential.',
  minutes: 14,
  level: 'Intermediate',
  basics: {
    title: 'What goes where?',
    terms: [
      { title: 'ConfigMap', icon: 'book', description: 'Stores non-sensitive settings separately from the image. A Pod can read settings as environment variables or mounted files.' },
      { title: 'Secret', icon: 'lock', description: 'Holds sensitive values such as credentials. Limit who can access it. Base64 changes how data is represented and provides no encryption.' },
      { title: 'Pod wiring', icon: 'layers', description: 'A workload template names the object and key the container needs. The way you expose the value determines when the container sees updates.' },
    ],
    connection: 'The guided release changed APP_MESSAGE directly in the Deployment. Here, a ConfigMap supplies that value so you can compare updating an object with rolling out a new Pod.',
  },
  lab: {
    title: 'The configuration lab',
    prompt: 'Change a setting, compare two mounts, and diagnose a missing Secret without exposing its data.',
    diagram: 'Configuration and workload state',
    experiments: [
      {
        title: 'Update an env var',
        frames: {
          start: {
            title: 'The greeting is injected at startup',
            explanation: 'The hello Deployment reads APP_MESSAGE from a ConfigMap key through configMapKeyRef. Its current Pods started with "Hello, team!". Predict what an existing Pod will serve after the ConfigMap changes.',
            output: 'HTTP 200 · Hello, team!',
            panels: [panel('Settings', config('Hello, team!')), panel('Current Pod', pod('Environment: Hello, team!'))],
            actions: [{ label: 'Update the ConfigMap', to: 'updated' }],
          },
          updated: {
            title: 'The source changed, the environment did not',
            explanation: 'The ConfigMap now has the new value. Environment variables in a running container do not update from ConfigMap changes. Rolling out new Pods lets each new container read the current value at startup.',
            command: `${cli} edit configmap hello-settings`,
            output: 'ConfigMap: Hello, operators! · HTTP response: Hello, team!',
            panels: [panel('Settings', config('Hello, operators!')), panel('Current Pod', pod('Still serving: Hello, team!', 'notice'))],
            actions: [{ label: 'Roll out fresh Pods', to: 'restart' }],
          },
          restart: {
            title: 'The new Pod picked up the new greeting',
            explanation: 'The rollout replaces the old Pods. New containers read the ConfigMap during startup. In a declarative workflow, record the configuration and rollout strategy in version control.',
            command: `${cli} rollout restart deployment/hello
${cli} rollout status deployment/hello`,
            output: 'Rollout complete · HTTP response: Hello, operators!',
            panels: [panel('Settings', config('Hello, operators!')), panel('Replacement Pod', pod('Serving: Hello, operators!'))],
          },
        },
      },
      {
        title: 'Compare file mounts',
        frames: {
          start: {
            title: 'The two Pods mount the same greeting file differently',
            explanation: 'One Pod mounts the whole ConfigMap volume. The other uses subPath to mount only the greeting file. The app in this experiment rereads the file on each request.',
            output: 'Both Pods currently read: Hello, team!',
            panels: [panel('Greeting file', tile('hello-settings', 'Message: Hello, team!')), panel('Mounts', tile('Directory volume', '/config/APP_MESSAGE'), tile('Single-file subPath', '/app/greeting.txt'))],
            actions: [{ label: 'Change the greeting file', to: 'change' }],
          },
          change: {
            title: 'Which Pod gets the file update?',
            explanation: 'The kubelet updates a normal projected ConfigMap volume eventually. A container using subPath for the ConfigMap file does not receive those updates. Compare the files after the kubelet refreshes the projection.',
            output: 'ConfigMap updated · volume refresh may take time',
            panels: [panel('Greeting file', tile('hello-settings', 'Message: Hello, operators!')), panel('Mounts', tile('Directory volume', 'Waiting for refresh', 'notice'), tile('Single-file subPath', 'Original file mounted'))],
            actions: [{ label: 'Read the directory mount', to: 'directory' }, { label: 'Read the subPath mount', to: 'subpath' }],
          },
          directory: {
            title: 'The directory mount has the new file',
            explanation: 'The projected file eventually refreshes. This example app sees it because it reads the file again. An application that caches the content still needs an application reload or a restart.',
            output: 'cat /config/APP_MESSAGE → Hello, operators!',
            panels: [panel('File after refresh', tile('Directory mount', 'Hello, operators!', 'healthy'), tile('App reads on every request', 'New greeting visible', 'healthy'))],
          },
          subpath: {
            title: 'The subPath mount still reads the original',
            explanation: 'The existing single-file mount does not follow ConfigMap updates. Replace the Pod or mount the whole directory and teach the app to read the file from there.',
            output: 'cat /app/greeting.txt → Hello, team!',
            panels: [panel('File after refresh', tile('Single-file subPath', 'Hello, team!', 'notice'), tile('New ConfigMap value', 'Hello, operators!', 'healthy'))],
          },
        },
      },
      {
        title: 'Fix a missing Secret',
        frames: {
          start: {
            title: 'The next release needs a new credential',
            explanation: 'The new hello Pod declares a required Secret named hello-api, with key token. The Secret does not exist in its namespace. Decide where to look first.',
            output: 'hello new Pod · 0/1 · CreateContainerConfigError',
            panels: [panel('Deployment', tile('Old Pod', 'Ready', 'healthy'), tile('New Pod', 'Waiting · config error', 'blocked'))],
            actions: [{ label: 'Read Pod events', to: 'events' }, { label: 'Read the new container logs', to: 'logs' }],
          },
          logs: {
            title: 'The container has yet to start',
            explanation: 'There are no app logs from this container yet. Use the Pod’s Events to learn which required object or key Kubernetes could not find.',
            command: `${cli} logs pod/HELLO_NEW_POD -c web`,
            output: 'Container waiting to start: CreateContainerConfigError',
            panels: [panel('Evidence', tile('Application logs', 'No process started', 'notice'))],
            actions: [{ label: 'Read Pod events', to: 'events' }],
          },
          events: {
            title: 'Events identify the missing resource',
            explanation: 'The new Pod and referenced Secret must be in the same namespace. Have the approved credential workflow create the correct Secret and key. Inspect the resource name and metadata without printing the credential.',
            command: `${cli} describe pod HELLO_NEW_POD
${cli} get secret hello-api`,
            output: 'Warning Failed · secret "hello-api" not found',
            panels: [panel('Required configuration', tile('hello-api', 'Missing · kubeplay-lab', 'blocked'), tile('Required key', 'token · value hidden'))],
            actions: [{ label: 'Restore the required Secret', to: 'fixed' }],
          },
          fixed: {
            title: 'The rollout can continue',
            explanation: 'The kubelet can configure the new container once the required Secret exists. Verify rollout status and readiness. If a running container already received an old token through an environment variable, rotate it with a controlled rollout.',
            command: `${cli} rollout status deployment/hello`,
            output: 'New Pod Ready · Secret value is never shown',
            panels: [panel('Deployment', tile('New Pod', 'Ready', 'healthy'), tile('hello-api', 'Present · token value hidden'))],
          },
        },
      },
    ],
  },
  recap: {
    title: 'Choose how settings reach the app',
    takeaways: [
      { title: 'Read at startup', description: 'Use environment variables when a deploy or controlled restart is the expected way to pick up changes.' },
      { title: 'Read from a file', description: 'Mount the whole volume for eventual updates. The application needs to reread or reload the contents.' },
      { title: 'Handle credentials carefully', description: 'Use Secrets or a dedicated external secret system, restrict access, and confirm the cluster encrypts Secret data at rest.' },
    ],
    details: [
      { title: 'Wire a ConfigMap key into hello', description: 'This container spec excerpt expects a ConfigMap named hello-settings in the same namespace. The app already reads APP_MESSAGE when it starts.', code: `env:
  - name: APP_MESSAGE
    valueFrom:
      configMapKeyRef:
        name: hello-settings
        key: APP_MESSAGE`, source: { title: 'Use a ConfigMap in a Pod', href: docs } },
      { title: 'Rotate a Secret without printing it', description: 'Update the managed Secret through your credential workflow, roll out new consumers if they use environment variables, and verify successful authentication without logging the value. Mounted Secret volumes refresh eventually, except subPath mounts. Coordinate credential overlap when your provider supports it.', source: { title: 'Kubernetes Secrets', href: secrets } },
    ],
  },
  questions: [
    { prompt: 'Which object should hold a non-sensitive greeting?', choices: ['ConfigMap', 'EndpointSlice', 'Secret'], correct: 0, explanation: 'A ConfigMap holds ordinary application settings such as a message or feature flag.' },
    { prompt: 'A running container reads an old ConfigMap value from an environment variable. What updates it?', choices: ['Wait for the kubelet file refresh', 'Roll out a new Pod', 'Change the Service selector'], correct: 1, hint: 'How does the container receive environment variables?', explanation: 'The environment is populated when the container starts. A replacement receives the current value.' },
    { prompt: 'Which mount can receive eventual ConfigMap updates in an existing Pod?', choices: ['A file mounted with subPath', 'An environment variable', 'A normal ConfigMap volume mount'], correct: 2, explanation: 'A normal projected volume can be refreshed. subPath mounts and environment variables do not update in this way.' },
    { prompt: 'A Secret contains base64-encoded data. What security property does that provide?', choices: ['Encoding only', 'Encryption at rest', 'Access control'], correct: 0, explanation: 'Base64 is an encoding. Encryption at rest and access controls require separate configuration.' },
  ],
  quizSubtitle: 'Predict when configuration changes reach an app and how to inspect missing credentials.',
  docs,
  docsLabel: 'Kubernetes ConfigMaps',
  note: 'These simulated experiments extend hello with illustrative ConfigMap and Secret references. Commands show how to investigate those resources on a cluster.',
}
