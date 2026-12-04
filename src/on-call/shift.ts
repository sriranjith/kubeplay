export const commands = {
  pods: { label: 'Pod health', text: 'kubectl -n storefront get pods -l app=checkout -L track' },
  route: { label: 'Route status', text: 'kubectl -n storefront describe httproute checkout' },
  events: { label: 'Events', text: 'kubectl -n storefront get events --sort-by=.metadata.creationTimestamp' },
  logs: { label: 'Canary logs', text: 'kubectl -n storefront logs -l app=checkout,track=canary --prefix --tail=10' },
  metrics: { label: 'Edge metrics', text: 'edge metrics checkout' },
  budget: { label: 'Disruption budget', text: 'kubectl -n storefront get pdb checkout-stable' },
}

export type Command = keyof typeof commands
export type Weight = 0 | 20 | 50
export type Prediction = 'improve' | 'steady' | 'worsen'
export type ShiftEvent =
  | { type: 'inspect'; command: Command }
  | { type: 'apply'; weight: Weight; prediction: Prediction }
  | { type: 'advance' | 'drain' | 'defer' }

type Sample = { minute: number; weight: Weight; generation: number; errorRate: number }
type Entry = { minute: number; title: string; detail: string }
type TrafficChange = { previous: Weight; next: Weight; prediction: Prediction }
type Shift = {
  minute: number
  weight: Weight
  generation: number
  pending?: TrafficChange
  result?: TrafficChange & { minute: number }
  samples: Sample[]
  entries: Entry[]
  lastCommand?: { command: Command; minute: number; output: string }
  readLogs: boolean
  readBudget: boolean
  verified: boolean
  maintenance: 'scheduled' | 'blocked' | 'deferred'
}

const stableError = 0.1
const canaryError = 20.6
export const objective = 0.5
export const predictions: Record<Prediction, string> = {
  improve: 'Errors will fall', steady: 'Errors will stay about the same', worsen: 'Errors will rise',
}

function sample(minute: number, weight: Weight, generation: number): Sample {
  const errorRate = (stableError * (100 - weight) + canaryError * weight) / 100
  return { minute, weight, generation, errorRate }
}

export function clockTime(minute: number) {
  const total = 14 * 60 + minute
  return [Math.floor(total / 60) % 24, total % 60].map((value) => String(value).padStart(2, '0')).join(':')
}

export function formatRate(rate: number) {
  return `${(Math.round(rate * 10) / 10).toFixed(1)}%`
}

export function outcome(change: TrafficChange): Prediction {
  if (change.next < change.previous) return 'improve'
  return change.next > change.previous ? 'worsen' : 'steady'
}

function recentWindow(shift: Shift) {
  const latest = shift.samples.slice(-2)
  return latest.every((reading) => reading.generation === shift.generation && reading.errorRate <= objective)
}

function outputFor(command: Command, shift: Shift): string {
  switch (command) {
    case 'pods':
      return 'NAME                   READY   STATUS    TRACK\n'
        + Array.from({ length: 6 }, (_, i) => `checkout-stable-${i + 1}      1/1     Running   stable`).join('\n')
        + '\ncheckout-canary-1      1/1     Running   canary\ncheckout-canary-2      1/1     Running   canary'
    case 'route':
      return `Generation: ${shift.generation + Number(!!shift.pending)}\nDesired stable/canary: ${100 - (shift.pending?.next ?? shift.weight)}/${shift.pending?.next ?? shift.weight}\nApplied stable/canary: ${100 - shift.weight}/${shift.weight}\n${shift.pending ? 'Conditions below report the previous generation.' : 'Conditions report the current generation.'}\nAccepted: True\nResolvedRefs: True\nObserved generation: ${shift.generation}`
    case 'events':
      return ['14:02  Normal   RouteReconciled    checkout generation 7 (80/20)',
        ...(shift.result ? [`${clockTime(shift.result.minute)}  Normal   RouteReconciled    checkout generation ${shift.generation}`] : []),
        ...(shift.maintenance === 'blocked' ? ['       Warning  EvictionBlocked    worker-a: checkout-stable disruption budget'] : []),
      ].join('\n')
    case 'logs':
      return '[pod/checkout-canary-1/web] 14:02:16 checkout returned 504 inventory deadline exceeded timeout_ms=25\n[pod/checkout-canary-2/web] 14:02:17 checkout returned 504 inventory deadline exceeded timeout_ms=25'
    case 'metrics': {
      const latest = shift.samples.at(-1)!
      const window = shift.samples.slice(-2).map(({ minute, errorRate }) => `${clockTime(minute)} ${formatRate(errorRate)}`).join(' · ')
      return `Checkout HTTP errors · latest two one-minute samples\n${window}\nObjective: at most ${formatRate(objective)} errors\nStable: ${formatRate(stableError)} errors · Canary: ${latest.weight > 0 ? `${formatRate(canaryError)} errors` : 'no live requests'}\n${shift.pending ? 'New route is still pending.' : recentWindow(shift) ? 'Both samples meet the objective on the current route generation.' : 'Recovery needs two healthy samples on the current route generation.'}`
    }
    case 'budget':
      return 'NAME              MIN AVAILABLE   ALLOWED DISRUPTIONS\ncheckout-stable   6               0\nCurrent healthy: 6 · desired healthy: 6'
  }
}

