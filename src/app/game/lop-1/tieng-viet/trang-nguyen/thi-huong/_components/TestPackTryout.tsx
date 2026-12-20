'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, ArrowRight, CheckCircle2, GraduationCap, Grid2X2, X, XCircle } from 'lucide-react'
import type { ExpectedAnswer, GeneratedQuestionSixToThirty } from '../_exam/questions-six-to-thirty'
import { isExpectedAnswer } from '../_exam/questions-six-to-thirty'
import { TEST_PACK_TITLES, type ThiHuongTestPack } from '../_exam/test-packs'
import ExamHeader from '../../thi-thu/_components/ExamHeader'
import ExamTimer from '../../thi-thu/_components/ExamTimer'
import SubmitExamDialog from '../../thi-thu/_components/SubmitExamDialog'
import examStyles from '../../thi-thu/_components/exam.module.css'
import LocalExamHistoryProvider from './LocalExamHistory'
import { QuestionSixToThirtyCard, type SubmittedAnswer } from './QuestionSixToThirty'
import styles from './question-one.module.css'

const QUESTIONS_PER_PAGE = 5
const PAGE_COUNT = 6
const DURATION_SECONDS = 30 * 60
type QuestionView = Omit<GeneratedQuestionSixToThirty, 'seed'>
type Grade = { isCorrect: boolean; correctAnswer: ExpectedAnswer }

function hasAnswer(answer?: SubmittedAnswer) {
  if (!answer) return false
  return Boolean(answer.choiceId?.trim())
    || Object.values(answer.values ?? {}).some(value => value.trim())
    || Object.values(answer.text ?? {}).some(value => value.trim())
}

