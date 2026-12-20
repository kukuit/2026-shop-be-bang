import { randomUUID } from 'node:crypto'
import type { Metadata } from 'next'
import QuestionFiveQuiz from '../../_components/QuestionFive'
import { generateQuestionFiveTestSet } from '../../_exam/question-five'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Test câu 5 · Thi Hương Tiếng Việt lớp 1',
  description: 'Kiểm tra 10 bộ đáp án ngẫu nhiên cho câu hỏi vị trí chìa khóa.',
  robots: { index: false, follow: false },
}

export default function TestQuestionFivePage() {
  const generatedQuestions = generateQuestionFiveTestSet(randomUUID(), 10)
  const testAnswers: Record<string, { correctOptionId: string; correctText: string }> = {}
  const questions = generatedQuestions.map(({ seed: _seed, answerOptionId, combinationKey: _combinationKey, ...question }) => {
    testAnswers[question.id] = {
      correctOptionId: answerOptionId,
      correctText: question.options.find(option => option.id === answerOptionId)?.text ?? '',
    }
    return question
  })
  return <QuestionFiveQuiz questions={questions} testAnswers={testAnswers} />
}
