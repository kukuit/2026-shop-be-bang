'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { EXAM_PATH, TYPE_LABELS } from '@/lib/exams/math-grade-1/config'
import { correctAnswerText, isComplete, isCorrect } from '@/lib/exams/math-grade-1/grading'
import { finishAttempt, loadAttempt, saveAttempt, STORAGE_ERROR, STORAGE_PREFIX, updateAnswer } from '@/lib/exams/math-grade-1/storage'
import type { Answer, Attempt } from '@/lib/exams/math-grade-1/types'
import ExamResult from './ExamResult'
import QuestionRenderer from './QuestionRenderer'
import styles from './exam.module.css'

function SubmitDialog({ incomplete, onCancel, onSubmit }: { incomplete: number; onCancel: () => void; onSubmit: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return <dialog ref={ref} className={styles.dialog} aria-labelledby="submit-title" onCancel={event => { event.preventDefault(); onCancel() }}>
    <h2 id="submit-title">Bé muốn nộp bài chưa?</h2>
    <p>{incomplete > 0 ? `Còn ${incomplete} câu chưa trả lời đầy đủ. Những câu này có thể không được điểm.` : 'Bé đã trả lời đầy đủ 30 câu.'}</p>
    <p>Sau khi nộp, bé có thể xem lại đáp án và kết quả từng câu.</p>
    <div className={styles.actions}><button autoFocus className={styles.secondary} onClick={onCancel}>Làm tiếp</button>
      <button className={styles.primary} onClick={onSubmit}>Nộp bài và xem điểm</button></div>
  </dialog>
}

export default function ExamSession({ attemptId }: { attemptId: string }) {
  const [attempt, setAttempt] = useState<Attempt | null>(null)
  const active = useRef<Attempt | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [now, setNow] = useState(0)
  const [confirming, setConfirming] = useState(false)
  const questionHeading = useRef<HTMLHeadingElement>(null)

  const apply = useCallback((next: Attempt | null) => { active.current = next; setAttempt(next) }, [])
  const persist = useCallback((next: Attempt) => {
    apply(next)
    try { saveAttempt(next); setSaveError('') }
    catch (error) { setSaveError(error instanceof Error && error.message.includes('tab khác') ? error.message : STORAGE_ERROR) }
  }, [apply])
  const finish = useCallback(() => {
    const current = active.current
    if (!current || current.status !== 'IN_PROGRESS') return
    persist(finishAttempt(current))
    setConfirming(false)
  }, [persist])

  useEffect(() => {
    function read() {
      try {
        const saved = loadAttempt(attemptId)
        if (!saved) { setLoadError('Không tìm thấy phiên làm bài trên trình duyệt này. Hãy trở về danh sách để tạo đề mới.'); apply(null); return }
        if (saved.status === 'IN_PROGRESS' && saved.expiresAt !== null && Date.now() >= saved.expiresAt) persist(finishAttempt(saved))
        else { apply(saved); setSaveError('') }
        setLoadError('')
        setNow(Date.now())
      } catch { setLoadError('Không thể đọc bài làm. Hãy cho phép trình duyệt truy cập localStorage rồi thử tải lại.'); active.current = null; setAttempt(null) }
      finally { setLoaded(true) }
    }
    read()
    const storageChanged = (event: StorageEvent) => {
      if (event.key === null || event.key === STORAGE_PREFIX + attemptId) { read(); setConfirming(false) }
    }
    window.addEventListener('storage', storageChanged)
    return () => window.removeEventListener('storage', storageChanged)
  }, [apply, attemptId, persist])

  const activeId = attempt?.id, activeStatus = attempt?.status
  useEffect(() => {
    if (!activeId || activeStatus !== 'IN_PROGRESS') return
    const tick = () => {
      const current = active.current, time = Date.now()
      setNow(time)
      if (current?.expiresAt !== null && current?.expiresAt !== undefined && time >= current.expiresAt) finish()
    }
    tick()
    const interval = window.setInterval(tick, 1000)
    window.addEventListener('focus', tick)
    document.addEventListener('visibilitychange', tick)
    return () => { window.clearInterval(interval); window.removeEventListener('focus', tick); document.removeEventListener('visibilitychange', tick) }
  }, [activeId, activeStatus, finish])

  // Warn only if persistence failed; successfully saved drafts can be resumed at any time.
  useEffect(() => {
    if (!saveError) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [saveError])

  function changeAnswer(answer: Answer) {
    const current = active.current
    if (!current || current.status !== 'IN_PROGRESS') return
    if (current.expiresAt !== null && Date.now() >= current.expiresAt) { finish(); return }
    persist(updateAnswer(current, current.questions[current.currentIndex].id, answer))
  }
  function navigate(index: number) {
    const current = active.current
    if (!current || current.status !== 'IN_PROGRESS') return
    if (current.expiresAt !== null && Date.now() >= current.expiresAt) { finish(); return }
    persist({ ...current, currentIndex: Math.max(0, Math.min(29, index)), revision: current.revision + 1 })
    requestAnimationFrame(() => questionHeading.current?.focus())
  }
  function check() {
    const current = active.current
    if (current?.mode !== 'PRACTICE' || current.status !== 'IN_PROGRESS') return
    persist({ ...current, checked: { ...current.checked, [current.questions[current.currentIndex].id]: true }, revision: current.revision + 1 })
  }

  if (!loaded) return <div className={styles.page}><p role="status">Đang khôi phục bài làm…</p></div>
  if (!attempt || loadError) return <div className={styles.page}><div className={styles.card}><h1>Chưa mở được bài làm</h1><p role="alert">{loadError}</p><Link className={styles.primary} href={EXAM_PATH}>Về danh sách bài làm</Link></div></div>
  const q = attempt.questions[attempt.currentIndex]
  const completed = attempt.questions.filter(question => isComplete(question, attempt.answers[question.id])).length
  const checked = Boolean(attempt.checked[q.id]) && attempt.mode === 'PRACTICE'
  const correct = isCorrect(q, attempt.answers[q.id])
  const remaining = attempt.expiresAt === null ? null : Math.max(0, Math.ceil((attempt.expiresAt - now) / 1000))
  const elapsed = Math.max(0, Math.floor((now - attempt.startedAt) / 1000))
  const seconds = remaining ?? elapsed
  const firstIncomplete = attempt.questions.findIndex(question => !isComplete(question, attempt.answers[question.id]))
  return <div className={styles.page}>
    <Link className={styles.back} href={EXAM_PATH}>← Danh sách bài làm</Link>
    {saveError && <div className={styles.error} role="alert">{saveError} <button className={styles.textButton} onClick={() => persist(active.current!)}>Thử lưu lại</button></div>}
    {attempt.result ? <ExamResult key={attempt.id} attempt={attempt} /> : <>
      <header className={styles.sessionHeader}><div><p className={styles.eyebrow}>TOÁN LỚP 1 · BỘ ĐỀ 01</p><h1>{attempt.mode === 'PRACTICE' ? 'Cùng bé luyện tập' : 'Bé làm bài kiểm tra'}</h1>
        <p>{completed}/30 câu đã trả lời · Tối đa 300 điểm</p></div>
        <div className={`${styles.timer} ${remaining !== null && remaining < 120 ? styles.wrongText : ''}`} role="timer" aria-label={remaining === null ? 'Thời gian đã làm' : 'Thời gian còn lại'}>
          <small>{remaining === null ? 'Đã làm · Không giới hạn' : 'Thời gian còn lại'}</small><strong>{Math.floor(seconds / 60).toString().padStart(2, '0')}:{(seconds % 60).toString().padStart(2, '0')}</strong>
        </div></header>
      <div className={styles.progress} role="progressbar" aria-label="Tiến độ trả lời" aria-valuenow={completed} aria-valuemin={0} aria-valuemax={30}><span style={{ width: `${completed / 30 * 100}%` }} /></div>
      <div className={styles.workspace}>
        <section className={styles.questionCard} aria-labelledby="question-title">
          <div className={styles.sectionHeading}><span className={styles.badge}>Câu {attempt.currentIndex + 1} / 30</span><span className={styles.muted}>{TYPE_LABELS[q.type]} · 10 điểm</span></div>
          <h2 id="question-title" ref={questionHeading} tabIndex={-1}>{q.prompt}</h2>
          <QuestionRenderer key={q.id} question={q} answer={attempt.answers[q.id]} onChange={changeAnswer} />
          {attempt.mode === 'PRACTICE' && <div className={styles.practiceCheck}>
            <button className={styles.secondary} onClick={check} disabled={!isComplete(q, attempt.answers[q.id])}>Kiểm tra câu này</button>
            {checked && <div role="status" className={`${styles.feedback} ${correct ? styles.correctFeedback : styles.wrongFeedback}`}><strong>{correct ? '✓ Đúng rồi, bé giỏi lắm!' : 'Bé thử lại nhé!'}</strong>
              <p>Đáp án: {correctAnswerText(q)}</p><p>{q.explanation}</p></div>}
          </div>}
          <div className={styles.questionNav}><button className={styles.secondary} onClick={() => navigate(attempt.currentIndex - 1)} disabled={attempt.currentIndex === 0}>← Câu trước</button>
            {attempt.currentIndex < 29 ? <button className={styles.primary} onClick={() => navigate(attempt.currentIndex + 1)}>Câu tiếp →</button>
              : <button className={styles.primary} onClick={() => setConfirming(true)}>Nộp bài</button>}</div>
        </section>
        <aside className={styles.sidebar}><h2>Các câu hỏi</h2><p className={styles.muted}>Bấm số để chuyển câu.</p>
          <nav className={styles.questionGrid} aria-label="Điều hướng 30 câu hỏi">{attempt.questions.map((question, index) => {
            const answered = isComplete(question, attempt.answers[question.id])
            return <button key={question.id} type="button" aria-current={index === attempt.currentIndex ? 'step' : undefined}
              aria-label={`Câu ${index + 1}${answered ? ', đã trả lời' : ', chưa trả lời đầy đủ'}`}
              className={`${answered ? styles.answered : ''} ${index === attempt.currentIndex ? styles.current : ''}`} onClick={() => navigate(index)}>{index + 1}</button>
          })}</nav>
          <p className={styles.legend}><span /> Đã trả lời đầy đủ</p>
          <button className={styles.secondary} onClick={() => navigate(firstIncomplete)} disabled={firstIncomplete < 0}>Đến câu chưa làm</button>
          <button className={styles.primary} onClick={() => setConfirming(true)}>Nộp bài</button>
          <p className={styles.muted} role="status">{saveError ? 'Bài chưa được lưu đầy đủ.' : 'Đã tự động lưu trên trình duyệt này.'}</p>
        </aside>
      </div>
      {confirming && <SubmitDialog incomplete={30 - completed} onCancel={() => setConfirming(false)} onSubmit={finish} />}
    </>}
  </div>
}
