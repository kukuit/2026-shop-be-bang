'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, CheckCircle2, RotateCcw, XCircle } from 'lucide-react'
import type { TypingLesson } from '../../../_lib/lessons'
import { readTypingHistory, type TypingAttemptSummary } from '../../../_lib/storage'
import styles from '../../../go-phim.module.css'

export default function GoPhimAttemptReview({ lesson, attemptId }: { lesson: TypingLesson; attemptId: string }) {
  const [attempt, setAttempt] = useState<TypingAttemptSummary | null>(null)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    setAttempt(readTypingHistory().find(item => item.id === attemptId && item.lessonId === lesson.id) ?? null)
    setLoaded(true)
  }, [attemptId, lesson.id])

  const listHref = '/game/lop-1/tieng-viet/trang-nguyen/go-phim'
  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <Link className={styles.backLink} href={listHref}><ArrowLeft size={18} /> Về danh sách bài</Link>
        {!loaded ? <p className={styles.reviewUnavailable}>Đang mở kết quả…</p> : !attempt ? (
          <section className={styles.reviewUnavailable}>
            <h1>Không tìm thấy kết quả</h1>
            <p>Kết quả này không có trên thiết bị hiện tại.</p>
          </section>
        ) : (
          <>
            <section className={styles.resultHero}>
              <div className={attempt.correctCount === attempt.totalQuestions ? styles.resultIconGood : styles.resultIcon}>
                <CheckCircle2 size={34} />
              </div>
              <div>
                <p className={styles.eyebrow}>XEM LẠI · {lesson.title.toUpperCase()}</p>
                <h1>{attempt.score} điểm</h1>
                <p className={styles.heroText}>Bé làm đúng {attempt.correctCount}/{attempt.totalQuestions} câu.</p>
              </div>
            </section>

            {!attempt.questionResults ? (
              <section className={styles.reviewUnavailable}>
                <h2>Chưa có dữ liệu từng câu</h2>
                <p>Lượt làm này chỉ lưu điểm tổng, nên chưa thể hiện câu trả lời cũ. Từ các lượt mới, nội dung đã gõ sẽ được lưu để xem lại.</p>
              </section>
            ) : (
              <section className={styles.reviewSection} aria-labelledby="review-heading">
                <div className={styles.sectionHeading}>
                  <div>
                    <p className={styles.sectionKicker}>KẾT QUẢ LƯỢT LÀM</p>
                    <h2 id="review-heading">{attempt.correctCount === attempt.totalQuestions ? 'Bé đúng hết rồi!' : `Câu cần luyện thêm (${attempt.totalQuestions - attempt.correctCount})`}</h2>
                  </div>
                  <div className={styles.scoreBadge}>{attempt.correctCount}/{attempt.totalQuestions}</div>
                </div>
                {attempt.questionResults.filter(question => !question.isCorrect).length === 0 ? (
                  <div className={styles.allCorrect}><span>🎉</span><p>Tất cả các câu đều chính xác.</p></div>
                ) : (
                  <div className={styles.wrongList}>
                    {attempt.questionResults.filter(question => !question.isCorrect).map(question => (
                      <article className={styles.wrongCard} key={question.id}>
                        <div className={styles.wrongCardHeading}><XCircle size={19} /> Câu {question.id}</div>
                        <div className={styles.reviewLabels}><span>Mẫu đúng</span><span>Bé đã gõ</span></div>
                        <div className={styles.reviewRows}>
                          {question.texts.map((expected, textIndex) => (
                            <div className={styles.reviewRow} key={`${question.id}-${textIndex}`}>
                              <span className={styles.reviewExpected}>{expected}</span>
                              <span className={question.textCorrect[textIndex] ? styles.reviewTypedGood : styles.reviewTypedWrong}>
                                {question.textCorrect[textIndex] ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
                                {question.answers[textIndex] || 'Chưa nhập'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}
            <div className={styles.resultActions}>
              <Link className={styles.secondaryButton} href={listHref}><ArrowLeft size={17} /> Về danh sách bài</Link>
              <Link className={styles.primaryButton} href={`/game/lop-1/tieng-viet/trang-nguyen/go-phim/${lesson.id}`}><RotateCcw size={17} /> Làm lại bài</Link>
            </div>
          </>
        )}
      </div>
    </main>
  )
}
