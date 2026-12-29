'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { EXAM_PATH, TYPE_LABELS } from '@/lib/exams/english-grade-1-unit-1-8/config'
import { answerText, correctAnswerText } from '@/lib/exams/english-grade-1-unit-1-8/grading'
import { createAttempt, saveAttempt, STORAGE_ERROR } from '@/lib/exams/english-grade-1-unit-1-8/storage'
import type { ExamAttempt, Statistic } from '@/lib/exams/english-grade-1-unit-1-8/types'
import { AudioButton, useExamAudio } from './ExamAudio'
import QuestionRenderer, { ExamImage } from './QuestionRenderer'
import shared from '../math-grade-1/exam.module.css'
import styles from './exam.module.css'

function Statistics({ title, rows }: { title: string; rows: Statistic[] }) {
  return <section className={shared.card}><h2>{title}</h2><div className={styles.statistics}>{rows.map(row => <div key={row.id}>
    <div><strong>{row.label}</strong><span>{row.correct}/{row.total} · {row.accuracy}%</span></div>
    <div className={styles.statBar} role="progressbar" aria-label={row.label} aria-valuemin={0} aria-valuemax={row.total} aria-valuenow={row.correct}>
      <span style={{ width: `${row.accuracy}%` }} /></div>
  </div>)}</div></section>
}
export default function ExamResult({ attempt }: { attempt: ExamAttempt }) {
  const result = attempt.result!, router = useRouter(), { stop } = useExamAudio()
  const [filter, setFilter] = useState('all'), [unit, setUnit] = useState('all'), [type, setType] = useState('all')
  const [creating, setCreating] = useState(false), [error, setError] = useState('')
  const rating = result.accuracy >= 90 ? 'Xuất sắc!' : result.accuracy >= 80 ? 'Rất tốt!' : result.accuracy >= 60 ? 'Khá lắm!' : 'Cùng luyện thêm nhé!'
  const visible = attempt.questions.filter(q => {
    const g = result.grades.find(g => g.questionId === q.id)!
    return (unit === 'all' || String(q.unitId) === unit) && (type === 'all' || q.type === type)
      && (filter === 'all' || (filter === 'correct' ? g.correct : filter === 'wrong' ? g.answered && !g.correct : !g.answered))
  })
  function newExam() {
    if (creating) return
    setCreating(true); stop()
    try {
      const next = createAttempt(attempt.ownerId, attempt.userId, attempt)
      saveAttempt(next); router.push(`${EXAM_PATH}/${next.attemptId}`)
    } catch { setError(STORAGE_ERROR); setCreating(false) }
  }
  return <>
    <Link className={shared.back} href={EXAM_PATH}>← Danh sách bài làm</Link>
    <section className={shared.resultHero}>
      <p className={shared.eyebrow}>{attempt.status === 'expired' ? 'ĐÃ HẾT GIỜ · BÀI ĐÃ TỰ NỘP' : 'BÉ ĐÃ HOÀN THÀNH BÀI LÀM'}</p>
      <h1>{rating}</h1><p>Tiếng Anh lớp 1 · Unit 1–8</p><div className={shared.resultScore}>{result.score}<small> / 300 điểm</small></div>
      <p>{new Date(result.submittedAt).toLocaleString('vi-VN')} · {Math.floor(result.durationSeconds / 60)} phút {result.durationSeconds % 60} giây</p>
      <div className={shared.resultMetrics}><span>✓ Đúng <strong>{result.correctCount}</strong></span><span>✕ Sai <strong>{result.wrongCount}</strong></span>
        <span>Chưa trả lời <strong>{result.unansweredCount}</strong></span><span>Chính xác <strong>{result.accuracy}%</strong></span></div>
      <div className={shared.actions}><a className={shared.secondary} href="#exam-review">Xem lại bài làm</a><button className={shared.primary} disabled={creating} onClick={newExam}>{creating ? 'Đang tạo đề…' : 'Làm đề mới'}</button>
        <Link className={shared.secondary} href="/game/lop-1/tieng-anh">Về trang ôn tập</Link></div>
      {error && <p className={shared.error} role="alert">{error}</p>}
    </section>
    <div className={styles.statisticsColumns}><Statistics title="Kết quả theo Unit" rows={result.unitStatistics} /><Statistics title="Kết quả theo kỹ năng" rows={result.skillStatistics} /></div>
    <Statistics title="Kết quả theo dạng câu hỏi" rows={result.typeStatistics} />
    {(result.weakVocabulary.length > 0 || result.weakLetters.length > 0) && <section className={shared.card}><h2>Cùng ôn tập thêm</h2>
      {result.weakLetters.length > 0 && <p className={styles.weakLetters}>Chữ cái cần ôn: {result.weakLetters.map(l => `${l.letter.toUpperCase()}/${l.letter} (${l.mistakes} câu)`).join(', ')}.</p>}
      <div className={styles.weakWords}>{result.weakVocabulary.map(item => <div key={item.vocabulary.id}>
        <ExamImage image={item.vocabulary.image} label={item.vocabulary.meaning} /><strong lang="en">{item.vocabulary.word}</strong><p>{item.vocabulary.meaning}</p>
        <small>Unit {item.unitIds.join(', ')} · {item.mistakes} câu cần ôn</small><AudioButton id={`weak-${item.vocabulary.id}`} label="Nghe phát âm" request={{ text: item.vocabulary.word, src: item.vocabulary.audio }} />
      </div>)}</div>
    </section>}
    <section id="exam-review" className={shared.review}><h2>Xem lại bài làm</h2>
      <div className={shared.filters} role="group" aria-label="Lọc bài làm">{[['all', 'Tất cả (30)'], ['correct', `Câu đúng (${result.correctCount})`], ['wrong', `Câu sai (${result.wrongCount})`], ['unanswered', `Chưa trả lời (${result.unansweredCount})`]].map(([value, label]) =>
        <button key={value} className={filter === value ? shared.primary : shared.secondary} aria-pressed={filter === value} onClick={() => { stop(); setFilter(value) }}>{label}</button>)}
        <select className={shared.select} aria-label="Lọc theo Unit" value={unit} onChange={e => { stop(); setUnit(e.target.value) }}><option value="all">Tất cả Unit</option>{result.unitStatistics.map(u => <option key={u.id} value={u.id}>{u.label}</option>)}</select>
        <select className={shared.select} aria-label="Lọc theo dạng câu hỏi" value={type} onChange={e => { stop(); setType(e.target.value) }}><option value="all">Tất cả dạng câu</option>{Object.entries(TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
      </div>
      {!visible.length && <p className={shared.empty}>Không có câu hỏi trong bộ lọc này.</p>}
      {visible.map(q => {
        const g = result.grades.find(g => g.questionId === q.id)!, answer = attempt.answers[q.id]
        return <article key={q.id} className={`${styles.questionCard} ${styles.reviewCard}`} data-question-id={q.id}>
          <div className={shared.sectionHeading}><span className={shared.badge}>Câu {attempt.questions.indexOf(q) + 1} · Unit {q.unitId} · {TYPE_LABELS[q.type]}</span>
            <strong className={g.correct ? shared.correctText : g.answered ? shared.wrongText : shared.muted}>{g.correct ? '✓ Đúng · +10 điểm' : g.answered ? '✕ Sai · 0 điểm' : 'Chưa trả lời · 0 điểm'}</strong></div>
          <h3 lang="en">{q.instruction}</h3><QuestionRenderer question={q} answer={answer} onChange={() => undefined} disabled />
          <div className={`${shared.feedback} ${g.correct ? shared.correctFeedback : g.answered ? styles.wrongFeedback : styles.unansweredFeedback}`}>
            <p><strong>Bài làm của bé:</strong> {answerText(q, answer)}</p><p><strong>Đáp án đúng:</strong> {correctAnswerText(q)}</p><p>{q.explanation}</p>
            {q.type === 'MATCH_WORD_IMAGE' && <ul className={styles.pairReview}>{q.words.map(w => {
              const selected = answer?.kind === 'matching' ? answer.pairs[w.id] : undefined
              const target = q.targets.find(t => t.id === selected), correct = selected === q.correctPairs[w.id]
              return <li key={w.id} className={correct ? shared.correctText : selected ? shared.wrongText : shared.muted}>
                {w.text}: {selected ? correct ? '✓ Đúng' : `✕ Đã nối hình ${q.targets.indexOf(target!) + 1}` : 'Chưa nối'} · Đúng: hình {q.targets.findIndex(t => t.id === q.correctPairs[w.id]) + 1}
              </li>
            })}</ul>}
          </div>
        </article>
      })}
    </section>
  </>
}
