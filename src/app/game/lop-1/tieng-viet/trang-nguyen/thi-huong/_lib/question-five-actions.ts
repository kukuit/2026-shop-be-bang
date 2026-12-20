'use server'

import { generateQuestionFive } from '../_exam/question-five'

export async function checkQuestionFiveAnswer(seed: string, selectedOptionId: string) {
  const question = generateQuestionFive(seed)
  const correctOption = question.options.find(option => option.id === question.answerOptionId)
  return {
    isCorrect: selectedOptionId === question.answerOptionId,
    correctOptionId: question.answerOptionId,
    correctText: correctOption?.text ?? '',
  }
}