function TestPackTryoutContent({ pack, questions }: { pack: ThiHuongTestPack; questions: QuestionView[] }) {
  const router = useRouter()
  const [answers, setAnswers] = useState<Record<number, SubmittedAnswer>>({})
  const [grades, setGrades] = useState<Record<number, Grade>>({})
  const [currentPage, setCurrentPage] = useState(1)
  const [currentQuestion, setCurrentQuestion] = useState(1)
  const [remainingSeconds, setRemainingSeconds] = useState(DURATION_SECONDS)
  const [submitDialogOpen, setSubmitDialogOpen] = useState(false)
  const [showMobileNavigator, setShowMobileNavigator] = useState(false)
  const submitted = Object.keys(grades).length > 0
  const answeredCount = Object.values(answers).filter(hasAnswer).length
  const correctCount = Object.values(grades).filter(grade => grade.isCorrect).length
  const wrongCount = Object.values(grades).filter(grade => !grade.isCorrect).length
  const unansweredCount = questions.length - answeredCount
  const score = correctCount * 10
  const questionPages = useMemo(() => Array.from({ length: PAGE_COUNT }, (_, pageIndex) =>
    questions.slice(pageIndex * QUESTIONS_PER_PAGE, (pageIndex + 1) * QUESTIONS_PER_PAGE)), [questions])

  const submitAnswers = useCallback(() => {
    setGrades(Object.fromEntries(questions.map(question => {
      const response = answers[question.number] ?? {}
      const correctAnswer = question.expected
      return [question.number, {
        isCorrect: isExpectedAnswer({ ...question, seed: '' }, response),
        correctAnswer,
      }]
    })))
    setSubmitDialogOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [answers, questions])

  useEffect(() => {
    if (submitted) return
    const timer = window.setInterval(() => setRemainingSeconds(seconds => Math.max(0, seconds - 1)), 1000)
    return () => window.clearInterval(timer)
  }, [submitted])

  useEffect(() => {
    if (!remainingSeconds && !submitted) submitAnswers()
  }, [remainingSeconds, submitAnswers, submitted])

  function goToQuestion(number: number) {
    const page = Math.ceil(number / QUESTIONS_PER_PAGE)
    setCurrentPage(page)
    setCurrentQuestion(number)
    setShowMobileNavigator(false)
    window.requestAnimationFrame(() => document.getElementById(`question-${number}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  function movePage(direction: -1 | 1) {
    const next = Math.max(1, Math.min(PAGE_COUNT, currentPage + direction))
    setCurrentPage(next)
    setCurrentQuestion((next - 1) * QUESTIONS_PER_PAGE + 1)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const baseHref = `/game/lop-1/tieng-viet/trang-nguyen/thi-huong/${pack}`
  const onAnswerChange = useCallback((number: number, answer: SubmittedAnswer) => {
    setAnswers(current => ({ ...current, [number]: answer }))
  }, [])

  return <div className={examStyles.examPage}>
    <ExamHeader backHref={baseHref} />
    <div className={`lg:hidden px-3 py-2 ${examStyles.mobileExamBar}`}>
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
        {!submitted ? <ExamTimer compact remainingSeconds={remainingSeconds} /> : <span className="text-sm font-bold text-[#555]">Kết quả · {score} điểm</span>}
        <button type="button" onClick={() => setShowMobileNavigator(true)} aria-label="Mở danh sách câu hỏi" className="grid h-10 w-10 shrink-0 place-items-center rounded border border-[#ddd] bg-white text-[#555] hover:bg-[#fafafa]"><Grid2X2 size={19} /></button>
      </div>
    </div>
    <main className={examStyles.examLayout}>
      <div className={examStyles.mainColumn}>
        <div className="mx-4 mt-4">
          <h1 className="text-lg font-extrabold text-slate-800">{TEST_PACK_TITLES[pack]} · Làm thử</h1>
          <p className="mt-1 text-sm text-slate-600">30 câu · Kết quả không được lưu vào lịch sử.</p>
        </div>
        {submitted && <section className={styles.resultSummary} aria-live="polite">
          <div><span>Điểm</span><strong>{score}<small> / 300 điểm</small></strong></div>
          <div><span>Đúng</span><strong className={styles.resultCorrect}>{correctCount}</strong></div>
          <div><span>Sai</span><strong className={styles.resultWrong}>{wrongCount}</strong></div>
          <div><span>Chưa trả lời</span><strong>{unansweredCount}</strong></div>
          <div className={styles.resultActions}><button type="button" onClick={() => router.push(baseHref)}>Về danh sách câu hỏi</button></div>
        </section>}
        <section className={examStyles.mainPanel}>
          <fieldset disabled={submitted} className={styles.examQuestionFieldset}>
            <div className={styles.examQuestionPages}>
              {questionPages.map((pageQuestions, pageIndex) => <div key={pageIndex} className={styles.examQuestionPage} hidden={pageIndex + 1 !== currentPage}>
                {pageQuestions.map(question => <QuestionSixToThirtyCard
                  key={question.id}
                  question={question}
                  onAnswerChange={onAnswerChange}
                  gradedResult={grades[question.number]}
                  hideActions
                  locked={submitted}
                />)}
              </div>)}
            </div>
          </fieldset>
          <nav className={examStyles.examPagination} aria-label="Điều hướng trang câu hỏi">
            <button type="button" className={examStyles.paginationButton} disabled={currentPage === 1} onClick={() => movePage(-1)}><ArrowLeft size={16} aria-hidden="true" /> Trang trước</button>
            <span className={examStyles.paginationCurrent} aria-current="page">{currentPage}</span>
            <button type="button" className={examStyles.paginationButton} disabled={currentPage === PAGE_COUNT} onClick={() => movePage(1)}>Trang sau <ArrowRight size={16} aria-hidden="true" /></button>
          </nav>
        </section>
      </div>
      <aside className={examStyles.examSidebar}>
        <section className={examStyles.sidebarCard}>
          {!submitted ? <ExamTimer remainingSeconds={remainingSeconds} /> : <>
            <h2>Kết quả làm thử</h2><p className={styles.sidebarScore}>{score}<span> / 300 điểm</span></p>
            <p className={styles.sidebarResultLine}><CheckCircle2 size={16} /> Đúng {correctCount}</p>
            <p className={styles.sidebarResultLine}><XCircle size={16} /> Sai {wrongCount}</p>
            <p className={styles.sidebarProgress}>Chưa trả lời {unansweredCount}</p>
          </>}
          <nav className={examStyles.questionNavigator} aria-label="Điều hướng 30 câu hỏi">
            {questions.map(question => {
              const grade = grades[question.number]
              const answered = hasAnswer(answers[question.number])
              const statusClass = grade ? grade.isCorrect
                ? ' !border-emerald-300 !bg-emerald-100 !text-emerald-900'
                : ' !border-red-300 !bg-red-100 !text-red-900'
                : submitted && !answered ? ' !border-slate-300 !bg-slate-100 !text-slate-600' : ''
              return <button key={question.number} type="button" aria-label={`Đi tới câu ${question.number}${grade ? grade.isCorrect ? ', đúng' : ', sai' : answered ? ', đã trả lời' : ', chưa trả lời'}`}
                aria-current={currentQuestion === question.number ? 'location' : undefined}
                className={`${examStyles.questionNumber} ${answered ? examStyles.questionNumberAnswered : ''} ${currentQuestion === question.number ? examStyles.questionNumberCurrent : ''}${statusClass}`}
                onClick={() => goToQuestion(question.number)}>{question.number}</button>
            })}
          </nav>
          {!submitted && <button type="button" onClick={() => setSubmitDialogOpen(true)} className={examStyles.submitButton}><GraduationCap size={18} fill="currentColor" /> Nộp bài</button>}
        </section>
      </aside>
    </main>
    {submitDialogOpen && <SubmitExamDialog answeredCount={answeredCount} submitting={false} onCancel={() => setSubmitDialogOpen(false)} onSubmit={submitAnswers} />}
    {showMobileNavigator && <div className="fixed inset-0 z-[80] flex items-end bg-slate-950/40 lg:hidden" onMouseDown={event => { if (event.target === event.currentTarget) setShowMobileNavigator(false) }}>
      <section role="dialog" aria-modal="true" aria-label="Danh sách câu hỏi" className="max-h-[82dvh] w-full overflow-y-auto rounded-t-3xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:p-6">
        <div className="mx-auto max-w-lg">
          <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-black">Danh sách câu hỏi</h2><button type="button" onClick={() => setShowMobileNavigator(false)} aria-label="Đóng danh sách câu hỏi" className="grid h-10 w-10 place-items-center rounded-full hover:bg-slate-100"><X size={20} /></button></div>
          <nav className="mx-auto grid w-fit grid-cols-6 gap-2" aria-label="Chọn câu hỏi">
            {questions.map(question => <button key={question.number} type="button" className={`${examStyles.questionNumber} ${currentQuestion === question.number ? examStyles.questionNumberCurrent : ''}`} onClick={() => goToQuestion(question.number)}>{question.number}</button>)}
          </nav>
          {!submitted && <button type="button" onClick={() => { setShowMobileNavigator(false); setSubmitDialogOpen(true) }} className="mt-5 flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-[#c51f27] font-bold text-white"><GraduationCap size={18} fill="currentColor" /> Nộp bài</button>}
        </div>
      </section>
    </div>}
  </div>
}

export default function TestPackTryout({ pack, questions }: { pack: ThiHuongTestPack; questions: QuestionView[] }) {
  return <LocalExamHistoryProvider enabled={false} showHistory={false}>
    <TestPackTryoutContent pack={pack} questions={questions} />
  </LocalExamHistoryProvider>
}
