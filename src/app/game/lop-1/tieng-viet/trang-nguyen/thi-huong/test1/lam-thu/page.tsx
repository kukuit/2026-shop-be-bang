import { randomUUID } from 'node:crypto'
import type { Metadata } from 'next'
import ThiHuongExamSession from '../../_components/ThiHuongExamSession'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Test 1 · Làm thử đề Thi Hương · Trạng Nguyên',
  description: 'Làm thử nguyên đề Thi Hương cũ với nội dung test1.',
  robots: { index: false, follow: false },
}

export default function ThiHuongTestOneTryoutPage() {
  return <ThiHuongExamSession attemptId={randomUUID()} startedInitially={false} />
}
