import { districts } from './stops'
import type { StopId } from './stops'

type Check = { prompt: string; choices: readonly [string, string]; correct: 0 | 1; feedback: string }
type Evidence = { signal: string; decision: string; check?: Check }
type Route = {
  title: string
  description: string
  path: readonly StopId[]
  evidence?: Partial<Record<StopId, Evidence>>
}

export const routes = {
  all: {
    title: 'Whole system',
    description: 'Explore four paths that meet at the running workload. Start at Git or jump straight to the boundary you need.',
    path: districts.flatMap(({ ids }) => ids),
  },
  release: {
    title: 'Ship a release',
    description: 'Promote checkout v2 from a tested image to 5% of customer traffic. Follow both the desired state and the evidence that promotion is safe.',
    path: ['source', 'delivery', 'api', 'controllers', 'schedule', 'start', 'ready', 'route', 'observe', 'recover'],
    evidence: {
      source: { signal: 'CI passed and the staging request succeeded using the pinned v2 digest.', decision: 'Promote that digest into the production canary overlay.' },
      delivery: { signal: 'The rendered diff changes one image. Canary remains at zero traffic.', decision: 'Merge the workload change and check that the delivery controller saw the intended source revision.' },
      api: { signal: 'Server-side dry run accepted the Deployment update.', decision: 'After reconciliation, confirm that the new ReplicaSet can create compliant Pods.' },
      controllers: { signal: 'The current generation is observed and the new ReplicaSet has one Pod.', decision: 'Follow that Pod rather than the still-healthy old revision.' },
      schedule: { signal: 'PodScheduled=True; the canary was bound to worker-b.', decision: 'Inspect image pull and startup on the assigned worker.' },
      start: { signal: 'The new container is Running with zero restarts.', decision: 'Verify readiness and a request through its intended frontend before increasing exposure.' },
      ready: { signal: 'The new endpoint is Ready and a synthetic request passed.', decision: 'Send a small share of live traffic when the rollout gate is ready.' },
      route: { signal: 'The current route is accepted with stable/canary at 95/5.', decision: 'Wait for meaningful traffic volume and compare the two revisions.' },
      observe: {
        signal: 'Stable: 2 errors in 1,900 requests. Canary: 22 errors in 100 requests.',
        decision: 'The canary fails the release gate. Remove its live traffic and keep the Pods for diagnosis.',
        check: { prompt: 'Which comparison should drive promotion?', choices: ['Errors split by backend', 'The total number of Ready Pods'], correct: 0, feedback: 'Backend-level request outcomes expose a bad canary even when the stable majority and readiness both look healthy.' },
      },
      recover: { signal: 'Stable/canary is 100/0 and fresh customer samples return to the stable baseline.', decision: 'Record the rollout outcome, retain evidence, and add a regression check before the next attempt.' },
    },
  },
  request: {
    title: 'Trace a 503',
    description: 'A customer can connect but checkout returns 503 on some requests. Follow the request boundary by boundary, then trace the failure back to its source.',
    path: ['edge', 'route', 'service', 'ready', 'dependency', 'delivery', 'observe'],
    evidence: {
      edge: { signal: 'DNS resolves, TLS verifies, and the gateway returns HTTP 503.', decision: 'Find the matching host and path on the listener before checking backends.' },
      route: {
        signal: 'The route is Accepted and ResolvedRefs=True for both backends.',
        decision: 'Inspect the ready endpoints available to the affected backend.',
        check: { prompt: 'What is the most useful next check?', choices: ['Rotate the TLS certificate', 'Inspect the canary EndpointSlice'], correct: 1, feedback: 'TLS already succeeded. A valid route and Service reference can still point to zero ready endpoints.' },
      },
      service: { signal: 'The canary Service selector and port match. Its one endpoint is unready.', decision: 'Inspect the selected Pod’s readiness Events and app logs.' },
      ready: { signal: 'The Pod is Running. Its /readyz endpoint returns 503 when inventory cannot resolve.', decision: 'Check the same lookup from the workload network context.' },
      dependency: { signal: 'The v2 Pods are selected by an egress policy that omitted the DNS path.', decision: 'Restore the scoped DNS rule appropriate for the cluster. Verify the intended path and a blocked destination independently.' },
      delivery: { signal: 'The reviewed policy fix is in the owning source and the delivery controller applied it.', decision: 'Watch the canary EndpointSlice become ready, then verify real requests.' },
      observe: { signal: 'Canary requests succeed in a fresh window and the customer 503s are back at baseline.', decision: 'Add a rollout check that exercises the dependency through the real request path.' },
    },
  },
  drain: {
    title: 'Drain a worker',
    description: 'worker-a needs maintenance. Preserve checkout availability and check whether a data workload can move before the maintenance window proceeds.',
    path: ['maintain', 'scale', 'schedule', 'storage', 'ready', 'observe', 'recover'],
    evidence: {
      maintain: {
        signal: 'Six checkout Pods are healthy. The PDB requires six. Allowed disruptions is zero.',
        decision: 'Hold the drain while you find replacement headroom.',
        check: { prompt: 'What should happen before retrying the eviction?', choices: ['Wait for an extra eligible replica to become Ready', 'Raise the HPA maximum and begin the drain immediately'], correct: 0, feedback: 'A configured maximum does not create a Ready replica. Check allowedDisruptions after the replacement starts.' },
      },
      scale: { signal: 'This cluster’s owner can raise the temporary minimum to seven, but the new Pod is Pending.', decision: 'Check which workers have the requested resources and topology.' },
      schedule: { signal: 'Existing workers outside worker-a cannot fit the replacement. The planned spare worker can.', decision: 'Bring eligible capacity online and watch the Pod bind away from the target worker.' },
      storage: { signal: 'The separate inventory cache has a bound zonal claim.', decision: 'Confirm another worker can mount that volume in its current zone and validate workload-specific failover safety.' },
      ready: { signal: 'Checkout has seven Ready replicas. The PDB now allows one disruption.', decision: 'Drain the worker using the normal eviction path, then wait for workload recovery.' },
      observe: { signal: 'Availability and checkout error rate stay within the configured targets.', decision: 'Check these signals again after maintenance and after returning the worker to service.' },
      recover: { signal: 'The updated worker has rejoined and customer traffic is healthy.', decision: 'Remove temporary capacity settings through their owners and record any topology or budget constraints discovered.' },
    },
  },
} satisfies Record<string, Route>

