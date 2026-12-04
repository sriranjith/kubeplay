import { Icon } from '../Icon'
import type { LessonReading } from './reading'

export function LessonOpening({ opening }: { opening: LessonReading['opening'] }) {
  return (
    <section className="lesson-opening" aria-labelledby="lesson-opening-title">
      <h2 id="lesson-opening-title">{opening.title}</h2>
      <p>{opening.text}</p>
    </section>
  )
}

export function WorkedExample({ example }: { example: LessonReading['example'] }) {
  return (
    <section className="worked-example" aria-labelledby="worked-example-title">
      <h2 id="worked-example-title">{example.title}</h2>
      <p>{example.task}</p>
      <pre className="lesson-code" tabIndex={0} aria-label="Example commands"><code>{example.command}</code></pre>
      <details className="pod-extra worked-result">
        <summary>See the output and what to look for</summary>
        <pre className="lesson-sample" tabIndex={0} aria-label="Example output"><code>{example.output}</code></pre>
        <dl>
          {example.clues.map(({ label, text }) => <div key={label}><dt>{label}</dt><dd>{text}</dd></div>)}
        </dl>
      </details>
    </section>
  )
}

export function LessonMechanics({ details }: { details: LessonReading['details'] }) {
  return (
    <section className="lesson-mechanics" aria-labelledby="lesson-mechanics-title">
      <h2 id="lesson-mechanics-title">How this behaves in a real cluster</h2>
      {details.map(({ title, text, source }) => (
        <details className="pod-extra" key={title}>
          <summary>{title}</summary>
          <p>{text}</p>
          <a className="lesson-source" href={source.href} target="_blank" rel="noreferrer">{source.title}<Icon name="external" size={13} /></a>
        </details>
      ))}
    </section>
  )
}
