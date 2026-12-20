import { generateQuestionOne } from '../_exam/question-one'
import { generateQuestionTwo } from '../_exam/question-two'
import { generateQuestionThree } from '../_exam/question-three'
import { generateQuestionFour } from '../_exam/question-four'
import { generateQuestionFive } from '../_exam/question-five'
import { generateTestOneQuestion } from '../_exam/generate-exam'
import { generateTestPackQuestion, type ThiHuongTestPack } from '../_exam/test-packs'
import { expectedAnswerText, generateQuestionSixToThirty, isExpectedAnswer } from '../_exam/questions-six-to-thirty'
import type { ThiHuongAnswer, ThiHuongAnswerMap, ThiHuongGradeMap, ThiHuongQuestionGrade } from '../_exam/attempt-types'

function hasAnswer(answer: ThiHuongAnswer | undefined): boolean {
  if (!answer) return false
  if (answer.kind === 'choice') return Boolean(answer.value.trim())
  if (answer.kind === 'sequence') return Object.values(answer.values).some(value => value.trim())
  return Boolean(answer.value.choiceId?.trim())
    || Object.values(answer.value.values ?? {}).some(value => value.trim())
    || Object.values(answer.value.text ?? {}).some(value => value.trim())
}

function gradeQuestion(
  number: number,
  seed: string,
  answer: ThiHuongAnswer | undefined,
): ThiHuongQuestionGrade {
  const answered = hasAnswer(answer)
  switch (number) {
    case 1: {
      const question = generateQuestionOne(seed)
      const correctOption = question.options.find(option => option.id === question.correctOptionId)
      const isCorrect = answered && answer?.kind === 'choice' && answer.value === question.correctOptionId
      return { answered, isCorrect, correctText: correctOption?.label ?? '', correctOptionId: question.correctOptionId }
    }
    case 2: {
      const question = generateQuestionTwo(seed)
      const isCorrect = answered && answer?.kind === 'choice' && answer.value === question.answer
      return { answered, isCorrect, correctText: question.targetWord, correctValue: question.answer }
    }
    case 3: {
      const question = generateQuestionThree(seed)
      const correctOption = question.options.find(option => option.id === question.answerOptionId)
      const isCorrect = answered && answer?.kind === 'choice' && answer.value === question.answerOptionId
      return { answered, isCorrect, correctText: correctOption?.text ?? '', correctOptionId: question.answerOptionId }
    }
    case 4: {
      const question = generateQuestionFour(seed)
      const values: Record<string, string> = answer?.kind === 'sequence' ? answer.values : {}
      const isCorrect = answered
        && question.items.every(item => Number(values[item.id]) === question.answerOrder[item.id])
        && new Set(Object.values(values)).size === question.items.length
      return { answered, isCorrect, correctText: 'Bé · rót cho bà · một chén trà', correctOrder: question.answerOrder }
    }
    case 5: {
      const question = generateQuestionFive(seed)
      const correctOption = question.options.find(option => option.id === question.answerOptionId)
      const isCorrect = answered && answer?.kind === 'choice' && answer.value === question.answerOptionId
      return { answered, isCorrect, correctText: correctOption?.text ?? '', correctOptionId: question.answerOptionId }
    }
    default: {
      const question = generateQuestionSixToThirty(number, seed)
      const submitted = answer?.kind === 'structured' ? answer.value : {}
      return {
        answered,
        isCorrect: answered && isExpectedAnswer(question, submitted),
        correctText: expectedAnswerText(question),
      }
    }
  }
}

function submittedForGenericQuestion(answer: ThiHuongAnswer | undefined) {
  if (answer?.kind === 'choice') return { choiceId: answer.value }
  if (answer?.kind === 'sequence') return { values: answer.values }
  return answer?.kind === 'structured' ? answer.value : {}
}

function gradeMixedQuestion(seed: string, answer: ThiHuongAnswer | undefined): ThiHuongQuestionGrade {
  const match = /^.+:source:(test1|test2|test3|test4|test5):([1-9]|[12]\d|30)$/.exec(seed)
  if (!match) throw new Error('Thi Hương mixed question seed is invalid')
  const pack = match[1] as ThiHuongTestPack | 'test1'
  const sourceNumber = Number(match[2])
  const question = pack === 'test1'
    ? generateTestOneQuestion(sourceNumber, seed)
    : generateTestPackQuestion(pack, sourceNumber, seed)
  const submitted = submittedForGenericQuestion(answer)
  const answered = hasAnswer(answer)
  const correctText = pack === 'test1' && sourceNumber === 2
    ? generateQuestionTwo(seed).targetWord
    : expectedAnswerText(question)
  return {
    answered,
    isCorrect: answered && isExpectedAnswer(question, submitted),
    correctText,
  }
}

export function gradeThiHuongExam(seeds: Record<number, string>, answers: ThiHuongAnswerMap): ThiHuongGradeMap {
  const grades: ThiHuongGradeMap = {}
  for (let number = 1; number <= 30; number += 1) {
    const seed = seeds[number]
    if (!seed) throw new Error(`Thi Hương is missing the seed for question ${number}`)
    grades[number] = seed.includes(':source:')
      ? gradeMixedQuestion(seed, answers[number])
      : gradeQuestion(number, seed, answers[number])
  }
  return grades
}
