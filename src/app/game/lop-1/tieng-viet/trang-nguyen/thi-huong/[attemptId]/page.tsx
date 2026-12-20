import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import ThiHuongExamSession from '../_components/ThiHuongExamSession'
import MixedThiHuongExamSession from '../_components/MixedThiHuongExamSession'
import { isMixedThiHuongAttemptId } from '../_exam/generate-exam'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Đang làm bài Thi Hương · Trạng Nguyên',
  robots: { index: false, follow: false },
}

export default function ThiHuongAttemptPage({ params }: { params: { attemptId: string } }) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(params.attemptId)) notFound()
  if (isMixedThiHuongAttemptId(params.attemptId)) {
    return <MixedThiHuongExamSession attemptId={params.attemptId} startedInitially />
  }
  return <ThiHuongExamSession attemptId={params.attemptId} startedInitially />
}
