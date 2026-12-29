import type { Metadata } from 'next'
import ExamSession from '@/components/exams/english-grade-1/ExamSession'

export const metadata: Metadata = { title: 'Làm bài tiếng Anh lớp 1 – Unit 1–8', robots: { index: false, follow: false } }
export default function EnglishExamSessionPage({ params }: { params: { id: string } }) { return <ExamSession key={params.id} attemptId={params.id} /> }
