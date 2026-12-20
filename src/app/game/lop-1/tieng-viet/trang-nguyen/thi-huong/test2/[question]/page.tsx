import type { Metadata } from 'next'
import TestPackQuestionPage from '../../_components/TestPackQuestionPage'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Test 2 · Rà câu hỏi Thi Hương', robots: { index: false, follow: false } }
export default function Test2QuestionPage({ params }: { params: { question: string } }) {
  return <TestPackQuestionPage pack="test2" slug={params.question} />
}
