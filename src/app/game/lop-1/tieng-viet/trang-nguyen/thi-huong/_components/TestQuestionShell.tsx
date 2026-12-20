'use client'

import type { ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import styles from './question-one.module.css'

export default function TestQuestionShell({ questionNumber, description, children, listHref = '/game/lop-1/tieng-viet/trang-nguyen/thi-huong/test1', testName = 'Test generator' }: {
  questionNumber: number
  description: string
  children: ReactNode
  listHref?: string
  testName?: string
}) {
  const router = useRouter()
  return <main className={styles.page}>
    <div className={styles.container}>
      <nav className={styles.nav}>
        <Link href="/game/lop-1/tieng-viet/trang-nguyen/thi-thu">← Trang Nguyên</Link>
        <Link href={listHref}>Danh sách câu hỏi</Link>
      </nav>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>TRẠNG NGUYÊN TIẾNG VIỆT · LỚP 1</p>
          <h1>{testName} · Câu {questionNumber}</h1>
          <p>{description}</p>
        </div>
        <button type="button" className={styles.regenerateButton} onClick={() => router.refresh()}>
          Tạo lại 10 câu
        </button>
      </header>
      <section className={styles.questionList} aria-label={`Mười biến thể câu ${questionNumber}`}>
        {children}
      </section>
    </div>
  </main>
}
