import type { Metadata } from 'next'
import TestPackQuestionPage from '../../_components/TestPackQuestionPage'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Test 3 · Rà câu hỏi Thi Hương', robots: { index: false, follow: false } }
export default function Test3QuestionPage({ params }: { params: { question: string } }) {
  return <TestPackQuestionPage pack="test3" slug={params.question} />
}