export type RouteId = keyof typeof routes
export const routeIds = Object.keys(routes) as RouteId[]
export function getRoute(route: RouteId): Route {
  return routes[route]
}

export const connections: Record<StopId, { stop: StopId; label: string }> = {
  source: { stop: 'delivery', label: 'Send the digest to delivery' },
  delivery: { stop: 'api', label: 'Check what admission accepts' },
  api: { stop: 'controllers', label: 'See who acts on the stored object' },
  controllers: { stop: 'schedule', label: 'Follow a newly created Pod' },
  schedule: { stop: 'start', label: 'Follow an assigned Pod to startup' },
  storage: { stop: 'schedule', label: 'Trace a placement constraint' },
  start: { stop: 'ready', label: 'Check whether the app can serve' },
  ready: { stop: 'service', label: 'See what the Service can forward to' },
  edge: { stop: 'route', label: 'Read the matching route' },
  route: { stop: 'service', label: 'Inspect the route’s backend' },
  service: { stop: 'ready', label: 'Trace an unready endpoint' },
  dependency: { stop: 'observe', label: 'Verify the customer impact' },
  observe: { stop: 'recover', label: 'Verify and record recovery' },
  scale: { stop: 'schedule', label: 'Trace a Pending replica' },
  maintain: { stop: 'storage', label: 'Check data placement' },
  recover: { stop: 'source', label: 'Close the loop back in Git' },
}
