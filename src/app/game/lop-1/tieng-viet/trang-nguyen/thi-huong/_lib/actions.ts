'use server'

import { generateQuestionOne } from '../_exam/question-one'

export async function checkQuestionOneAnswer(seed: string, selectedOptionId: string) {
  const question = generateQuestionOne(seed)
  const correctOption = question.options.find(option => option.id === question.correctOptionId)
  return {
    isCorrect: selectedOptionId === question.correctOptionId,
    correctOptionId: question.correctOptionId,
    correctLabel: correctOption?.label ?? '',
  }
}
