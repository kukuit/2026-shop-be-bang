import { randomUUID } from 'node:crypto'
import type { Metadata } from 'next'
import QuestionFourQuiz from '../../_components/QuestionFour'
import { generateQuestionFourTestSet } from '../../_exam/question-four'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Test câu 4 · Thi Hương Tiếng Việt lớp 1',
  description: 'Kiểm tra cách nhập thứ tự ba cụm từ để tạo câu Bé rót cho bà một chén trà.',
  robots: { index: false, follow: false },
}

export default function TestQuestionFourPage() {
  const generatedQuestions = generateQuestionFourTestSet(randomUUID(), 10)
  const testAnswers: Record<string, Record<string, number>> = {}
  const questions = generatedQuestions.map(({ seed: _seed, answerOrder, ...question }) => {
    testAnswers[question.id] = answerOrder
    return question
  })
  return <QuestionFourQuiz questions={questions} testAnswers={testAnswers} />
}
