import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import GoPhimAttemptReview from './GoPhimAttemptReview'
import { getTypingLesson } from '../../../_lib/lessons'

type PageProps = { params: { id: string; attemptId: string } }

export const metadata: Metadata = { title: 'Xem lại bài gõ phím · Trạng Nguyên' }

export default function GoPhimAttemptReviewPage({ params }: PageProps) {
  const id = Number(params.id)
  const lesson = Number.isInteger(id) ? getTypingLesson(id) : undefined
  if (!lesson) notFound()
  return <GoPhimAttemptReview lesson={lesson} attemptId={params.attemptId} />
}
