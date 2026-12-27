import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import ExamSession from '@/components/exams/math-grade-1/ExamSession'

export const metadata: Metadata = { title: 'Bài làm Toán lớp 1', robots: { index: false, follow: false } }

export default function MathExamAttemptPage({ params }: { params: { id: string } }) {
  if (!/^[a-zA-Z0-9-]{1,100}$/.test(params.id)) notFound()
  return <ExamSession key={params.id} attemptId={params.id} />
}
