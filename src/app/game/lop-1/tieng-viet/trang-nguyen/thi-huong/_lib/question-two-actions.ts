'use server'

import { generateQuestionTwo } from '../_exam/question-two'

export async function checkQuestionTwoAnswer(seed: string, selectedAnswer: string) {
  const question = generateQuestionTwo(seed)
  return {
    isCorrect: selectedAnswer === question.answer,
    correctAnswer: question.answer,
    correctWord: question.targetWord,
  }
}
