'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, ArrowRight, Keyboard, Medal, Sparkles } from 'lucide-react'
import { TYPING_LESSONS } from './_lib/lessons'
import { readTypingHistory, summarizeWeakAreas, type TypingAttemptSummary } from './_lib/storage'
import styles from './go-phim.module.css'

const formatDate = (value: string) => new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'medium',
  timeStyle: 'short',
}).format(new Date(value))

export default function GoPhimHome() {
  const [history, setHistory] = useState<TypingAttemptSummary[]>([])

  useEffect(() => {
    setHistory(readTypingHistory())
  }, [])

  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <Link className={styles.backLink} href="/game/lop-1/tieng-viet">
          <ArrowLeft size={18} /> Về Tiếng Việt lớp 1
        </Link>

        <section className={styles.hero}>
          <div className={styles.heroIcon}><Keyboard size={34} strokeWidth={2.5} /></div>
          <div>
            <p className={styles.eyebrow}>TRẠNG NGUYÊN TIẾNG VIỆT · LỚP 1</p>
            <h1>Luyện gõ phím</h1>
            <p className={styles.heroText}>Nhìn chữ mẫu, gõ lại thật chính xác. Nhớ cả dấu tiếng Việt và dấu cách nhé!</p>
          </div>
          <div className={styles.keycap} aria-hidden="true">Aa</div>
        </section>

        <section className={styles.lessonSection} aria-labelledby="lessons-heading">
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.sectionKicker}>BẮT ĐẦU LUYỆN TẬP</p>
              <h2 id="lessons-heading">Chọn một bài</h2>
            </div>
            <span className={styles.lessonCount}>{TYPING_LESSONS.length} bài</span>
          </div>
          <div className={styles.lessonGrid}>
            {TYPING_LESSONS.map((lesson, index) => {
              const lessonAttempts = history.filter(attempt => attempt.lessonId === lesson.id)
              const latest = lessonAttempts[0]
              const detailedAttempts = lessonAttempts.filter(attempt => attempt.questionResults)
              const averageScore = lessonAttempts.length
                ? Math.round(lessonAttempts.reduce((total, attempt) => total + attempt.score, 0) / lessonAttempts.length)
                : 0
              const weakAreas = summarizeWeakAreas(detailedAttempts).slice(0, 3)
              return (
                <article className={styles.lessonCard} key={lesson.id}>
                  <div className={`${styles.lessonNumber} ${styles[`lessonColor${index % 5}`]}`}>{lesson.id}</div>
                  <div className={styles.lessonInfo}>
                    <h3>{lesson.title}</h3>
                    <p>{lesson.topic}</p>
                    <span>10 câu · 3 nội dung mỗi câu</span>
                  </div>
                  <Link className={styles.startButton} href={`/game/lop-1/tieng-viet/trang-nguyen/go-phim/${lesson.id}`}>
                    Làm bài <ArrowRight size={16} />
                  </Link>
                  {latest && (
                    <div className={styles.lessonInsights}>
                      <span>{lessonAttempts.length} lượt · TB {averageScore} điểm · Gần nhất {latest.score} điểm</span>
                      {weakAreas.length > 0 ? (
                        <span className={styles.weakAreas}><strong>Nên luyện:</strong> {weakAreas.map(area => `${area.label} (${area.mistakes})`).join(' · ')}</span>
                      ) : detailedAttempts.length > 0 ? (
                        <span className={styles.noWeakAreas}>Chưa thấy lỗi lặp lại trong các lượt đã lưu.</span>
                      ) : (
                        <span className={styles.noWeakAreas}>Chi tiết lỗi sẽ được thống kê từ lượt mới.</span>
                      )}
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        </section>

        <section className={styles.historySection} aria-labelledby="history-heading">
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.sectionKicker}>LƯU TRÊN THIẾT BỊ NÀY</p>
              <h2 id="history-heading">Bài đã làm</h2>
            </div>
            <Medal className={styles.historyMedal} size={28} />
          </div>
          {history.length === 0 ? (
            <div className={styles.emptyHistory}>
              <Sparkles size={22} />
              <p>Chưa có kết quả. Làm một bài để xem điểm ở đây nhé!</p>
            </div>
          ) : (
            <ul className={styles.historyList}>
              {history.map(attempt => {
                const lesson = TYPING_LESSONS.find(item => item.id === attempt.lessonId)
                return (
                  <li className={styles.historyItem} key={attempt.id}>
                    <span className={styles.historyDot} aria-hidden="true">✓</span>
                    <div className={styles.historyName}>
                      <strong>{lesson?.title ?? `Bài ${attempt.lessonId}`}</strong>
                      <span>{formatDate(attempt.submittedAt)}</span>
                    </div>
                    <div className={styles.historyResult}>
                      <strong>{attempt.score} điểm</strong>
                      <span>{attempt.correctCount}/{attempt.totalQuestions} câu đúng</span>
                    </div>
                    <Link className={styles.historyReviewLink} href={`/game/lop-1/tieng-viet/trang-nguyen/go-phim/${attempt.lessonId}/xem-lai/${encodeURIComponent(attempt.id)}`}>
                      Xem lại
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </main>
  )
}
