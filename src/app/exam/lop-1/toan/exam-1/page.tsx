import type { Metadata } from 'next'
import ExamHistory from '@/components/exams/math-grade-1/ExamHistory'

export const metadata: Metadata = { title: 'Luyện tập Toán lớp 1 – Bộ đề 30 câu' }

export default function MathExamHistoryPage() {
  return <ExamHistory />
}
