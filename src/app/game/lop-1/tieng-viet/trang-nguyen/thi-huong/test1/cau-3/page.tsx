import { randomUUID } from 'node:crypto'
import type { Metadata } from 'next'
import QuestionThreeQuiz from '../../_components/QuestionThree'
import { generateQuestionThreeTestSet } from '../../_exam/question-three'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Test câu 3 · Thi Hương Tiếng Việt lớp 1',
  description: 'Kiểm tra các biến thể câu hỏi về đồ dùng sinh hoạt và đáp án được xáo trộn.',
  robots: { index: false, follow: false },
}

export default function TestQuestionThreePage() {
  const generatedQuestions = generateQuestionThreeTestSet(randomUUID(), 10)
  const testAnswers: Record<string, { correctOptionId: string; correctText: string }> = {}
  const questions = generatedQuestions.map(({ seed: _seed, answerOptionId, ...question }) => {
    testAnswers[question.id] = {
      correctOptionId: answerOptionId,
      correctText: question.options.find(option => option.id === answerOptionId)?.text ?? '',
    }
    return question
  })
  return <QuestionThreeQuiz questions={questions} testAnswers={testAnswers} />
}
