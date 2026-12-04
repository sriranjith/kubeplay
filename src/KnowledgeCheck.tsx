import { useState } from 'react'
import { Icon } from './Icon'

export type QuizQuestion = {
  prompt: string
  choices: readonly string[]
  correct: number
  explanation: string
  hint?: string
}

export function KnowledgeCheck({ questions, title, subtitle, nextLesson, onComplete }: {
  questions: readonly QuizQuestion[]
  title: string
  subtitle: string
  nextLesson?: { href: string; title: string }
  onComplete: () => void
}) {
  const [index, setIndex] = useState(0)
  const [answer, setAnswer] = useState<number | null>(null)
  const [finished, setFinished] = useState(false)
  const question = questions[index]
  const correct = answer === question.correct

  function advance() {
    if (index === questions.length - 1) {
      setFinished(true)
      onComplete()
    } else {
      setIndex(index + 1)
    }
    setAnswer(null)
  }

  return (
    <section id="knowledge-check" className="knowledge" aria-labelledby="quiz-title">
      <header><span className="section-icon quiz-icon"><Icon name="target" size={21} /></span><div><h2 id="quiz-title">Quick check</h2><p>{subtitle}</p></div></header>
      <div className="quiz-body" aria-live="polite">
        {finished ? <><h3>{title} lesson complete!</h3><div className="quiz-choices">{nextLesson && <a className="primary-button" href={nextLesson.href}>Next lesson · {nextLesson.title}<Icon name="arrow" size={16} /></a>}<button className="outline-button" onClick={() => { setIndex(0); setFinished(false) }}>Play again <Icon name="refresh" size={15} /></button></div></> : (
          <>
            <p className="eyebrow step-label">Question {index + 1} of {questions.length}</p>
            <h3>{question.prompt}</h3>
            <div className="quiz-choices">
              {question.choices.map((choice, position) => <button className="outline-button" data-result={answer === position ? (correct ? 'correct' : 'incorrect') : undefined} aria-pressed={answer === position} key={choice} onClick={() => setAnswer(position)}>{choice}</button>)}
            </div>
            {answer !== null && <p className="quiz-feedback">{correct ? question.explanation : question.hint ?? 'Try another component.'}</p>}
            {correct && <button className="primary-button" onClick={advance}>{index === questions.length - 1 ? 'Finish lesson' : 'Next question'} <Icon name="arrow" size={16} /></button>}
          </>
        )}
      </div>
    </section>
  )
}
