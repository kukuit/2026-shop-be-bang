import type { Metadata } from 'next'
import TestPackQuestionPage from '../../_components/TestPackQuestionPage'

export const metadata: Metadata = { title: 'Test 5 · Rà soát câu hỏi', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'
export default async function Test5QuestionRoute({ params }: { params: Promise<{ question: string }> }) {
  const { question } = await params
  return <TestPackQuestionPage pack="test5" slug={question} />
}
