import { randomUUID } from 'node:crypto'
import QuestionSixToThirtyQuiz from './QuestionSixToThirty'
import { generateQuestionSixToThirtyTestSet } from '../_exam/questions-six-to-thirty'

export default function QuestionSixToThirtyTestPage({ questionNumber }: { questionNumber: number }) {
  const questions = generateQuestionSixToThirtyTestSet(questionNumber, randomUUID(), 10)
  const testAnswers = Object.fromEntries(questions.map(question => [question.id, question.expected]))
  const questionViews = questions.map(({ seed: _seed, expected: _expected, ...question }) => question)
  return <QuestionSixToThirtyQuiz questions={questionViews} testAnswers={testAnswers} />
}
