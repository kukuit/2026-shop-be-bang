'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { checkQuestionTwoAnswer } from '../_lib/question-two-actions'
import type { GeneratedQuestionTwo, QuestionTwoAnswer } from '../_exam/question-two'
import { useLocalExamHistory } from './LocalExamHistory'
import styles from './question-one.module.css'

type QuestionTwoView = Pick<GeneratedQuestionTwo, 'id' | 'prefix' | 'suffix' | 'options'>
type TestAnswer = { correctAnswer: QuestionTwoAnswer; correctWord: string }

export function QuestionTwoCard({
  question,
  questionSeed,
  testAnswer,
  showDebug = false,
}: {
  question: QuestionTwoView
  questionSeed?: string
  testAnswer?: TestAnswer
  showDebug?: boolean
}) {
  const { recordAttempt, clearAttempt, saveResponse, statusByQuestion, responsesByQuestion, examGrades, examActive, reviewWrongOnly } = useLocalExamHistory()
  const saved = responsesByQuestion[2]
  const [selectedAnswer, setSelectedAnswer] = useState<QuestionTwoAnswer | null>(saved?.kind === 'choice' ? saved.value as QuestionTwoAnswer : null)
  const [feedback, setFeedback] = useState<{
    isCorrect: boolean
    correctAnswer: QuestionTwoAnswer
    correctWord: string
  } | null>(null)
  const [checkError, setCheckError] = useState(false)
  const [checking, setChecking] = useState(false)
  const examGrade = examGrades[2]

  if (reviewWrongOnly && examGrade?.isCorrect !== false) return null

  async function checkAnswer() {
    if (!selectedAnswer) return
    setChecking(true)
    try {
      if (showDebug && testAnswer) {
        setFeedback({ isCorrect: selectedAnswer === testAnswer.correctAnswer, ...testAnswer })
      } else if (questionSeed) {
        const result = await checkQuestionTwoAnswer(questionSeed, selectedAnswer)
        setFeedback(result)
        recordAttempt(2, result.isCorrect, `Điền ${selectedAnswer}`, result.correctWord)
      }
      setCheckError(false)
    } catch {
      setCheckError(true)
    } finally {
      setChecking(false)
    }
  }

  return <article id="question-2" data-question-number={2} data-exam-status={statusByQuestion[2] ?? 'unanswered'} className={styles.questionCard}>
    <div className={styles.prompt}>
      <p><strong>Câu 2.</strong> Điền g hoặc gh vào chỗ trống.</p>
      <p className={styles.fillSentence}>
        {question.prefix}<span className={styles.blank} aria-label="chỗ trống">........</span>{question.suffix}
      </p>
    </div>

    <div className={styles.answerGroup} role="radiogroup" aria-label="Chọn g hoặc gh">
      {question.options.map(option => <label key={option} className={styles.answerRow}>
        <input
          type="radio"
          name={`answer-${question.id}`}
          value={option}
          checked={selectedAnswer === option}
          disabled={checking}
          onChange={() => {
            setSelectedAnswer(option)
            setFeedback(null)
            setCheckError(false)
            clearAttempt(2)
            saveResponse(2, { kind: 'choice', value: option })
          }}
          className={styles.answerRadio}
          aria-label={`Điền ${option}`}
        />
        <span>{option}</span>
      </label>)}
    </div>

    <div className={styles.actions}>
      {!examActive && !examGrade && <>
      <button type="button" className={styles.checkButton} disabled={!selectedAnswer || checking} onClick={checkAnswer}>
        {checking ? 'Đang kiểm tra…' : 'Kiểm tra đáp án'}
      </button>
      {checkError && <p className={styles.retry} role="status">Chưa kiểm tra được. Hãy thử lại.</p>}
      {feedback && <p className={feedback.isCorrect ? styles.success : styles.retry} role="status" aria-live="polite">
        {feedback.isCorrect ? 'Chính xác!' : `Chưa đúng. Điền ${feedback.correctAnswer} để được “${feedback.correctWord}”.`}
      </p>}
      </>}
      {examGrade && <p className={examGrade.isCorrect ? styles.success : styles.retry} role="status" aria-live="polite">
        {!examGrade.answered ? `Chưa trả lời. Điền ${examGrade.correctValue} để được “${examGrade.correctText}”.` : examGrade.isCorrect ? 'Chính xác!' : `Chưa đúng. Điền ${examGrade.correctValue} để được “${examGrade.correctText}”.`}
      </p>}
    </div>

    {showDebug && testAnswer && <details className={styles.debug}>
      <summary>Thông tin để rà generator</summary>
      <p>Từ hoàn chỉnh: <strong>{testAnswer.correctWord}</strong> · phụ âm đầu: <strong>{testAnswer.correctAnswer}</strong></p>
    </details>}
  </article>
}

export default function QuestionTwoQuiz({
  questions,
  testAnswers = {},
}: {
  questions: QuestionTwoView[]
  testAnswers?: Record<string, TestAnswer>
}) {
  const router = useRouter()

  return <main className={styles.page}>
    <div className={styles.container}>
      <nav className={styles.nav}>
        <Link href="/game/lop-1/tieng-viet/trang-nguyen/thi-thu">← Trang Nguyên</Link>
        <Link href="/game/lop-1/tieng-viet/trang-nguyen/thi-huong/test1">Danh sách test</Link>
      </nav>

      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>TRẠNG NGUYÊN TIẾNG VIỆT · LỚP 1</p>
          <h1>Test generator câu 2</h1>
          <p>Mỗi lượt có 10 câu khác nhau, cân bằng câu có g và gh.</p>
        </div>
        <button type="button" className={styles.regenerateButton} onClick={() => router.refresh()}>
          Tạo lại 10 câu
        </button>
      </header>

      <section className={styles.questionList} aria-label="Mười biến thể câu 2">
        {questions.map(question => <QuestionTwoCard
          key={question.id}
          question={question}
          testAnswer={testAnswers[question.id]}
          showDebug
        />)}
      </section>
    </div>
  </main>
}
