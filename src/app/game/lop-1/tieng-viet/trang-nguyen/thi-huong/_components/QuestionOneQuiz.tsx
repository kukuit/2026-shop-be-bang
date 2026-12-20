'use client'

import { Children, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, ArrowRight, CheckCircle2, GraduationCap, Grid2X2, X, XCircle } from 'lucide-react'
import { checkQuestionOneAnswer } from '../_lib/actions'
import type { GeneratedQuestionOne, QuestionOneOption } from '../_exam/question-one'
import { THI_HUONG_DURATION_SECONDS, THI_HUONG_PAGE_COUNT, THI_HUONG_QUESTIONS_PER_PAGE } from '../_exam/constants'
import type { ThiHuongCompletedAttempt } from '../_exam/attempt-types'
import { saveLocalThiHuongAttempt } from '../_lib/local-attempt'
import LocalExamHistoryProvider, { useLocalExamHistory, type CompletedExamResult } from './LocalExamHistory'
import ExamHeader from '../../thi-thu/_components/ExamHeader'
import ExamTimer from '../../thi-thu/_components/ExamTimer'
import SubmitExamDialog from '../../thi-thu/_components/SubmitExamDialog'
import examStyles from '../../thi-thu/_components/exam.module.css'
import styles from './question-one.module.css'

const basePath = '/game/lop-1/tieng-viet/trang-nguyen/thi-huong'

type QuestionOneOptionView = Pick<QuestionOneOption, 'id' | 'label' | 'word' | 'visual'>
  & Partial<Pick<QuestionOneOption, 'category' | 'categoryLabel' | 'rhyme'>>
type QuestionOneView = Pick<GeneratedQuestionOne, 'id' | 'prompt' | 'targetRhyme'> & { options: QuestionOneOptionView[] }
type TestAnswer = { correctOptionId: string; correctLabel: string }

function SpriteCrop({ option }: { option: Pick<QuestionOneOption, 'visual' | 'word'> }) {
  const crop = option.visual.sprite
  if (!crop) return <span className={styles.missingImage}>{option.word}</span>
  const scale = Math.min(176 / crop.width, 124 / crop.height)
  const width = Math.max(1, Math.round(crop.width * scale))
  const height = Math.max(1, Math.round(crop.height * scale))
  const maxX = crop.sheetWidth - crop.width
  const maxY = crop.sheetHeight - crop.height
  return <span className={styles.sprite} role="img" aria-label={option.word} style={{
    width,
    height,
    backgroundImage: `url(${crop.spriteSheet})`,
    backgroundSize: `${crop.sheetWidth / crop.width * 100}% ${crop.sheetHeight / crop.height * 100}%`,
    backgroundPosition: `${maxX > 0 ? crop.x / maxX * 100 : 0}% ${maxY > 0 ? crop.y / maxY * 100 : 0}%`,
  }} />
}

