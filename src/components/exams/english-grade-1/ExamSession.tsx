'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { EXAM_PATH, TYPE_LABELS } from '@/lib/exams/english-grade-1-unit-1-8/config'
import { isComplete } from '@/lib/exams/english-grade-1-unit-1-8/grading'
import { attemptStorageKey, finishAttempt, loadAttempt, saveAttempt, STORAGE_ERROR, updateAnswer } from '@/lib/exams/english-grade-1-unit-1-8/storage'
import type { ExamAnswer, ExamAttempt } from '@/lib/exams/english-grade-1-unit-1-8/types'
import { ExamAudioProvider, useExamAudio } from './ExamAudio'
import QuestionRenderer from './QuestionRenderer'
import ExamResult from './ExamResult'
import { useExamOwner } from './useExamOwner'
import shared from '../math-grade-1/exam.module.css'
import styles from './exam.module.css'

function SubmitDialog({ incomplete, onCancel, onSubmit }: { incomplete: number; onCancel: () => void; onSubmit: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { const element = dialog.current; element?.showModal(); return () => element?.close() }, [])
  return <dialog className={`${shared.dialog} ${styles.dialog}`} ref={dialog} aria-labelledby="english-submit-title" onCancel={e => { e.preventDefault(); onCancel() }}>
    <h2 id="english-submit-title">Bé muốn nộp bài chưa?</h2><p>{incomplete ? `Bé còn ${incomplete} câu chưa trả lời đầy đủ. Bé có muốn nộp bài không?` : 'Bé đã trả lời đủ 30 câu. Cùng xem kết quả nhé!'}</p>
    <div className={shared.actions}><button autoFocus className={shared.secondary} onClick={onCancel}>Tiếp tục làm bài</button><button className={shared.primary} onClick={onSubmit}>Nộp bài và xem điểm</button></div>
  </dialog>
}
function Session({ ownerId, attemptId }: { ownerId: string; attemptId: string }) {
  const [attempt, setAttempt] = useState<ExamAttempt | null>(null), active = useRef<ExamAttempt | null>(null)
  const [loaded, setLoaded] = useState(false), [error, setError] = useState(''), [saveError, setSaveError] = useState('')
  const [locked, setLocked] = useState(false), [now, setNow] = useState(0), [confirming, setConfirming] = useState(false)
  const pendingFocus = useRef<string>()
  const { stop } = useExamAudio()
  const apply = useCallback((next: ExamAttempt | null) => { active.current = next; setAttempt(next) }, [])
  const persist = useCallback((next: ExamAttempt) => {
    try { saveAttempt(next); setSaveError(''); apply(next) }
    catch (e) {
      const message = e instanceof Error ? e.message : ''
      if (/tab khác|Dữ liệu/.test(message)) { setLocked(true); setSaveError(message) }
      else { apply(next); setSaveError(STORAGE_ERROR) }
    }
  }, [apply])
  const finish = useCallback(() => {
    const current = active.current
    if (!current || current.status !== 'in_progress') return
    stop(); persist(finishAttempt(current)); setConfirming(false)
  }, [persist, stop])
  const read = useCallback(() => {
    stop()
    try {
      const saved = loadAttempt(ownerId, attemptId)
      if (!saved) { apply(null); setError('Không tìm thấy bài làm của tài khoản hoặc phiên khách hiện tại trên trình duyệt này.'); return }
      apply(saved); setError(''); setSaveError(''); setLocked(false)
      if (saved.status === 'in_progress' && Date.now() >= saved.expiresAt) persist(finishAttempt(saved))
      setNow(Date.now())
    } catch { apply(null); setError('Chưa đọc được bài làm. Hãy cho phép truy cập localStorage và thử lại.') }
    finally { setLoaded(true) }
  }, [apply, attemptId, ownerId, persist, stop])
  useEffect(() => {
    read()
    const changed = (e: StorageEvent) => { if (e.key === null || e.key === attemptStorageKey(ownerId, attemptId)) { read(); setConfirming(false) } }
    window.addEventListener('storage', changed)
    return () => { window.removeEventListener('storage', changed); stop() }
  }, [attemptId, ownerId, read, stop])
  const status = attempt?.status
  useEffect(() => {
    if (status !== 'in_progress' || locked) return
    const tick = () => { setNow(Date.now()); if (active.current && Date.now() >= active.current.expiresAt) finish() }
    tick()
    const timer = window.setInterval(tick, 1000)
    window.addEventListener('focus', tick); document.addEventListener('visibilitychange', tick)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', tick); document.removeEventListener('visibilitychange', tick) }
  }, [finish, locked, status])
  useEffect(() => {
    if (!saveError) return
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [saveError])
  const page = attempt?.currentPage
  useEffect(() => {
    if (!pendingFocus.current) return
    document.getElementById(pendingFocus.current)?.focus()
    pendingFocus.current = undefined
  }, [page])
  function change(questionId: string, answer: ExamAnswer) {
    const current = active.current
    if (!current || locked || current.status !== 'in_progress') return
    if (Date.now() >= current.expiresAt) { finish(); return }
    persist(updateAnswer(current, questionId, answer))
  }
  function navigate(nextPage: number) {
    const current = active.current
    if (!current || locked || current.status !== 'in_progress') return
    if (Date.now() >= current.expiresAt) { finish(); return }
    stop()
    const index = Math.max(0, Math.min(current.questions.length - 1, nextPage)), id = current.questions[index].id
    pendingFocus.current = `question-${id}`
    if (index === current.currentPage) { document.getElementById(pendingFocus.current)?.focus(); pendingFocus.current = undefined }
    else persist({ ...current, currentPage: index, revision: current.revision + 1 })
  }
  if (!loaded) return <main className={shared.page}><p role="status">Đang khôi phục bài làm…</p></main>
  if (!attempt || error) return <main className={shared.page}><h1>Chưa mở được bài làm</h1><p role="alert" className={shared.error}>{error}</p><div className={shared.actions}>
    <button className={shared.secondary} onClick={read}>Thử lại</button><Link className={shared.primary} href={EXAM_PATH}>Về danh sách bài làm</Link></div></main>
  const completed = attempt.questions.filter(q => isComplete(q, attempt.answers[q.id])).length
  const firstIncomplete = attempt.questions.findIndex(q => !isComplete(q, attempt.answers[q.id]))
  const remaining = Math.max(0, Math.ceil((attempt.expiresAt - now) / 1000))
  return <main className={`${shared.page} ${styles.page}`}>
    {saveError && <div className={shared.error} role="alert">{saveError} {locked ? <button className={shared.textButton} onClick={read}>Tải lại bài làm</button>
      : <button className={shared.textButton} onClick={() => { if (active.current) persist(active.current) }}>Thử lưu lại</button>}</div>}
    {attempt.result ? <ExamResult attempt={attempt} /> : <>
      <header className={styles.sessionHeader}>
        <div><Link className={styles.back} href={EXAM_PATH}>← Danh sách bài làm</Link><h1>Tiếng Anh lớp 1 · Unit 1–8</h1><p>{completed}/30 câu đã hoàn thành</p></div>
        <div className={`${styles.timer} ${remaining < 120 ? styles.urgent : ''}`} role="timer" aria-label="Thời gian còn lại"><small>Còn lại</small>
          <strong>{Math.floor(remaining / 60).toString().padStart(2, '0')}:{(remaining % 60).toString().padStart(2, '0')}</strong></div>
        <button type="button" className={shared.primary} onClick={() => { stop(); setConfirming(true) }} disabled={locked}>Nộp bài</button>
      </header>
      <div className={shared.progress} role="progressbar" aria-label="Tiến độ làm bài" aria-valuemin={0} aria-valuemax={30} aria-valuenow={completed}><span style={{ width: `${completed / 30 * 100}%` }} /></div>
      <div className={shared.workspace}>
        <section className={styles.questions} aria-label={`Câu hỏi ${attempt.currentPage + 1} trên 30`}>{attempt.questions.slice(attempt.currentPage, attempt.currentPage + 1).map(q => <article
          className={styles.questionCard} key={q.id} id={`question-${q.id}`} tabIndex={-1} data-question-id={q.id} data-question-type={q.type}>
          <div className={shared.sectionHeading}><span className={shared.badge}>Câu {attempt.currentPage + 1} · Unit {q.unitId}</span><span className={shared.muted}>{TYPE_LABELS[q.type]} · 10 điểm</span></div>
          <h2 lang="en">{q.instruction}</h2><p className={styles.hint}>{q.hint}</p>
          <QuestionRenderer question={q} answer={attempt.answers[q.id]} onChange={answer => change(q.id, answer)} disabled={locked} />
        </article>)}</section>
        <aside id="english-navigator" className={shared.sidebar} aria-labelledby="english-navigator-title">
          <h2 id="english-navigator-title">Các câu hỏi</h2><p className={shared.muted}>Bấm số để chuyển câu.</p>
          <nav className={`${shared.questionGrid} ${styles.questionGrid}`} aria-label="Điều hướng 30 câu hỏi">{attempt.questions.map((q, i) => {
            const answered = isComplete(q, attempt.answers[q.id])
            return <button type="button" key={q.id} disabled={locked} data-answered={answered}
              className={`${answered ? shared.answered : ''} ${i === attempt.currentPage ? shared.current : ''}`}
              aria-current={i === attempt.currentPage ? 'step' : undefined} aria-label={`Câu ${i + 1}${answered ? ', đã trả lời' : ', chưa hoàn thành'}`}
              onClick={() => navigate(i)}>{i + 1}</button>
          })}</nav>
          <p className={shared.legend}><span aria-hidden="true" /> Đã trả lời đầy đủ</p>
          <button type="button" className={shared.secondary} onClick={() => navigate(firstIncomplete)} disabled={locked || firstIncomplete < 0}>Đến câu chưa làm</button>
          <button type="button" className={shared.primary} onClick={() => { stop(); setConfirming(true) }} disabled={locked}>Nộp bài</button>
          <p role="status" className={shared.muted}>{saveError ? 'Bài chưa được lưu đầy đủ.' : 'Đã tự động lưu trên trình duyệt này.'}</p>
        </aside>
      </div>
      <footer className={styles.pagination} aria-label="Điều hướng câu hỏi"><button className={shared.secondary} disabled={attempt.currentPage === 0 || locked} onClick={() => navigate(attempt.currentPage - 1)}>← Câu trước</button>
        <span>Câu {attempt.currentPage + 1}/30</span>{attempt.currentPage < attempt.questions.length - 1
          ? <button className={shared.primary} disabled={locked} onClick={() => navigate(attempt.currentPage + 1)}>Câu tiếp →</button>
          : <button className={shared.primary} disabled={locked} onClick={() => { stop(); setConfirming(true) }}>Nộp bài</button>}</footer>
      {confirming && <SubmitDialog incomplete={30 - completed} onCancel={() => setConfirming(false)} onSubmit={finish} />}
    </>}
  </main>
}
export default function ExamSession({ attemptId }: { attemptId: string }) {
  const owner = useExamOwner()
  if (owner.loading) return <main className={shared.page}><p role="status">Đang tải bài kiểm tra…</p></main>
  if (owner.error) return <main className={shared.page}><p role="alert" className={shared.error}>{owner.error}</p><button className={shared.secondary} onClick={owner.refresh}>Thử lại</button></main>
  return <ExamAudioProvider key={`${owner.ownerId}:${attemptId}`}><Session ownerId={owner.ownerId} attemptId={attemptId} /></ExamAudioProvider>
}
