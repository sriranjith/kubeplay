import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { ComponentType } from 'react'
import { ArchitectureLab } from './ArchitectureLab'
import { Icon } from './Icon'
import { KnowledgeCheck } from './KnowledgeCheck'
import type { QuizQuestion } from './KnowledgeCheck'
import { PodLab, podQuestions } from './PodLab'
import { PodBasics, PodRecap } from './PodGuide'
import { questions as architectureQuestions } from './architecture'
import { LessonBasics, LessonLab, LessonRecap } from './lessons/LessonLab'
import { LessonMechanics, LessonOpening, WorkedExample } from './lessons/LessonReading'
import { lessonReading } from './lessons/reading'
import { deployments } from './lessons/deployments'
import { configuration } from './lessons/configuration'
import { jobs } from './lessons/jobs'
import { networking } from './lessons/networking'
import { permissions } from './lessons/permissions'
import { reliability } from './lessons/reliability'
import { scheduling } from './lessons/scheduling'
import { statefulsets } from './lessons/statefulsets'
import { storage } from './lessons/storage'
import { troubleshooting } from './lessons/troubleshooting'
import { challengeLab, challenges } from './lessons/production/challenges'
import { delivery } from './lessons/production/delivery'
import { security } from './lessons/production/security'
import { gateway } from './lessons/production/gateway'
import { observability } from './lessons/production/observability'
import { maintenance } from './lessons/production/maintenance'
import { operators } from './lessons/production/operators'
import { incident } from './lessons/production/incident'
import type { LessonContent, LessonIcon } from './lessons/types'
import { practiceStages } from './practice/workflow'
import { onCallPath, productionMapPath, sitePath, usesLivePractice } from './sitePath'

const Practice = lazy(() => import('./practice/Practice').then(({ Practice }) => ({ default: Practice })))
const OnCall = lazy(() => import('./on-call/OnCall').then(({ OnCall }) => ({ default: OnCall })))
const ProductionMap = lazy(() => import('./production-map/ProductionMap').then(({ ProductionMap }) => ({ default: ProductionMap })))

type LessonPage = {
  title: string
  href: string
  icon: LessonIcon
  number: string
  heading: string
  emphasis: string
  intro: string
  minutes: number
  Activity?: ComponentType
  curriculum?: LessonContent
  questions: readonly QuizQuestion[]
  quizSubtitle: string
  docs: string
  docsLabel: string
  note: string
}

function interactivePage(slug: string, number: string, curriculum: LessonContent): LessonPage {
  return { ...curriculum, href: sitePath(`?lesson=${slug}`), number, curriculum }
}

const lessons = {
  architecture: {
    title: 'Architecture',
    href: sitePath('?lesson=architecture'),
    icon: 'network',
    number: '01',
    heading: 'Meet the',
    emphasis: 'cluster.',
    intro: 'The control plane makes decisions. Worker nodes run your apps. Follow a deployment to see how they work together.',
    minutes: 8,
    Activity: ArchitectureLab,
    questions: architectureQuestions,
    quizSubtitle: 'Match each job to the component that does it.',
    docs: 'https://kubernetes.io/docs/concepts/overview/components/',
    docsLabel: 'Kubernetes components',
    note: 'The lab traces one path through a simplified cluster. Explore traffic and availability in later lessons.',
  },
  pods: {
    title: 'Pods & Containers',
    href: sitePath('?lesson=pods'),
    icon: 'cube',
    number: '02',
    heading: 'Inside a',
    emphasis: 'Pod.',
    intro: 'You’ve seen how Kubernetes starts a Pod. Now look inside one to see how its containers talk to each other and what Kubernetes does when something stops.',
    minutes: 10,
    Activity: PodLab,
    questions: podQuestions,
    quizSubtitle: 'Check what containers share and what happens when a Pod is replaced.',
    docs: 'https://kubernetes.io/docs/concepts/workloads/pods/',
    docsLabel: 'Kubernetes Pods',
    note: 'The lab pauses each event so you can inspect it. Kubernetes handles these events automatically in a real cluster.',
  },
  deployments: interactivePage('deployments', '03', deployments),
  networking: interactivePage('networking', '04', networking),
  storage: interactivePage('storage', '05', storage),
  reliability: interactivePage('reliability', '06', reliability),
  configuration: interactivePage('configuration', '07', configuration),
  jobs: interactivePage('jobs', '08', jobs),
  troubleshooting: interactivePage('troubleshooting', '09', troubleshooting),
  permissions: interactivePage('permissions', '10', permissions),
  scheduling: interactivePage('scheduling', '11', scheduling),
  statefulsets: interactivePage('statefulsets', '12', statefulsets),
  delivery: interactivePage('delivery', '13', delivery),
  security: interactivePage('security', '14', security),
  gateway: interactivePage('gateway', '15', gateway),
  observability: interactivePage('observability', '16', observability),
  maintenance: interactivePage('maintenance', '17', maintenance),
  operators: interactivePage('operators', '18', operators),
  incident: interactivePage('incident', '19', incident),
} satisfies Record<string, LessonPage>

