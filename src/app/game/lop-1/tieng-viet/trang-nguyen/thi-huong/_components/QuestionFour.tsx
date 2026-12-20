'use client'

import { useState } from 'react'
import type { GeneratedQuestionFour } from '../_exam/question-four'
import { checkQuestionFourAnswer } from '../_lib/question-four-actions'
import { useLocalExamHistory } from './LocalExamHistory'
import TestQuestionShell from './TestQuestionShell'
import styles from './question-one.module.css'

type QuestionFourView = Omit<GeneratedQuestionFour, 'seed' | 'answerOrder'>
type AnswerOrder = Record<string, number>

export function QuestionFourCard({ question, questionSeed, testAnswer, showDebug = false }: {
  question: QuestionFourView
  questionSeed?: string
  testAnswer?: AnswerOrder
  showDebug?: boolean
}) {
  const { recordAttempt, clearAttempt, saveResponse, statusByQuestion, responsesByQuestion, examGrades, examActive, reviewWrongOnly } = useLocalExamHistory()
  const saved = responsesByQuestion[4]
  const [answerOrder, setAnswerOrder] = useState<Record<string, string>>(saved?.kind === 'sequence' ? saved.values : {})
  const [feedback, setFeedback] = useState<{ isCorrect: boolean; answerOrder: AnswerOrder } | null>(null)
  const [checking, setChecking] = useState(false)
  const [checkError, setCheckError] = useState(false)
  const examGrade = examGrades[4]

  if (reviewWrongOnly && examGrade?.isCorrect !== false) return null

  async function checkAnswer() {
    if (question.items.some(item => !answerOrder[item.id])) return
    const submitted = Object.fromEntries(Object.entries(answerOrder).map(([id, value]) => [id, Number(value)]))
    setChecking(true)
    try {
      if (showDebug && testAnswer) {
        const isCorrect = Object.entries(testAnswer).every(([id, order]) => submitted[id] === order)
          && new Set(Object.values(submitted)).size === question.items.length
        setFeedback({ isCorrect, answerOrder: testAnswer })
      } else if (questionSeed) {
        const result = await checkQuestionFourAnswer(questionSeed, submitted)
        setFeedback(result)
        recordAttempt(4, result.isCorrect, question.items.map(item => `${answerOrder[item.id]}:${item.text}`).join(', '), question.items.map(item => `${result.answerOrder[item.id]}:${item.text}`).join(', '))
      }
      setCheckError(false)
    } catch {
      setCheckError(true)
    } finally {
      setChecking(false)
    }
  }

  return <article id="question-4" data-question-number={4} data-exam-status={statusByQuestion[4] ?? 'unanswered'} className={styles.questionCard}>
    <div className={styles.prompt}>
      <p><strong>Câu 4.</strong> Xếp ba thẻ thành câu bắt đầu bằng Bé. Ghi 1, 2, 3 trên các dòng trước.</p>
    </div>
    <div className={styles.sequenceGrid}>
      {question.items.map(item => <label key={item.id} className={styles.sequenceRow}>
        <input
          type="text"
          inputMode="numeric"
          pattern="[1-3]"
          maxLength={1}
          placeholder="—"
          autoComplete="off"
          value={answerOrder[item.id] ?? ''}
          disabled={checking}
          aria-label={`Thứ tự của “${item.text}”`}
          onChange={event => {
            const value = event.currentTarget.value
            if (value !== '' && !/^[1-3]$/.test(value)) return
            const nextAnswerOrder = { ...answerOrder, [item.id]: value }
            setAnswerOrder(nextAnswerOrder)
            setFeedback(null)
            setCheckError(false)
            clearAttempt(4)
            saveResponse(4, { kind: 'sequence', values: nextAnswerOrder })
          }}
          className={styles.sequenceInput}
        />
        <span>{item.text}</span>
      </label>)}
    </div>
    <div className={styles.actions}>
      {!examActive && !examGrade && <>
      <button
        type="button"
        className={styles.checkButton}
        disabled={question.items.some(item => !answerOrder[item.id]) || checking}
        onClick={checkAnswer}
      >
        {checking ? 'Đang kiểm tra…' : 'Kiểm tra đáp án'}
      </button>
      {checkError && <p className={styles.retry} role="status">Chưa kiểm tra được. Hãy thử lại.</p>}
      {feedback && <p className={feedback.isCorrect ? styles.success : styles.retry} role="status" aria-live="polite">
        {feedback.isCorrect ? 'Chính xác!' : `Chưa đúng. Bé là 1, rót cho bà là 2, một chén trà là 3.`}
      </p>}
      </>}
      {examGrade && <p className={examGrade.isCorrect ? styles.success : styles.retry} role="status" aria-live="polite">
        {!examGrade.answered ? `Chưa trả lời. Thứ tự đúng: ${examGrade.correctText}.` : examGrade.isCorrect ? 'Chính xác!' : `Chưa đúng. Thứ tự đúng: ${examGrade.correctText}.`}
      </p>}
    </div>
    {showDebug && testAnswer && <details className={styles.debug}>
      <summary>Thông tin để rà generator</summary>
      <ul>{question.items.map(item => <li key={item.id}>{item.text}: vị trí {testAnswer[item.id]}</li>)}</ul>
    </details>}
  </article>
}

export default function QuestionFourQuiz({ questions, testAnswers }: {
  questions: QuestionFourView[]
  testAnswers: Record<string, AnswerOrder>
}) {
  return <TestQuestionShell questionNumber={4} description="Ghi thứ tự 1, 2, 3 vào ô trước mỗi cụm từ; câu đúng bắt đầu bằng Bé.">
    {questions.map(question => <QuestionFourCard key={question.id} question={question} testAnswer={testAnswers[question.id]} showDebug />)}
  </TestQuestionShell>
}
