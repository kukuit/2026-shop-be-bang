'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { EXAM_PATH } from '@/lib/exams/math-grade-1/config'
import { createAttempt, createAttemptId, expireAttempts, listAttempts, saveAttempt, STORAGE_ERROR, STORAGE_PREFIX } from '@/lib/exams/math-grade-1/storage'
import { isComplete } from '@/lib/exams/math-grade-1/grading'
import type { Attempt, ExamMode } from '@/lib/exams/math-grade-1/types'
import styles from './exam.module.css'

export default function ExamHistory() {
  const router = useRouter()
  const [attempts, setAttempts] = useState<Attempt[]>([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const [invalidCount, setInvalidCount] = useState(0)
  const [mode, setMode] = useState<ExamMode>('PRACTICE')
  const [creating, setCreating] = useState(false)
  const refresh = useCallback(() => {
    try {
      const saved = listAttempts()
      setAttempts(expireAttempts(saved.attempts))
      setInvalidCount(saved.invalidCount)
      setError('')
    } catch { setError(STORAGE_ERROR) }
    setLoaded(true)
  }, [])
  useEffect(() => {
    refresh()
    const onStorage = (event: StorageEvent) => { if (event.key === null || event.key.startsWith(STORAGE_PREFIX)) refresh() }
    window.addEventListener('storage', onStorage)
    window.addEventListener('focus', refresh)
    const timer = window.setInterval(refresh, 15000)
    return () => { window.removeEventListener('storage', onStorage); window.removeEventListener('focus', refresh); window.clearInterval(timer) }
  }, [refresh])
  function start() {
    if (creating) return
    setCreating(true)
    try {
      const id = createAttemptId(), attempt = createAttempt(id, mode)
      saveAttempt(attempt)
      router.push(`${EXAM_PATH}/${id}`)
    } catch { setError(STORAGE_ERROR); setCreating(false) }
  }
  const completed = attempts.filter(a => a.result)
  return <div className={styles.page}>
    <header className={styles.hero}>
      <Link href="/game" className={styles.back}>← Bé học & chơi</Link>
      <p className={styles.eyebrow}>TOÁN LỚP 1 · BỘ ĐỀ 01</p>
      <h1>Cùng bé chinh phục<br /><span>30 câu Toán vui</span></h1>
      <p>Ôn tập các số từ 0 đến 10 qua 13 dạng câu hỏi. Mỗi lượt là một bộ đề ngẫu nhiên mới.</p>
      <div className={styles.facts}><span>30 câu hỏi</span><span>10 điểm / câu</span><span>Tối đa 300 điểm</span></div>
      <div className={styles.startPanel}>
        <fieldset className={styles.modePicker}><legend>Chọn chế độ làm bài</legend>
          <label><input type="radio" name="mode" value="PRACTICE" checked={mode === 'PRACTICE'} onChange={() => setMode('PRACTICE')} />
            <span><strong>Luyện tập</strong><small>Không giới hạn giờ · Kiểm tra từng câu</small></span></label>
          <label><input type="radio" name="mode" value="TEST" checked={mode === 'TEST'} onChange={() => setMode('TEST')} />
            <span><strong>Kiểm tra</strong><small>30 phút · Chấm điểm sau khi nộp</small></span></label>
        </fieldset>
        <button className={styles.primary} onClick={start} disabled={!loaded || creating}>{creating ? 'Đang tạo đề…' : 'Làm bài →'}</button>
      </div>
    </header>
    {error && <div className={styles.error} role="alert">{error} <button onClick={refresh} className={styles.textButton}>Thử lại</button></div>}
    <section className={styles.stats} aria-label="Tổng quan các lượt làm bài">
      <div><strong>{completed.length}</strong><span>Lượt đã hoàn thành</span></div>
      <div><strong>{completed.length ? Math.max(...completed.map(a => a.result!.score)) : '—'}<small> / 300</small></strong><span>Điểm cao nhất</span></div>
      <div><strong>{attempts.length - completed.length}</strong><span>Lượt đang làm</span></div>
    </section>
    <section className={styles.history}>
      <div className={styles.sectionHeading}><h2>Lịch sử làm bài</h2><span>{attempts.length} phiên</span></div>
      <p className={styles.muted}>Bài làm được lưu trên trình duyệt và thiết bị này. Bé có thể tiếp tục bài dở hoặc xem lại từng câu của bài đã nộp.</p>
      {invalidCount > 0 && <p role="status" className={styles.error}>Có {invalidCount} phiên có dữ liệu không hợp lệ nên chưa thể hiển thị. Dữ liệu gốc vẫn được giữ.</p>}
      {!loaded ? <p role="status">Đang tải lịch sử…</p> : attempts.length === 0 ? <div className={styles.empty}>
        <span aria-hidden="true">✏️</span><h3>Bé chưa có bài làm nào</h3><p>Bấm “Làm bài” phía trên để bắt đầu nhé!</p>
      </div> : <ol className={styles.attemptList}>{attempts.map((attempt, i) => <li key={attempt.id}>
        <div><strong>Lượt {attempts.length - i} <span className={styles.badge}>{attempt.mode === 'PRACTICE' ? 'Luyện tập' : 'Kiểm tra'}</span></strong>
          <time dateTime={new Date(attempt.startedAt).toISOString()}>{new Date(attempt.startedAt).toLocaleString('vi-VN')}</time>
          <small>{attempt.result ? `Đúng ${attempt.result.correct} · Sai ${attempt.result.wrong} · Chưa trả lời ${attempt.result.unanswered}${attempt.status === 'EXPIRED' ? ' · Hết giờ' : ''}`
            : `Đang làm · Đã trả lời ${attempt.questions.filter(q => isComplete(q, attempt.answers[q.id])).length}/30 câu`}</small></div>
        <div className={styles.attemptAction}><strong className={styles.score}>{attempt.result ? `${attempt.result.score}/300` : 'Chưa nộp'}</strong>
          <Link className={styles.secondary} href={`${EXAM_PATH}/${attempt.id}`}>{attempt.result ? 'Xem bài làm' : 'Tiếp tục làm'} →</Link></div>
      </li>)}</ol>}
    </section>
  </div>
}
