'use server'

import { generateQuestionSixToThirty, isExpectedAnswer } from '../_exam/questions-six-to-thirty'

export async function checkQuestionSixToThirtyAnswer(
  questionNumber: number,
  seed: string,
  submitted: { choiceId?: string; values?: Record<string, string>; text?: Record<string, string> },
) {
  const question = generateQuestionSixToThirty(questionNumber, seed)
  return { isCorrect: isExpectedAnswer(question, submitted), correctAnswer: question.expected }
}
