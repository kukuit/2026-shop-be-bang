import type { Metadata } from 'next'
import MixedThiHuongExamSession from './_components/MixedThiHuongExamSession'
import { createMixedThiHuongAttemptId } from './_exam/generate-exam'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Thi Hương Tiếng Việt lớp 1 · Trạng Nguyên',
  description: 'Đề Thi Hương ngẫu nhiên, chọn câu từ năm bộ đề và xáo trộn trong từng nhóm năm câu.',
  robots: { index: false, follow: false },
}

export default function ThiHuongPage() {
  return <MixedThiHuongExamSession attemptId={createMixedThiHuongAttemptId()} startedInitially={false} />
}
