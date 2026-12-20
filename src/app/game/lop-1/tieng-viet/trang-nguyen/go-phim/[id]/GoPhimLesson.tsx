'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, CheckCircle2, RotateCcw, XCircle } from 'lucide-react'
import type { TypingLesson } from '../_lib/lessons'
import { compareTypingText, saveTypingAttempt, type TypingQuestionResult } from '../_lib/storage'
import styles from '../go-phim.module.css'

type Props = { lesson: TypingLesson }
type QuestionGrade = { questionIndex: number; textCorrect: boolean[]; isCorrect: boolean }
type SubmittedResult = { id: string; correctCount: number; score: number; grades: QuestionGrade[] }

function createAttemptId() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export default function GoPhimLesson({ lesson }: Props) {
  const [answers, setAnswers] = useState<string[][]>(() => lesson.questions.map(() => ['', '', '']))
  const [currentQuestion, setCurrentQuestion] = useState(0)
  const [result, setResult] = useState<SubmittedResult | null>(null)
  const [saveFailed, setSaveFailed] = useState(false)

  const current = lesson.questions[currentQuestion]
  const currentAnswers = answers[currentQuestion]
  const filledCount = useMemo(() => answers.flat().filter(value => value.length > 0).length, [answers])

  const updateAnswer = (textIndex: number, value: string) => {
    setAnswers(previous => previous.map((questionAnswers, questionIndex) => questionIndex === currentQuestion
      ? questionAnswers.map((answer, index) => index === textIndex ? value : answer)
      : questionAnswers))
  }

  const submit = () => {
    if (result) return
    const questionResults: TypingQuestionResult[] = lesson.questions.map((question, questionIndex) => {
      const textCorrect = question.texts.map((expected, textIndex) => compareTypingText(answers[questionIndex][textIndex], expected))
      return {
        id: question.id,
        texts: question.texts,
        answers: answers[questionIndex] as [string, string, string],
        textCorrect: textCorrect as [boolean, boolean, boolean],
        isCorrect: textCorrect.every(Boolean),
      }
    })
    const correctCount = questionResults.filter(grade => grade.isCorrect).length
    const score = correctCount * 10
    const id = createAttemptId()
    const saved = saveTypingAttempt({
      id,
      lessonId: lesson.id,
      submittedAt: new Date().toISOString(),
      correctCount,
      totalQuestions: lesson.questions.length,
      score,
      questionResults,
    })
    setSaveFailed(!saved)
    setResult({ id, correctCount, score, grades: questionResults.map((grade, questionIndex) => ({
      questionIndex,
      textCorrect: grade.textCorrect,
      isCorrect: grade.isCorrect,
    })) })
  }

  const retry = () => {
    setAnswers(lesson.questions.map(() => ['', '', '']))
    setCurrentQuestion(0)
    setResult(null)
    setSaveFailed(false)
  }

  if (result) {
    const wrongGrades = result.grades.filter(grade => !grade.isCorrect)
    return (
      <main className={styles.page}>
        <div className={styles.container}>
          <Link className={styles.backLink} href="/game/lop-1/tieng-viet/trang-nguyen/go-phim">
            <ArrowLeft size={18} /> Về danh sách bài
          </Link>
          <section className={styles.resultHero}>
            {wrongGrades.length === 0 ? <div className={styles.resultIconGood}><CheckCircle2 size={34} /></div> : <div className={styles.resultIcon}><CheckCircle2 size={34} /></div>}
            <div>
              <p className={styles.eyebrow}>ĐÃ NỘP BÀI · {lesson.title.toUpperCase()}</p>
              <h1>{result.score} điểm</h1>
              <p className={styles.heroText}>Bé làm đúng {result.correctCount}/{lesson.questions.length} câu.</p>
            </div>
          </section>

          {saveFailed && <p className={styles.storageNotice} role="status">Không lưu được điểm trên thiết bị này. Bé vẫn có thể xem kết quả hiện tại.</p>}

          <section className={styles.reviewSection} aria-labelledby="review-heading">
            <div className={styles.sectionHeading}>
              <div>
                <p className={styles.sectionKicker}>CÙNG XEM LẠI</p>
                <h2 id="review-heading">{wrongGrades.length ? `Câu cần luyện thêm (${wrongGrades.length})` : 'Tuyệt vời, bé đúng hết rồi!'}</h2>
              </div>
              <div className={styles.scoreBadge}>{result.correctCount}/{lesson.questions.length}</div>
            </div>
            {wrongGrades.length === 0 ? (
              <div className={styles.allCorrect}><span>🎉</span><p>Tất cả các câu đều chính xác. Bé có thể làm lại để luyện thêm!</p></div>
            ) : (
              <div className={styles.wrongList}>
                {wrongGrades.map(grade => {
                  const question = lesson.questions[grade.questionIndex]
                  return (
                    <article className={styles.wrongCard} key={question.id}>
                      <div className={styles.wrongCardHeading}><XCircle size={19} /> Câu {question.id}</div>
                      <div className={styles.reviewLabels}><span>Mẫu đúng</span><span>Bé đã gõ</span></div>
                      <div className={styles.reviewRows}>
                        {question.texts.map((expected, textIndex) => (
                          <div className={styles.reviewRow} key={`${question.id}-${textIndex}`}>
                            <span className={styles.reviewExpected}>{expected}</span>
                            <span className={grade.textCorrect[textIndex] ? styles.reviewTypedGood : styles.reviewTypedWrong}>
                              {grade.textCorrect[textIndex] ? <Check size={15} /> : <XCircle size={15} />}
                              {answers[grade.questionIndex][textIndex] || 'Chưa nhập'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </section>

          <div className={styles.resultActions}>
            <Link className={styles.secondaryButton} href="/game/lop-1/tieng-viet/trang-nguyen/go-phim"><ArrowLeft size={17} /> Về danh sách bài</Link>
            <button className={styles.primaryButton} type="button" onClick={retry}><RotateCcw size={17} /> Làm lại bài</button>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <Link className={styles.backLink} href="/game/lop-1/tieng-viet/trang-nguyen/go-phim">
          <ArrowLeft size={18} /> Về danh sách bài
        </Link>
        <section className={styles.lessonHeader}>
          <div>
            <p className={styles.eyebrow}>LUYỆN GÕ PHÍM · {lesson.topic.toUpperCase()}</p>
            <h1>{lesson.title}</h1>
            <p className={styles.heroText}>Gõ lại đúng chữ mẫu. Dấu thanh, chữ hoa và dấu cách đều được tính điểm.</p>
          </div>
          <div className={styles.questionCounter}>Câu <strong>{currentQuestion + 1}</strong><span>/ {lesson.questions.length}</span></div>
        </section>

        <div
          className={styles.progressTrack}
          role="progressbar"
          aria-label="Tiến độ câu hỏi"
          aria-valuemin={1}
          aria-valuemax={lesson.questions.length}
          aria-valuenow={currentQuestion + 1}
          title={`Đã nhập ${filledCount} trên 30 nội dung`}
        >
          <span style={{ width: `${(currentQuestion + 1) / lesson.questions.length * 100}%` }} />
        </div>

        <section className={styles.questionCard} aria-labelledby="question-heading">
          <div className={styles.questionTitle}>
            <span className={styles.questionNumber}>{current.id}</span>
            <div>
              <p>CÂU HỎI {current.id}</p>
              <h2 id="question-heading">Nhìn chữ mẫu rồi gõ lại</h2>
            </div>
          </div>
          <div className={styles.textList}>
            {current.texts.map((text, textIndex) => {
              const matched = compareTypingText(currentAnswers[textIndex], text)
              return (
                <label className={styles.textEntry} key={`${current.id}-${textIndex}`}>
                  <span className={styles.textIndex}>{textIndex + 1}</span>
                  <span className={styles.textEntryBody}>
                    <span className={styles.sampleText}>{text}</span>
                    <input
                      className={`${styles.typingInput} ${matched ? styles.inputCorrect : ''}`}
                      type="text"
                      autoComplete="off"
                      autoCapitalize="off"
                      autoCorrect="off"
                      spellCheck={false}
                      value={currentAnswers[textIndex]}
                      onChange={event => updateAnswer(textIndex, event.target.value)}
                      placeholder="Gõ nội dung ở đây"
                      aria-label={`Gõ lại nội dung ${textIndex + 1}: ${text}`}
                    />
                  </span>
                  {matched && <CheckCircle2 className={styles.inputCheck} size={22} aria-label="Chính xác" />}
                </label>
              )
            })}
          </div>
          <p className={styles.spaceHint}>Mẹo nhỏ: nhấn phím cách giữa các từ giống như mẫu.</p>
        </section>

        <nav className={styles.questionNav} aria-label="Điều hướng câu hỏi">
          <button className={styles.secondaryButton} type="button" onClick={() => setCurrentQuestion(index => Math.max(0, index - 1))} disabled={currentQuestion === 0}>
            <ArrowLeft size={17} /> Câu trước
          </button>
          <div className={styles.questionDots} aria-label="Chọn câu">
            {lesson.questions.map((question, index) => (
              <button
                aria-label={`Đến câu ${question.id}`}
                aria-current={currentQuestion === index ? 'step' : undefined}
                className={`${styles.questionDot} ${currentQuestion === index ? styles.questionDotActive : ''} ${answers[index].every((answer, textIndex) => compareTypingText(answer, question.texts[textIndex])) ? styles.questionDotDone : ''}`}
                key={question.id}
                onClick={() => setCurrentQuestion(index)}
                type="button"
              >{question.id}</button>
            ))}
          </div>
          {currentQuestion < lesson.questions.length - 1 ? (
            <button className={styles.primaryButton} type="button" onClick={() => setCurrentQuestion(index => Math.min(lesson.questions.length - 1, index + 1))}>
              Câu tiếp <ArrowRight size={17} />
            </button>
          ) : (
            <button className={styles.submitButton} type="button" onClick={submit}>
              <CheckCircle2 size={18} /> Nộp bài
            </button>
          )}
        </nav>
        <p className={styles.scoringHint}>Mỗi câu đúng cả 3 nội dung được 10 điểm. Điểm tối đa: 100.</p>
      </div>
    </main>
  )
}
