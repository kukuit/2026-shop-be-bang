'use server'

import { generateQuestionFour } from '../_exam/question-four'

export async function checkQuestionFourAnswer(seed: string, submittedOrder: Record<string, number>) {
  const question = generateQuestionFour(seed)
  const expected = question.answerOrder
  const isCorrect = Object.keys(expected).length === Object.keys(submittedOrder).length
    && Object.entries(expected).every(([id, order]) => submittedOrder[id] === order)
    && new Set(Object.values(submittedOrder)).size === question.items.length
  return { isCorrect, answerOrder: expected }
}
