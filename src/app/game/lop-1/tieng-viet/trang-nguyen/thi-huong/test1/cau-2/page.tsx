import { randomUUID } from 'node:crypto'
import type { Metadata } from 'next'
import QuestionTwoQuiz from '../../_components/QuestionTwo'
import { generateQuestionTwoTestSet } from '../../_exam/question-two'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Test câu 2 · Thi Hương Tiếng Việt lớp 1',
  description: 'Kiểm tra 10 câu ngẫu nhiên điền g hoặc gh vào chỗ trống.',
  robots: { index: false, follow: false },
}

export default function TestQuestionTwoPage() {
  const generatedQuestions = generateQuestionTwoTestSet(randomUUID(), 10)
  const testAnswers: Record<string, { correctAnswer: 'g' | 'gh'; correctWord: string }> = {}
  const questions = generatedQuestions.map(({ answer, targetWord, seed: _seed, templateId: _templateId, ...question }) => {
    testAnswers[question.id] = { correctAnswer: answer, correctWord: targetWord }
    return question
  })

  return <QuestionTwoQuiz questions={questions} testAnswers={testAnswers} />
}