export function projectShift(events: readonly ShiftEvent[]): Shift {
  const shift: Shift = {
    minute: 3, weight: 20, generation: 7,
    samples: [sample(1, 0, 6), sample(2, 20, 7), sample(3, 20, 7)],
    entries: [], readLogs: false, readBudget: false, verified: false, maintenance: 'scheduled',
  }

  function log(title: string, detail: string) {
    shift.entries.push({ minute: shift.minute, title, detail })
  }

  for (const event of events) {
    switch (event.type) {
      case 'inspect': {
        const command = event.command
        const output = outputFor(command, shift)
        shift.lastCommand = { command, minute: shift.minute, output }
        if (command === 'logs') shift.readLogs = true
        if (command === 'budget') shift.readBudget = true
        if (command === 'metrics') shift.verified = !shift.pending && recentWindow(shift)
        log(commands[command].label, command === 'metrics' && shift.verified ? 'Verified two healthy samples' : 'Inspected')
        break
      }
      case 'apply':
        shift.pending = { previous: shift.weight, next: event.weight, prediction: event.prediction }
        shift.verified = false
        log('Applied HTTPRoute', `Queued stable/canary ${100 - event.weight}/${event.weight} for reconciliation`)
        break
      case 'advance':
        shift.minute++
        if (shift.pending) {
          shift.weight = shift.pending.next
          shift.generation++
          shift.result = { ...shift.pending, minute: shift.minute }
          shift.pending = undefined
        }
        shift.samples.push(sample(shift.minute, shift.weight, shift.generation))
        log('Sampled checkout traffic', `${formatRate(shift.samples.at(-1)!.errorRate)} errors · stable/canary ${100 - shift.weight}/${shift.weight}`)
        break
      case 'drain':
        shift.maintenance = 'blocked'
        shift.readBudget = true
        log('Attempted worker drain', 'Worker cordoned; eviction refused because the PDB allows zero disruptions')
        break
      case 'defer': {
        const wasCordoned = shift.maintenance === 'blocked'
        shift.maintenance = 'deferred'
        log('Deferred worker drain', wasCordoned ? 'Returned the healthy worker to scheduling; reschedule after checking capacity and the PDB' : 'Keep capacity available; reschedule after checking the PDB')
        break
      }
    }
  }
  return shift
}

export function routeYaml(weight: Weight) {
  return `apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: checkout
  namespace: storefront
spec:
  parentRefs:
  - name: public
    namespace: edge
  hostnames: [checkout.example.test]
  rules:
  - matches:
    - path: {type: PathPrefix, value: /checkout}
    backendRefs:
    - name: checkout-stable
      port: 80
      weight: ${100 - weight}
    - name: checkout-canary
      port: 80
      weight: ${weight}`
}

export type SavedShift = { events: ShiftEvent[]; note: string }
const storageKey = 'kubeplay.on-call.checkout.v1'

function isShiftEvent(value: unknown): value is ShiftEvent {
  if (!value || typeof value !== 'object' || !('type' in value)) return false
  switch (value.type) {
    case 'inspect': return 'command' in value && typeof value.command === 'string' && Object.hasOwn(commands, value.command)
    case 'apply': return 'weight' in value && (value.weight === 0 || value.weight === 20 || value.weight === 50)
      && 'prediction' in value && typeof value.prediction === 'string' && Object.hasOwn(predictions, value.prediction)
    case 'advance':
    case 'drain':
    case 'defer': return true
    default: return false
  }
}

export function loadShift(shared: boolean): SavedShift {
  if (!shared) {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
      if (Array.isArray(saved?.events) && saved.events.every(isShiftEvent) && typeof saved.note === 'string') return saved
    } catch { /* A new shift is available when storage is unavailable. */ }
  }
  return { events: [], note: '' }
}

export function saveShift(shift: SavedShift) {
  try { localStorage.setItem(storageKey, JSON.stringify(shift)) } catch { /* The open shift remains playable. */ }
}
