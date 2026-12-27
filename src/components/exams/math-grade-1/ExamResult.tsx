'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { EXAM_PATH, TYPE_LABELS } from '@/lib/exams/math-grade-1/config'
import { answerText, correctAnswerText } from '@/lib/exams/math-grade-1/grading'
import { createAttempt, createAttemptId, saveAttempt, STORAGE_ERROR } from '@/lib/exams/math-grade-1/storage'
import type { Attempt, QuestionType } from '@/lib/exams/math-grade-1/types'
import QuestionRenderer from './QuestionRenderer'
import styles from './exam.module.css'

export default function ExamResult({ attempt }: { attempt: Attempt }) {
  const result = attempt.result!, router = useRouter()
  const [filter, setFilter] = useState('all')
  const [topic, setTopic] = useState('all')
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const weakTypes = result.byType.filter(t => t.wrong + t.unanswered > 0).map(t => t.type)
  const visible = attempt.questions.filter(q => {
    const g = result.grades.find(grade => grade.questionId === q.id)!
    return (topic === 'all' || q.type === topic) && (filter === 'all' || (filter === 'wrong' ? g.answered && !g.correct : filter === 'correct' ? g.correct : !g.answered))
  })
  function newExam(focus: QuestionType[] = []) {
    if (creating) return
    setCreating(true)
    try {
      const id = createAttemptId()
      saveAttempt(createAttempt(id, 'PRACTICE', Date.now(), focus))
      router.push(`${EXAM_PATH}/${id}`)
    } catch { setError(STORAGE_ERROR); setCreating(false) }
  }
  return <>
    <section className={styles.resultHero}>
      <p className={styles.eyebrow}>{attempt.status === 'EXPIRED' ? 'ĐÃ HẾT GIỜ · BÀI ĐÃ TỰ NỘP' : 'BÉ ĐÃ HOÀN THÀNH BÀI LÀM'}</p>
      <h1>{result.score === 300 ? 'Tuyệt vời, bé đúng tất cả!' : 'Mỗi lần luyện tập, bé giỏi hơn!'}</h1>
      <div className={styles.resultScore}>{result.score}<small> / 300 điểm</small></div>
      <p>{attempt.mode === 'PRACTICE' ? 'Luyện tập' : 'Kiểm tra'} · {new Date(attempt.submittedAt!).toLocaleString('vi-VN')} · Thời gian làm bài: {Math.floor(result.durationSeconds / 60)} phút {result.durationSeconds % 60} giây</p>
      <div className={styles.resultMetrics}><span>✓ Đúng <strong>{result.correct}</strong></span><span>✕ Sai <strong>{result.wrong}</strong></span>
        <span>Chưa trả lời <strong>{result.unanswered}</strong></span><span>Chính xác <strong>{result.accuracy}%</strong></span></div>
      <div className={styles.actions}><Link className={styles.secondary} href={EXAM_PATH}>← Danh sách bài làm</Link>
        <button className={styles.primary} disabled={creating} onClick={() => newExam()}>Tạo đề mới</button>
        {weakTypes.length > 0 && <button className={styles.secondary} disabled={creating} onClick={() => newExam(weakTypes)}>Luyện các dạng còn yếu trước</button>}</div>
      {weakTypes.length > 0 && <p className={styles.muted}>Đề luyện mới vẫn đủ 30 câu và 13 dạng; các dạng bé cần ôn sẽ xuất hiện trước.</p>}
      {error && <p className={styles.error} role="alert">{error}</p>}
    </section>
    <section className={styles.card}><h2>Kết quả theo 13 dạng câu hỏi</h2>
      <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Dạng câu hỏi</th><th>Đúng</th><th>Sai</th><th>Chưa trả lời</th></tr></thead>
        <tbody>{result.byType.map(t => <tr key={t.type}><th scope="row">{TYPE_LABELS[t.type]}</th><td>{t.correct}/{t.total}</td><td>{t.wrong}</td><td>{t.unanswered}</td></tr>)}</tbody></table></div>
    </section>
    <section className={styles.review}>
      <h2>Xem lại bài làm</h2>
      <div className={styles.filters} role="group" aria-label="Lọc bài làm">
        {[['all', 'Tất cả (30)'], ['wrong', `Câu sai (${result.wrong})`], ['correct', `Câu đúng (${result.correct})`], ['unanswered', `Chưa trả lời (${result.unanswered})`]].map(([value, label]) =>
          <button key={value} className={filter === value ? styles.primary : styles.secondary} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
        <select aria-label="Lọc theo dạng câu hỏi" value={topic} onChange={e => setTopic(e.target.value)} className={styles.select}>
          <option value="all">Tất cả dạng câu hỏi</option>{result.byType.map(t => <option key={t.type} value={t.type}>{TYPE_LABELS[t.type]}</option>)}
        </select>
      </div>
      {visible.length === 0 && <p className={styles.empty}>Không có câu hỏi trong bộ lọc này.</p>}
      {visible.map(q => {
        const grade = result.grades.find(g => g.questionId === q.id)!, index = attempt.questions.findIndex(item => item.id === q.id)
        return <article key={q.id} className={styles.reviewCard}>
          <div className={styles.sectionHeading}><span className={styles.badge}>Câu {index + 1} · {TYPE_LABELS[q.type]}</span>
            <strong className={grade.correct ? styles.correctText : grade.answered ? styles.wrongText : styles.muted}>{grade.correct ? '✓ Đúng · +10 điểm' : grade.answered ? '✕ Sai · 0 điểm' : 'Chưa trả lời · 0 điểm'}</strong></div>
          <h3>{q.prompt}</h3>
          <QuestionRenderer question={q} answer={attempt.answers[q.id]} onChange={() => undefined} disabled />
          <div className={`${styles.feedback} ${grade.correct ? styles.correctFeedback : styles.wrongFeedback}`}>
            <p><strong>Bài làm của bé:</strong> {answerText(q, attempt.answers[q.id])}</p>
            <p><strong>Đáp án đúng:</strong> {correctAnswerText(q)}</p><p>{q.explanation}</p>
          </div>
        </article>
      })}
    </section>
  </>
}