function QuestionOneCard({ question, showDebug, testAnswer, questionSeed }: {
  question: QuestionOneView
  showDebug: boolean
  testAnswer?: TestAnswer
  questionSeed?: string
}) {
  const { recordAttempt, clearAttempt, saveResponse, statusByQuestion, responsesByQuestion, examGrades, examActive, reviewWrongOnly } = useLocalExamHistory()
  const saved = responsesByQuestion[1]
  const [selectedId, setSelectedId] = useState<string | null>(saved?.kind === 'choice' ? saved.value : null)
  const [feedback, setFeedback] = useState<{ isCorrect: boolean; correctOptionId: string; correctLabel: string } | null>(null)
  const [checkError, setCheckError] = useState(false)
  const [checking, setChecking] = useState(false)
  const examGrade = examGrades[1]
  const correctOptionId = testAnswer?.correctOptionId ?? examGrade?.correctOptionId ?? feedback?.correctOptionId
  const correctOption = question.options.find(option => option.id === correctOptionId)

  async function checkAnswer() {
    if (!selectedId) return
    setChecking(true)
    try {
      if (showDebug && testAnswer) {
        setFeedback({ isCorrect: selectedId === testAnswer.correctOptionId, ...testAnswer })
      } else if (questionSeed) {
        const result = await checkQuestionOneAnswer(questionSeed, selectedId)
        setFeedback(result)
        recordAttempt(1, result.isCorrect, `Chọn ${question.options.find(option => option.id === selectedId)?.label ?? selectedId}`, result.correctLabel)
      }
      setCheckError(false)
    } catch {
      setCheckError(true)
    } finally {
      setChecking(false)
    }
  }

  if (reviewWrongOnly && examGrade?.isCorrect !== false) return null

  return <article id="question-1" data-question-number={1} data-exam-status={statusByQuestion[1] ?? 'unanswered'} className={styles.questionCard}>
    <div className={styles.prompt}>
      <p><strong>Câu 1.</strong> Quan sát bốn hình dưới đây.</p>
      <p>{question.prompt}</p>
    </div>
    <div className={styles.options} role="group" aria-label="Các hình lựa chọn">
      {question.options.map(option => {
        const hasFeedback = Boolean(feedback || examGrade)
        const resultClass = hasFeedback && option.id === correctOptionId
          ? styles.correct
          : hasFeedback && selectedId === option.id ? styles.incorrect : ''
        return <div key={option.id} className={`${styles.option} ${resultClass}`}>
          <span className={styles.imageFrame}><SpriteCrop option={option} /></span>
          <span className={styles.optionLabel}>{option.label}.</span>
        </div>
      })}
    </div>
    <div className={styles.answerGroup} role="radiogroup" aria-label="Các lựa chọn đáp án">
      {question.options.map(option => <label key={option.id} className={styles.answerRow}>
        <input type="radio" name={`answer-${question.id}`} value={option.id} checked={selectedId === option.id} disabled={checking}
          onChange={() => {
            setSelectedId(option.id)
            setFeedback(null)
            setCheckError(false)
            clearAttempt(1)
            saveResponse(1, { kind: 'choice', value: option.id })
          }} className={styles.answerRadio} aria-label={`Chọn đáp án ${option.label}`} />
        <span>{option.label}.</span>
      </label>)}
    </div>
    <div className={styles.actions}>
      {!examActive && !examGrade && <>
        <button type="button" className={styles.checkButton} disabled={!selectedId || checking} onClick={checkAnswer}>
          {checking ? 'Đang kiểm tra…' : 'Kiểm tra đáp án'}
        </button>
        {checkError && <p className={styles.retry} role="status">Chưa kiểm tra được. Hãy thử lại.</p>}
        {feedback && <p className={feedback.isCorrect ? styles.success : styles.retry} role="status" aria-live="polite">
          {feedback.isCorrect ? 'Chính xác!' : `Chưa đúng. Đáp án là ${feedback.correctLabel || correctOption?.label || ''}.`}
        </p>}
      </>}
      {examGrade && <p className={examGrade.isCorrect ? styles.success : styles.retry} role="status" aria-live="polite">
        {!examGrade.answered ? `Chưa trả lời. Đáp án là ${examGrade.correctText}.` : examGrade.isCorrect ? 'Chính xác!' : `Chưa đúng. Đáp án là ${examGrade.correctText}.`}
      </p>}
    </div>
    {showDebug && <details className={styles.debug}>
      <summary>Thông tin để rà generator</summary>
      <p>Vần mục tiêu: <strong>{question.targetRhyme}</strong></p>
      <ul>{question.options.map(option => <li key={option.id}>{option.label}: {option.word} · nguồn {option.categoryLabel ?? '—'} · vần {option.rhyme ?? '—'}</li>)}</ul>
    </details>}
  </article>
}

