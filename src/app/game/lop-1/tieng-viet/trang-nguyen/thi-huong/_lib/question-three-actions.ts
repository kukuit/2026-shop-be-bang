'use server'

import { generateQuestionThree } from '../_exam/question-three'

export async function checkQuestionThreeAnswer(seed: string, selectedOptionId: string) {
  const question = generateQuestionThree(seed)
  const correctOption = question.options.find(option => option.id === question.answerOptionId)
  return {
    isCorrect: selectedOptionId === question.answerOptionId,
    correctOptionId: question.answerOptionId,
    correctText: correctOption?.text ?? '',
  }
}
