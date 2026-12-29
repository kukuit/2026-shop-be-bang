'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { BookOpen, Clock3, Headphones, Trophy } from 'lucide-react'
import { EXAM_PATH } from '@/lib/exams/english-grade-1-unit-1-8/config'
import { UNITS } from '@/lib/exams/english-grade-1-unit-1-8/data'
import { createAttempt, expireAttempts, listAttempts, ownerPrefix, saveAttempt, STORAGE_ERROR } from '@/lib/exams/english-grade-1-unit-1-8/storage'
import { isComplete } from '@/lib/exams/english-grade-1-unit-1-8/grading'
import type { ExamAttempt } from '@/lib/exams/english-grade-1-unit-1-8/types'
import { AudioButton, audioSupported, ExamAudioProvider } from './ExamAudio'
import { useExamOwner } from './useExamOwner'
import shared from '../math-grade-1/exam.module.css'
import styles from './exam.module.css'

function Landing({ ownerId, userId }: { ownerId: string; userId?: string }) {
  const router = useRouter()
  const [attempts, setAttempts] = useState<ExamAttempt[]>([]), [loaded, setLoaded] = useState(false)
  const [invalidCount, setInvalidCount] = useState(0), [error, setError] = useState('')
  const [creating, setCreating] = useState(false), [supported, setSupported] = useState(false)
  const refresh = useCallback(() => {
    try {
      const saved = listAttempts(ownerId)
      setAttempts(saved.attempts); setInvalidCount(saved.invalidCount)
      setAttempts(expireAttempts(saved.attempts)); setError('')
    } catch { setError(STORAGE_ERROR) }
    setLoaded(true)
  }, [ownerId])
  useEffect(() => {
    refresh(); setSupported(audioSupported())
    const onStorage = (event: StorageEvent) => { if (event.key === null || event.key.startsWith(ownerPrefix(ownerId))) refresh() }
    window.addEventListener('storage', onStorage); window.addEventListener('focus', refresh)
    const timer = window.setInterval(refresh, 15000)
    return () => { window.removeEventListener('storage', onStorage); window.removeEventListener('focus', refresh); window.clearInterval(timer) }
  }, [ownerId, refresh])
  function start() {
    if (creating || !supported) return
    setCreating(true)
    try {
      const attempt = createAttempt(ownerId, userId, attempts[0])
      saveAttempt(attempt)
      router.push(`${EXAM_PATH}/${attempt.attemptId}`)
    } catch (e) { setError(e instanceof Error && e.message.startsWith('Chưa tạo') ? e.message : STORAGE_ERROR); setCreating(false) }
  }
  const completed = attempts.filter(a => a.result), pending = attempts.find(a => a.status === 'in_progress')
  return <main className={`${shared.page} ${styles.page}`}>
    <header className={styles.hero}>
      <div><Link href="/home" className={shared.back}>← Về cửa hàng</Link>
        <p className={shared.eyebrow}>TIẾNG ANH LỚP 1 · UNIT 1–8</p>
        <h1>Kiểm tra tiếng Anh lớp 1</h1><p className={styles.subtitle}>Ôn tập Unit 1–8 · Mỗi lần làm bài là một hành trình mới.</p>
        <div className={styles.facts}><span><BookOpen size={18} />30 câu hỏi</span><span><Clock3 size={18} />30 phút</span><span><Trophy size={18} />300 điểm</span><span><Headphones size={18} />12 dạng câu</span></div>
        <div className={shared.actions}><button type="button" className={shared.primary} onClick={start} disabled={!loaded || creating || !supported}>
          {creating ? 'Đang tạo đề…' : 'Bắt đầu làm bài →'}</button>
          {pending && <Link className={shared.secondary} href={`${EXAM_PATH}/${pending.attemptId}`}>Tiếp tục bài đang làm</Link>}
          <a className={shared.secondary} href="#english-exam-history">Lịch sử làm bài</a></div>
      </div>
      <aside className={styles.soundCheck}><Headphones size={34} /><h2>Bé sẵn sàng chưa?</h2>
        <p>Có 5 câu nghe. Bật âm thanh và thử loa trước khi bắt đầu nhé.</p>
        <AudioButton id="audio-check" label="Thử âm thanh" request={{ text: 'ball', src: '/games/lessons/lop-1/tieng-anh/bai-1/voices/ball.mp3' }} />
        <small>Đồng hồ chỉ chạy khi bé bắt đầu làm bài.</small>
      </aside>
    </header>
    {loaded && !supported && <p role="alert" className={shared.error}>Trình duyệt này chưa hỗ trợ âm thanh cho câu nghe. Hãy mở bài bằng trình duyệt có hỗ trợ phát audio.</p>}
    {error && <p role="alert" className={shared.error}>{error} <button className={shared.textButton} onClick={refresh}>Thử lại</button></p>}
    <section className={styles.units} aria-label="8 chủ đề ôn tập">{UNITS.map(unit => <div key={unit.id}>
      <span>Unit {unit.id} · {unit.letter.toUpperCase()}/{unit.letter}</span><h2 lang="en">{unit.title}</h2><p>{unit.meaning}</p>
    </div>)}</section>
    <section className={shared.stats} aria-label="Tổng quan"><div><strong>{completed.length}</strong><span>Lượt đã hoàn thành</span></div>
      <div><strong>{completed.length ? Math.max(...completed.map(a => a.result!.score)) : '—'}<small> / 300</small></strong><span>Điểm cao nhất</span></div>
      <div><strong>{attempts.length - completed.length}</strong><span>Lượt đang làm</span></div></section>
    <section id="english-exam-history" className={shared.history}>
      <div className={shared.sectionHeading}><h2>Lịch sử làm bài</h2><span>{attempts.length} lượt</span></div>
      <p className={shared.muted}>Lưu trên trình duyệt và thiết bị này, theo {userId ? 'tài khoản hiện tại' : 'phiên khách'}. Bé có thể tiếp tục bài dở hoặc xem lại bài đã nộp.</p>
      {invalidCount > 0 && <p role="status" className={shared.error}>Có {invalidCount} phiên không hợp lệ chưa thể hiển thị. Dữ liệu gốc vẫn được giữ.</p>}
      {!loaded ? <p role="status">Đang tải lịch sử…</p> : !attempts.length ? <p className={shared.empty}>Bé chưa có bài làm nào. Cùng bắt đầu nhé!</p>
        : <ol className={shared.attemptList}>{attempts.map((a, index) => <li key={a.attemptId}>
          <div><strong>Lượt {attempts.length - index}</strong><time dateTime={new Date(a.startedAt).toISOString()}>{new Date(a.startedAt).toLocaleString('vi-VN')}</time>
            <small>{a.result ? `Đúng ${a.result.correctCount} · Sai ${a.result.wrongCount} · Chưa làm ${a.result.unansweredCount}${a.status === 'expired' ? ' · Hết giờ' : ''}`
              : `Đang làm · ${a.questions.filter(q => isComplete(q, a.answers[q.id])).length}/30 câu`}</small></div>
          <div className={shared.attemptAction}><strong className={shared.score}>{a.result ? `${a.result.score}/300` : 'Chưa nộp'}</strong>
            <Link className={shared.secondary} href={`${EXAM_PATH}/${a.attemptId}`}>{a.result ? 'Xem bài làm' : 'Tiếp tục làm'} →</Link></div>
        </li>)}</ol>}
    </section>
  </main>
}
export default function ExamLanding() {
  const owner = useExamOwner()
  if (owner.loading) return <main className={shared.page}><p role="status">Đang tải bài kiểm tra…</p></main>
  if (owner.error) return <main className={shared.page}><p role="alert" className={shared.error}>{owner.error}</p><button className={shared.secondary} onClick={owner.refresh}>Thử lại</button></main>
  return <ExamAudioProvider key={owner.ownerId}><Landing ownerId={owner.ownerId} userId={owner.userId} /></ExamAudioProvider>
}
