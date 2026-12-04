import type { ComponentProps } from 'react'
import type { Icon } from '../Icon'
import type { QuizQuestion } from '../KnowledgeCheck'

export type LessonIcon = ComponentProps<typeof Icon>['name']
export type Tone = 'healthy' | 'notice' | 'blocked' | 'idle'

type Tile = {
  name: string
  detail: string
  tone: Tone
}

type Panel = {
  title: string
  tiles: readonly Tile[]
}

export type Frame = {
  title: string
  explanation: string
  command?: string
  output: string
  panels: readonly Panel[]
  actions?: readonly { label: string; to: string }[]
}

export type Experiment = {
  title: string
  frames: Readonly<Record<string, Frame>> & { start: Frame }
}

type Note = {
  title: string
  description: string
}

type Reference = {
  title: string
  href: string
}

export type LessonContent = {
  title: string
  icon: LessonIcon
  heading: string
  emphasis: string
  intro: string
  minutes: number
  level: 'Beginner' | 'Intermediate'
  basics: { title: string; terms: readonly (Note & { icon: LessonIcon })[]; connection: string }
  lab: { title: string; prompt: string; diagram: string; experiments: readonly Experiment[] }
  recap: {
    title: string
    takeaways: readonly Note[]
    details: readonly (Note & { code?: string; source: Reference })[]
  }
  questions: readonly QuizQuestion[]
  quizSubtitle: string
  docs: string
  docsLabel: string
  note: string
}
