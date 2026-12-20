'use client'

import { useState } from 'react'
import Image from 'next/image'
import type { GeneratedQuestionFive } from '../_exam/question-five'
import { checkQuestionFiveAnswer } from '../_lib/question-five-actions'
import { useLocalExamHistory } from './LocalExamHistory'
import TestQuestionShell from './TestQuestionShell'
import styles from './question-one.module.css'

type QuestionFiveView = Omit<GeneratedQuestionFive, 'seed' | 'answerOptionId' | 'combinationKey'>
type TestAnswer = { correctOptionId: string; correctText: string }

export function QuestionFiveCard({ question, questionSeed, testAnswer, showDebug = false }: {
  question: QuestionFiveView
  questionSeed?: string
  testAnswer?: TestAnswer
  showDebug?: boolean
}) {
  const { recordAttempt, clearAttempt, saveResponse, statusByQuestion, responsesByQuestion, examGrades, examActive, reviewWrongOnly } = useLocalExamHistory()
  const saved = responsesByQuestion[5]
  const [selectedId, setSelectedId] = useState<string | null>(saved?.kind === 'choice' ? saved.value : null)
  const [feedback, setFeedback] = useState<{ isCorrect: boolean; correctOptionId: string; correctText: string } | null>(null)
  const [checking, setChecking] = useState(false)
  const [checkError, setCheckError] = useState(false)
  const examGrade = examGrades[5]

  if (reviewWrongOnly && examGrade?.isCorrect !== false) return null

  async function checkAnswer() {
    if (!selectedId) return
    setChecking(true)
    try {
      if (showDebug && testAnswer) {
        setFeedback({ isCorrect: selectedId === testAnswer.correctOptionId, ...testAnswer })
      } else if (questionSeed) {
        const result = await checkQuestionFiveAnswer(questionSeed, selectedId)
        setFeedback(result)
        recordAttempt(5, result.isCorrect, question.options.find(option => option.id === selectedId)?.text ?? selectedId, result.correctText)
      }
      setCheckError(false)
    } catch {
      setCheckError(true)
    } finally {
      setChecking(false)
    }
  }

  return <article id="question-5" data-question-number={5} data-exam-status={statusByQuestion[5] ?? 'unanswered'} className={styles.questionCard}>
    <div className={styles.prompt}>
      <p><strong>Câu 5.</strong> {question.prompt}</p>
    </div>
    <div className={styles.questionImageFrame}>
      <Image src={question.image} alt="Một giỏ có quai dài và một giỏ có nắp; chìa khóa ở trong giỏ có nắp." width={620} height={300} unoptimized />
    </div>
    <div className={styles.answerGroup} role="radiogroup" aria-label="Chọn vị trí của chìa khóa">
      {question.options.map(option => <label key={option.id} className={styles.answerRow}>
        <input
          type="radio"
          name={`answer-${question.id}`}
          value={option.id}
          checked={selectedId === option.id}
          disabled={checking}
          onChange={() => {
            setSelectedId(option.id)
            setFeedback(null)
            setCheckError(false)
            clearAttempt(5)
            saveResponse(5, { kind: 'choice', value: option.id })
          }}
          className={styles.answerRadio}
          aria-label={`Đáp án ${option.label}: ${option.text}`}
        />
        <span className={styles.choiceLabel}>{option.label}.</span>
        <span>{option.text}</span>
      </label>)}
    </div>
    <div className={styles.actions}>
      {!examActive && !examGrade && <>
      <button type="button" className={styles.checkButton} disabled={!selectedId || checking} onClick={checkAnswer}>
        {checking ? 'Đang kiểm tra…' : 'Kiểm tra đáp án'}
      </button>
      {checkError && <p className={styles.retry} role="status">Chưa kiểm tra được. Hãy thử lại.</p>}
      {feedback && <p className={feedback.isCorrect ? styles.success : styles.retry} role="status" aria-live="polite">
        {feedback.isCorrect ? 'Chính xác!' : `Chưa đúng. Đáp án là ${feedback.correctText}`}
      </p>}
      </>}
      {examGrade && <p className={examGrade.isCorrect ? styles.success : styles.retry} role="status" aria-live="polite">
        {!examGrade.answered ? `Chưa trả lời. Đáp án là ${examGrade.correctText}.` : examGrade.isCorrect ? 'Chính xác!' : `Chưa đúng. Đáp án là ${examGrade.correctText}.`}
      </p>}
    </div>
    {showDebug && testAnswer && <details className={styles.debug}>
      <summary>Thông tin để rà generator</summary>
      <p>Đáp án đúng: <strong>{testAnswer.correctText}</strong> · vị trí: <strong>{question.options.find(option => option.id === testAnswer.correctOptionId)?.label}</strong></p>
    </details>}
  </article>
}

export default function QuestionFiveQuiz({ questions, testAnswers }: {
  questions: QuestionFiveView[]
  testAnswers: Record<string, TestAnswer>
}) {
  return <TestQuestionShell questionNumber={5} description="Mỗi lượt có 10 bộ đáp án khác nhau cho hình hai chiếc giỏ và chìa khóa.">
    {questions.map(question => <QuestionFiveCard key={question.id} question={question} testAnswer={testAnswers[question.id]} showDebug />)}
  </TestQuestionShell>
}
