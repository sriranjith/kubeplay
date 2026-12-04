import { panel, tile } from './fixtures'
import type { Experiment } from './types'

export const shutdownDocs = 'https://kubernetes.io/docs/tutorials/services/pods-and-endpoint-termination-flow/'

export const gracefulShutdown: Experiment = {
  title: 'Finish in-flight requests',
  frames: {
    start: {
      title: 'A rollout is about to replace a busy Pod',
      explanation: 'The old hello Pod is already serving a request that needs 12 more seconds. The new Pod is ready. Predict what happens to the existing request and to the next one after termination starts.',
      output: 'Old hello Pod: ready=true · 1 request in progress',
      panels: [
        panel('Service hello', tile('Old Pod', 'Ready · handling a 12-second request', 'healthy'), tile('New Pod', 'Ready · available for new requests', 'healthy')),
      ],
      actions: [{ label: 'Start terminating the old Pod', to: 'terminating' }],
    },
    terminating: {
      title: 'New traffic moves on while the old request drains',
      explanation: 'Once the endpoint update is reflected in routing, new requests go to the ready replacement in this example. The old Pod stops taking new work when it receives its stop signal. Its existing connection can still finish if the app handles shutdown and has enough time.',
      command: 'kubectl -n kubeplay-lab get endpointslices -l kubernetes.io/service-name=hello -o yaml',
      output: 'Old endpoint: ready=false · serving=true · terminating=true',
      panels: [
        panel('EndpointSlice', tile('Old endpoint', 'Terminating · not ready for normal traffic', 'notice'), tile('New endpoint', 'Ready · receives the next request', 'healthy')),
        panel('Existing request', tile('Old Pod', '12 seconds of work left', 'notice')),
      ],
      actions: [{ label: 'Try a 5-second grace period', to: 'short' }, { label: 'Try a 30-second grace period', to: 'enough' }],
    },
    short: {
      title: 'The request is cut off before it finishes',
      explanation: 'The grace period expires before the old app can send its response. The runtime force-stops the remaining process. The new Pod can serve new traffic, while this particular client sees an interrupted connection.',
      output: '5 seconds elapsed · old request interrupted · new requests still served',
      panels: [
        panel('Request outcomes', tile('In-flight request', 'Connection interrupted', 'blocked'), tile('Next request', 'Handled by the new Pod', 'healthy')),
      ],
    },
    enough: {
      title: 'The old Pod finishes its last request',
      explanation: 'The app completes its request in 12 seconds and exits before the 30-second grace period ends. The new Pod serves the next request. In production, include any preStop time in the budget and verify with real traffic.',
      output: '12 seconds elapsed · response sent · old process exits cleanly',
      panels: [
        panel('Request outcomes', tile('In-flight request', 'Response delivered by the old Pod', 'healthy'), tile('Next request', 'Handled by the new Pod', 'healthy')),
      ],
    },
  },
}