type LessonId = keyof typeof lessons
type Workspace = 'practice' | 'on-call' | 'production-map'
const availableLessons = Object.keys(lessons) as LessonId[]
const guidedLessons = availableLessons.filter((id) => practiceStages.some(({ lesson }) => lesson === id))
const followOnLessons = availableLessons.filter((id) => hasChallenge(id) && !guidedLessons.includes(id))
const productionLessons = availableLessons.filter((id) => !hasChallenge(id))
const totalLessons = availableLessons.length
const lessonGroups = [
  { title: 'Concept lessons', ids: guidedLessons },
  { title: 'Day-to-day operations', ids: followOnLessons },
  { title: 'Production workflows', ids: productionLessons },
]

function hasChallenge(id: LessonId): id is keyof typeof challenges {
  return id in challenges
}

function completionKey(id: LessonId) {
  return `kubeplay.${id}.completed`
}

function readCompletion() {
  try {
    return availableLessons.filter((id) => localStorage.getItem(completionKey(id)) === 'yes')
  } catch {
    return []
  }
}

function Brand({ mobile = false }: { mobile?: boolean }) {
  return (
    <a className={mobile ? 'mobile-brand brand' : 'brand'} href={sitePath()}>
      <span className="brand-icon"><Icon name="logo" size={mobile ? 20 : 24} /></span>
      <span>kubeplay<span className="brand-period">.</span></span>
    </a>
  )
}

function LessonLinks({ current, completed, ids }: { current: LessonId | null; completed: LessonId[]; ids: LessonId[] }) {
  return ids.map((id) => (
    <a className="lesson-link" href={lessons[id].href} aria-current={id === current ? 'page' : undefined} key={id}>
      <Icon name={lessons[id].icon} />
      <span>{lessons[id].title}</span>
      {completed.includes(id) ? <span className="lesson-check"><Icon name="check" size={15} /><span className="sr-only">Completed</span></span> : id === current ? <span className="current-dot" /> : null}
    </a>
  ))
}

function LessonGroups({ current, completed }: { current: LessonId | null; completed: LessonId[] }) {
  return lessonGroups.map(({ title, ids }) => (
    <div className="lesson-group" key={title}>
      <p className="eyebrow sidebar-label">{title}</p>
      <LessonLinks current={current} completed={completed} ids={ids} />
    </div>
  ))
}

function WorkspaceLinks({ current }: { current?: Workspace }) {
  return <>
    <a className="lesson-link" href={productionMapPath()} aria-current={current === 'production-map' ? 'page' : undefined}><Icon name="network" /><span>Production map</span></a>
    <a className="lesson-link on-call-link" href={onCallPath()} aria-current={current === 'on-call' ? 'page' : undefined}><Icon name="bolt" /><span>Kubeplay On Call</span></a>
  </>
}

function Roadmap({ current, completed, workspace }: { current: LessonId | null; completed: LessonId[]; workspace?: Workspace }) {
  const navigation = useRef<HTMLElement>(null)

  useEffect(() => {
    const nav = navigation.current
    const active = nav?.querySelector('[aria-current="page"]')
    if (!nav || !active) return
    const bottom = active.getBoundingClientRect().bottom - nav.getBoundingClientRect().bottom
    if (bottom > 0) nav.scrollTop += bottom + 12
  }, [current, workspace])

  return (
    <aside className="sidebar" aria-label="Learning path">
      <Brand />
      <nav ref={navigation} className="roadmap" aria-label="Lessons">
        <a className="lesson-link practice-link" href={sitePath()} aria-current={workspace === 'practice' ? 'page' : undefined}><Icon name="terminal" /><span>Guided practice</span></a>
        <WorkspaceLinks current={workspace} />
        <LessonGroups current={current} completed={completed} />
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-progress"><span>Quiz progress</span><strong>{completed.length} / {totalLessons}</strong></div>
        <div className="progress-track" role="progressbar" aria-label="Quiz progress" aria-valuenow={completed.length} aria-valuemin={0} aria-valuemax={totalLessons}><span style={{ width: `${completed.length / totalLessons * 100}%` }} /></div>
        <a className="docs-link" href={current ? lessons[current].docs : 'https://kubernetes.io/docs/reference/kubectl/'} target="_blank" rel="noreferrer"><Icon name="book" size={16} /> Kubernetes docs <Icon name="external" size={15} /></a>
      </div>
    </aside>
  )
}

