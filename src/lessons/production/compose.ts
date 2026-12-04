import type { LessonReading } from '../reading'
import type { Frame, LessonContent, Tone } from '../types'

type Terms = LessonContent['basics']['terms']
type Detail = LessonContent['recap']['details'][number]
type Questions = LessonContent['questions']

type ProductionLesson = {
  title: string
  icon: LessonContent['icon']
  heading: string
  emphasis: string
  intro: string
  minutes: number
  opening: LessonReading['opening']
  terms: Terms
  connection: string
  lab: LessonContent['lab']
  example: LessonReading['example']
  takeaways: LessonContent['recap']['takeaways']
  details: readonly [Detail, ...Detail[]]
  questions: Questions
  quizSubtitle: string
}

export function productionLesson(spec: ProductionLesson): [LessonContent, LessonReading] {
  const { opening, terms, connection, example, takeaways, details, ...content } = spec
  return [{
    ...content,
    basics: { title: 'How the pieces fit', terms, connection },
    recap: { title: 'What to look for on a real cluster', takeaways, details: [] },
    docs: details[0].source.href,
    docsLabel: details[0].source.title,
    note: 'The lab shows simulated commands and responses. Review your cluster context and its components before trying changes on a live cluster.',
  }, {
    opening,
    example,
    details: details.map(({ title, description, source }) => ({ title, text: description, source })),
  }]
}

export function state(
  title: string, explanation: string, command: string, output: string,
  observations: readonly (readonly [string, string, Tone])[],
  actions?: Frame['actions'],
): Frame {
  return {
    title, explanation, command, output, actions,
    panels: [{ title: 'What you can observe', tiles: observations.map(([name, detail, tone]) => ({ name, detail, tone })) }],
  }
}

export function reference(title: string, href: string) {
  return { title, href }
}