function QuestionOneQuizContent({
  questions,
  mode,
  questionSeeds = {},
  testAnswers = {},
  children,
  additionalQuestions = [],
  examId,
  startedInitially = false,
  introTitle,
  introDescription,
}: {
  questions: QuestionOneView[]
  mode: 'practice' | 'test'
  questionSeeds?: Record<string, string>
  testAnswers?: Record<string, TestAnswer>
  children?: ReactNode
  additionalQuestions?: ReactNode[]
  examId?: string
  startedInitially?: boolean
  introTitle?: string
  introDescription?: string
}) {
  const router = useRouter()
  const isTest = mode === 'test'
  const {
    beginExam, completeExam, statusByQuestion, responsesByQuestion, examGrades, examActive,
    reviewWrongOnly, setReviewWrongOnly, currentAttempt, completedAttempt, attemptLoaded, attemptLoadError, setCurrentPage,
  } = useLocalExamHistory()
  const [starting, setStarting] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitUncertain, setSubmitUncertain] = useState(false)
  const [submitDialogOpen, setSubmitDialogOpen] = useState(false)
  const [showMobileNavigator, setShowMobileNavigator] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [finishResult, setFinishResult] = useState<CompletedExamResult | null>(null)
  const [currentPage, setPage] = useState(1)
  const [currentQuestion, setCurrentQuestion] = useState(1)
  const [clockNow, setClockNow] = useState(() => Date.now())
  const submittingRef = useRef(false)

  const allQuestionCards = useMemo(() => Children.toArray([
    questions.map(question => <QuestionOneCard key={question.id} question={question} showDebug={false} questionSeed={questionSeeds[question.id]} />),
    children,
    additionalQuestions,
  ]), [additionalQuestions, children, questionSeeds, questions])
  const totalQuestions = 30
  const answeredCount = Object.keys(responsesByQuestion).length
  const remainingSeconds = currentAttempt
    ? Math.max(0, Math.ceil(THI_HUONG_DURATION_SECONDS - (clockNow - Date.parse(currentAttempt.startedAt)) / 1000))
    : THI_HUONG_DURATION_SECONDS
  const isFinished = Boolean(completedAttempt || finishResult)
  const displayedResult = completedAttempt ? {
    id: completedAttempt.id,
    createdAt: completedAttempt.submittedAt,
    correctCount: completedAttempt.correctCount,
    wrongCount: completedAttempt.wrongCount,
    unansweredCount: completedAttempt.unansweredCount,
    totalQuestions: completedAttempt.totalQuestions,
    score: completedAttempt.score,
  } : finishResult

  useEffect(() => {
    if (!startedInitially || !attemptLoaded) return
    const restoredPage = currentAttempt?.currentPage ?? 1
    setPage(restoredPage)
    setCurrentQuestion((restoredPage - 1) * THI_HUONG_QUESTIONS_PER_PAGE + 1)
    if (completedAttempt) setFinishResult({
      id: completedAttempt.id,
      createdAt: completedAttempt.submittedAt,
      correctCount: completedAttempt.correctCount,
      wrongCount: completedAttempt.wrongCount,
      unansweredCount: completedAttempt.unansweredCount,
      totalQuestions: completedAttempt.totalQuestions,
      score: completedAttempt.score,
    })
  }, [attemptLoaded, completedAttempt, currentAttempt?.currentPage, startedInitially])

  useEffect(() => {
    if (!examActive) return
    const timer = window.setInterval(() => setClockNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [examActive])

  useEffect(() => {
    if (!startedInitially || !('IntersectionObserver' in window)) return
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('.' + styles.examQuestionPage + ':not([hidden]) [data-question-number]'))
    if (!nodes.length) return
    const observer = new IntersectionObserver(entries => {
      const visible = entries.filter(entry => entry.isIntersecting)
        .sort((left, right) => right.intersectionRatio - left.intersectionRatio)[0]
      const number = visible?.target.getAttribute('data-question-number')
      if (number) setCurrentQuestion(Number(number))
    }, { rootMargin: '-18% 0px -68% 0px', threshold: [0, 0.1, 0.25, 0.5] })
    nodes.forEach(node => observer.observe(node))
    return () => observer.disconnect()
  }, [attemptLoaded, currentPage, reviewWrongOnly, startedInitially])

  const submitNow = useCallback(async () => {
    if (!currentAttempt || submittingRef.current || isFinished) return
    submittingRef.current = true
    setSubmitting(true)
    setSubmitUncertain(false)
    setSubmitError(null)
    const submittingAttempt = {
      ...currentAttempt,
      status: 'SUBMITTING' as const,
      currentPage,
      answers: responsesByQuestion,
    }
    saveLocalThiHuongAttempt(submittingAttempt)
    const { id: attemptId, ...attemptPayload } = submittingAttempt
    try {
      const response = await fetch('/api/exams/trang-nguyen/thi-huong/attempts/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...attemptPayload, attemptId }),
      })
      const payload = await response.json().catch(() => null) as { attempt?: ThiHuongCompletedAttempt; message?: string } | null
      if (!response.ok || !payload?.attempt) throw new Error(payload?.message || 'Chưa nộp được bài thi. Hãy thử lại.')
      const result = completeExam(payload.attempt)
      setFinishResult(result)
      setSubmitUncertain(false)
      setPage(1)
      setReviewWrongOnly(false)
      setSubmitDialogOpen(false)
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (error) {
      setSubmitUncertain(true)
      setSubmitError(error instanceof Error ? error.message : 'Chưa nộp được bài thi. Hãy thử lại.')
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }, [completeExam, currentAttempt, currentPage, isFinished, responsesByQuestion, setReviewWrongOnly])

  useEffect(() => {
    if (examActive && remainingSeconds === 0) void submitNow()
  }, [examActive, remainingSeconds, submitNow])

  async function startExam() {
    if (!examId) return
    setStarting(true)
    beginExam(examId)
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen()
      }
    } catch {
      // The browser may block fullscreen; the exam can still continue normally.
    }
    router.push(`${basePath}/${examId}`)
  }

  function goToQuestion(number: number) {
    if (reviewWrongOnly && statusByQuestion[number] !== 'wrong') return
    const page = Math.ceil(number / THI_HUONG_QUESTIONS_PER_PAGE)
    setPage(page)
    setCurrentPage(page)
    setCurrentQuestion(number)
    setShowMobileNavigator(false)
    window.requestAnimationFrame(() => document.getElementById(`question-${number}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  function pageHasWrong(page: number) {
    const first = (page - 1) * THI_HUONG_QUESTIONS_PER_PAGE + 1
    return Array.from({ length: THI_HUONG_QUESTIONS_PER_PAGE }, (_, index) => statusByQuestion[first + index] === 'wrong').some(Boolean)
  }

  function movePage(direction: -1 | 1) {
    let next = currentPage + direction
    if (reviewWrongOnly) {
      while (next >= 1 && next <= THI_HUONG_PAGE_COUNT && !pageHasWrong(next)) next += direction
    }
    if (next < 1 || next > THI_HUONG_PAGE_COUNT) return
    setPage(next)
    setCurrentPage(next)
    const firstQuestion = (next - 1) * THI_HUONG_QUESTIONS_PER_PAGE + 1
    const questionOnPage = reviewWrongOnly
      ? Array.from({ length: THI_HUONG_QUESTIONS_PER_PAGE }, (_, index) => firstQuestion + index).find(number => statusByQuestion[number] === 'wrong') ?? firstQuestion
      : firstQuestion
    setCurrentQuestion(questionOnPage)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function showWrongAnswers() {
    setReviewWrongOnly(true)
    const firstWrong = Object.entries(statusByQuestion).find(([, status]) => status === 'wrong')?.[0]
    if (firstWrong) goToQuestion(Number(firstWrong))
  }

  function startNewAttempt() {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
    router.replace(basePath)
  }

  function exitAttempt() {
    if (submitting || submitUncertain) return
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
    router.replace(basePath)
  }

  if (isTest) return <main className={styles.page}>
    <div className={styles.container}>
      <header className={styles.header}><div><p className={styles.eyebrow}>TRẠNG NGUYÊN TIẾNG VIỆT · LỚP 1</p><h1>Test generator câu 1</h1><p>Mỗi lượt tạo 10 câu. Bốn hình lấy từ các kho object-name, fruit và tag-name.</p></div></header>
      <section className={styles.questionList} aria-label="Mười biến thể câu 1">
        {questions.map(question => <QuestionOneCard key={question.id} question={question} showDebug questionSeed={questionSeeds[question.id]} testAnswer={testAnswers[question.id]} />)}
      </section>
    </div>
  </main>

  if (!attemptLoaded && startedInitially) return <div className={examStyles.examPage}>
    <ExamHeader backHref={basePath} />
    <main className={examStyles.examLayout}>
      <section className={`${examStyles.mainPanel} ${styles.examLoading}`} aria-live="polite">Đang tải lượt thi…</section>
    </main>
  </div>

  if (startedInitially && attemptLoadError && !currentAttempt && !completedAttempt) return <div className={examStyles.examPage}>
    <ExamHeader backHref={basePath} />
    <main className={examStyles.examLayout}>
      <section className={`${examStyles.mainPanel} ${styles.examLoading}`}><p>{attemptLoadError}</p><button type="button" className={styles.startExamButton} onClick={startNewAttempt}>Về trang Thi Hương</button></section>
    </main>
  </div>

  if (!startedInitially) return <div className={examStyles.examPage}>
    <ExamHeader backHref="/game/lop-1/tieng-viet/trang-nguyen/thi-thu" />
    <main className={`${examStyles.examLayout} ${examStyles.examIntroLayout}`}>
      <section className={`${examStyles.mainPanel} ${styles.examIntroPanel}`}>
        <div className={styles.examIntroContent}>
          <p className={styles.examEyebrow}>TRẠNG NGUYÊN TIẾNG VIỆT · KHỐI 1</p>
          <h1>{introTitle ?? 'Thi Hương Tiếng Việt'}</h1>
          <p>{introDescription ?? '30 câu hỏi · 6 trang, mỗi trang 5 câu · 30 phút · 10 điểm mỗi câu đúng.'}</p>
          <button type="button" className={examStyles.startButton} disabled={starting} onClick={() => void startExam()}>
            {starting ? 'ĐANG VÀO THI…' : 'Bắt đầu làm bài'}
          </button>
        </div>
      </section>
    </main>
  </div>

  const visibleQuestions = Array.from({ length: totalQuestions }, (_, index) => index + 1)
  const nextPageDisabled = reviewWrongOnly
    ? !Array.from({ length: THI_HUONG_PAGE_COUNT - currentPage }, (_, index) => currentPage + index + 1).some(pageHasWrong)
    : currentPage === THI_HUONG_PAGE_COUNT
  const previousPageDisabled = reviewWrongOnly
    ? !Array.from({ length: currentPage - 1 }, (_, index) => currentPage - index - 1).some(pageHasWrong)
    : currentPage === 1

  return <div className={examStyles.examPage}>
    <ExamHeader onBack={exitAttempt} backDisabled={submitting || submitUncertain} />
    <div className={`lg:hidden px-3 py-2 ${examStyles.mobileExamBar}`}>
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
        {!displayedResult ? <ExamTimer compact remainingSeconds={remainingSeconds} /> : <span className="text-sm font-bold text-[#555]">Kết quả · {displayedResult.score} điểm</span>}
        <button type="button" onClick={() => setShowMobileNavigator(true)} aria-label="Mở danh sách câu hỏi" className="grid h-10 w-10 shrink-0 place-items-center rounded border border-[#ddd] bg-white text-[#555] hover:bg-[#fafafa]"><Grid2X2 size={19} /></button>
      </div>
    </div>
    <main className={examStyles.examLayout}>
      <div className={examStyles.mainColumn}>
        {displayedResult && <section className={styles.resultSummary} aria-live="polite">
          <div><span>Điểm</span><strong>{displayedResult.score}<small> / {displayedResult.totalQuestions * 10}</small></strong></div>
          <div><span>Đúng</span><strong className={styles.resultCorrect}>{displayedResult.correctCount}</strong></div>
          <div><span>Sai</span><strong className={styles.resultWrong}>{displayedResult.wrongCount}</strong></div>
          <div><span>Chưa trả lời</span><strong>{displayedResult.unansweredCount}</strong></div>
          <div className={styles.resultActions}>
            <button type="button" disabled={displayedResult.wrongCount === 0} onClick={showWrongAnswers}>Xem câu sai</button>
            <button type="button" onClick={() => setReviewWrongOnly(false)}>Xem tất cả</button>
            <button type="button" onClick={startNewAttempt}>Làm đề mới</button>
          </div>
        </section>}
        <section className={examStyles.mainPanel}>
          <fieldset disabled={submitting || submitUncertain || Boolean(displayedResult)} className={styles.examQuestionFieldset}>
          <div className={styles.examQuestionPages}>
            {Array.from({ length: THI_HUONG_PAGE_COUNT }, (_, index) => {
              const page = index + 1
              const pageCards = allQuestionCards.slice(index * THI_HUONG_QUESTIONS_PER_PAGE, (index + 1) * THI_HUONG_QUESTIONS_PER_PAGE)
              return <div key={page} className={styles.examQuestionPage} hidden={page !== currentPage}>
                {pageCards}
              </div>
            })}
          </div>
          </fieldset>
          <nav className={examStyles.examPagination} aria-label="Điều hướng trang câu hỏi">
            <button type="button" className={examStyles.paginationButton} disabled={previousPageDisabled} onClick={() => movePage(-1)}>
              <ArrowLeft size={16} aria-hidden="true" /> Trang trước
            </button>
            <span className={examStyles.paginationCurrent} aria-current="page">{currentPage}</span>
            <button type="button" className={examStyles.paginationButton} disabled={nextPageDisabled} onClick={() => movePage(1)}>
              Trang sau <ArrowRight size={16} aria-hidden="true" />
            </button>
          </nav>
        </section>
      </div>

      <aside className={examStyles.examSidebar}>
        <section className={examStyles.sidebarCard}>
          {!displayedResult
            ? <ExamTimer remainingSeconds={remainingSeconds} />
            : <><h2>Kết quả lượt thi</h2><p className={styles.sidebarScore}>{displayedResult.score}<span> / {displayedResult.totalQuestions * 10} điểm</span></p><p className={styles.sidebarResultLine}><CheckCircle2 size={16} /> Đúng {displayedResult.correctCount}</p><p className={styles.sidebarResultLine}><XCircle size={16} /> Sai {displayedResult.wrongCount}</p><p className={styles.sidebarProgress}>Chưa trả lời {displayedResult.unansweredCount}</p></>}
          <nav className={examStyles.questionNavigator} aria-label="Điều hướng 30 câu hỏi">
            {visibleQuestions.map(number => {
              const status = statusByQuestion[number]
              const statusClass = status === 'correct'
                ? ' !border-emerald-300 !bg-emerald-100 !text-emerald-900'
                : status === 'wrong'
                  ? ' !border-red-300 !bg-red-100 !text-red-900'
                  : status === 'unanswered'
                    ? ' !border-slate-300 !bg-slate-100 !text-slate-600'
                    : ''
              const answered = Boolean(responsesByQuestion[number])
              return <button key={number} type="button" aria-label={`Đi tới câu ${number}${status === 'correct' ? ', đúng' : status === 'wrong' ? ', sai' : answered ? ', đã trả lời' : ', chưa trả lời'}`}
                aria-current={currentQuestion === number ? 'location' : undefined}
                disabled={Boolean(displayedResult && reviewWrongOnly && status !== 'wrong')}
                className={`${examStyles.questionNumber} ${answered ? examStyles.questionNumberAnswered : ''} ${currentQuestion === number ? examStyles.questionNumberCurrent : ''}${statusClass}`}
                onClick={() => goToQuestion(number)}>{number}</button>
            })}
          </nav>
          {!displayedResult && <>
            {submitError && <p role="alert" className={styles.submitError}>{submitError}</p>}
            <button type="button" disabled={submitting} onClick={() => setSubmitDialogOpen(true)} className={examStyles.submitButton}>
              <GraduationCap size={18} fill="currentColor" /> Nộp bài
            </button>
          </>}
        </section>
      </aside>
    </main>
    {submitDialogOpen && <SubmitExamDialog answeredCount={answeredCount} submitting={submitting} cancelDisabled={submitUncertain} error={submitError}
      onCancel={() => { if (!submitting && !submitUncertain) setSubmitDialogOpen(false) }} onSubmit={() => void submitNow()} />}
    {showMobileNavigator && <div className="fixed inset-0 z-[80] flex items-end bg-slate-950/40 lg:hidden" onMouseDown={event => { if (event.target === event.currentTarget) setShowMobileNavigator(false) }}>
      <section role="dialog" aria-modal="true" aria-label="Danh sách câu hỏi" className="max-h-[82dvh] w-full overflow-y-auto rounded-t-3xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:p-6">
        <div className="mx-auto max-w-lg">
          <div className="mb-4 flex items-center justify-between">
            <div><h2 className="text-lg font-black">Danh sách câu hỏi</h2></div>
            <button type="button" onClick={() => setShowMobileNavigator(false)} aria-label="Đóng danh sách câu hỏi" className="grid h-10 w-10 place-items-center rounded-full hover:bg-slate-100"><X size={20} /></button>
          </div>
          <nav className="mx-auto grid w-fit grid-cols-6 gap-2" aria-label="Chọn câu hỏi">
            {visibleQuestions.map(number => {
              const status = statusByQuestion[number]
              const answered = Boolean(responsesByQuestion[number])
              return <button key={number} type="button" aria-current={currentQuestion === number ? 'location' : undefined}
                disabled={Boolean(displayedResult && reviewWrongOnly && status !== 'wrong')}
                className={`${examStyles.questionNumber} ${answered ? examStyles.questionNumberAnswered : ''} ${currentQuestion === number ? examStyles.questionNumberCurrent : ''}${status === 'correct' ? ' !border-emerald-300 !bg-emerald-100 !text-emerald-900' : status === 'wrong' ? ' !border-red-300 !bg-red-100 !text-red-900' : status === 'unanswered' ? ' !border-slate-300 !bg-slate-100 !text-slate-600' : ''}`}
                onClick={() => goToQuestion(number)}>{number}</button>
            })}
          </nav>
          {!displayedResult && <button type="button" onClick={() => { setShowMobileNavigator(false); setSubmitDialogOpen(true) }} className="mt-5 flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-[#c51f27] font-bold text-white"><GraduationCap size={18} fill="currentColor" /> Nộp bài</button>}
        </div>
      </section>
    </div>}
  </div>
}

export default function QuestionOneQuiz(props: Parameters<typeof QuestionOneQuizContent>[0]) {
  const showHistory = props.mode !== 'test' && !props.startedInitially
  return <LocalExamHistoryProvider enabled={props.mode !== 'test'} attemptId={props.examId} startedInitially={props.startedInitially} showHistory={showHistory}>
    <QuestionOneQuizContent {...props} />
  </LocalExamHistoryProvider>
}