export function App() {
  const [completed, setCompleted] = useState(readCompletion)
  const params = new URLSearchParams(window.location.search)
  const map = params.get('map') === 'production'
  const onCall = params.get('on-call') === 'checkout'
  const requested = params.get('lesson')
  const selected = map || onCall ? undefined : availableLessons.find((id) => id === requested)
  const workspace: Workspace | undefined = map ? 'production-map' : onCall ? 'on-call' : selected ? undefined : 'practice'
  const current = selected ?? 'architecture'
  const lesson: LessonPage = lessons[current]
  const reading = lessonReading[current]
  const challenge = hasChallenge(current) ? challenges[current] : undefined
  const nextId = availableLessons[availableLessons.indexOf(current) + 1]
  const nextLesson = nextId ? lessons[nextId] : undefined
  const complete = completed.includes(current)
  const { Activity, curriculum } = lesson
  const pageTitle = map ? 'Production map' : onCall ? 'On Call' : selected ? lesson.title : 'Guided practice'
  const linkedPractice = practiceStages.find(({ lesson: id }) => id === selected)

  useEffect(() => {
    document.title = `Kubeplay — ${pageTitle}`
  }, [pageTitle])

  function completeLesson() {
    setCompleted((previous) => previous.includes(current) ? previous : [...previous, current])
    try { localStorage.setItem(completionKey(current), 'yes') } catch { /* This page still tracks completion. */ }
  }

  return (
    <div className="app" id="top">
      <a className="skip-link" href="#main">Skip to content</a>
      <Roadmap current={selected ?? null} completed={completed} workspace={workspace} />
      <div className="page">
        <header className="topbar">
          <Brand mobile />
          <div className="breadcrumb"><span>Learn</span><Icon name="chevron" size={13} /><strong>{pageTitle}</strong></div>
          {selected ? <a className="top-quiz" href="#knowledge-check"><Icon name="target" size={17} /> Quick check</a>
            : workspace === 'practice' && usesLivePractice(params.get('mode')) && <a className="top-quiz" href="#local-setup"><Icon name="terminal" size={17} /> Local setup</a>}
        </header>
        <details className="practice-mobile-lessons"><summary>Browse lessons</summary><nav className="mobile-lessons" aria-label="Lessons"><WorkspaceLinks current={workspace} /><LessonGroups current={selected ?? null} completed={completed} /></nav></details>
        <main id="main" className="content">
          {map ? <Suspense fallback={<p role="status">Loading the production map…</p>}><ProductionMap /></Suspense>
            : onCall ? <Suspense fallback={<p role="status">Loading the on-call shift…</p>}><OnCall shared={params.get('replay') === '1'} /></Suspense> : selected ? <>
          <div className="hero">
            <p className="eyebrow hero-kicker"><span /> Lesson {lesson.number}</p>
            <h1>{lesson.heading} <em>{lesson.emphasis}</em></h1>
            <p className="intro">{lesson.intro}</p>
            <div className="lesson-meta"><span><Icon name="clock" size={15} /> {lesson.minutes} min</span>{complete && <span className="complete"><Icon name="check" size={15} /> Completed</span>}</div>
            <div className="hero-actions">
              {linkedPractice && <a className="continue-link" href={sitePath(`?practice=${linkedPractice.id}#workbench`)}>Practice with kubectl<Icon name="terminal" size={16} /></a>}
              <a className="continue-link" href="#lab">Jump to the lab<Icon name="arrow" size={16} /></a>
              {challenge && <a className="continue-link" href="#production-challenge">Try the production challenge<Icon name="bolt" size={16} /></a>}
              {selected === 'incident' && <a className="continue-link" href={onCallPath()}>Start the on-call shift<Icon name="bolt" size={16} /></a>}
              {selected === 'architecture' && <a className="continue-link" href={productionMapPath()}>Explore the production map<Icon name="network" size={16} /></a>}
              {complete && nextLesson && <a className="continue-link" href={nextLesson.href}>Continue to {nextLesson.title}<Icon name="arrow" size={16} /></a>}
            </div>
          </div>
          <LessonOpening opening={reading.opening} />
          {current === 'pods' && <PodBasics />}
          {curriculum && <LessonBasics basics={curriculum.basics} />}
          {Activity ? <Activity /> : curriculum && <LessonLab lab={curriculum.lab} icon={curriculum.icon} />}
          <WorkedExample example={reading.example} />
          {current === 'pods' && <PodRecap />}
          {curriculum && <LessonRecap recap={curriculum.recap} />}
          <LessonMechanics details={challenge ? [...reading.details, challenge.mechanism] : reading.details} />
          {challenge && <LessonLab id="production-challenge" lab={challengeLab(challenge)} icon={lesson.icon} />}
          <KnowledgeCheck questions={lesson.questions} title={lesson.title} subtitle={lesson.quizSubtitle} nextLesson={nextLesson} onComplete={completeLesson} />
          <footer className="page-footer"><p>{lesson.note}</p><a href={lesson.docs} target="_blank" rel="noreferrer">{lesson.docsLabel} <Icon name="external" size={14} /></a></footer>
          </> : <Suspense fallback={<p role="status">Loading guided practice…</p>}>
            <Practice stageId={params.get('practice')} mode={params.get('mode')} lessonGroups={[
              { title: 'Keep working with hello', lessons: followOnLessons.map((id) => lessons[id]) },
              { title: 'Production workflows', lessons: productionLessons.map((id) => lessons[id]) },
            ]} />
          </Suspense>}
        </main>
      </div>
    </div>
  )
}
