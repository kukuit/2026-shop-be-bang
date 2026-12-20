import { randomUUID } from 'node:crypto'
import { generateQuestionOne } from './question-one'
import { generateQuestionTwo } from './question-two'
import { generateQuestionThree } from './question-three'
import { generateQuestionFour } from './question-four'
import { generateQuestionFive } from './question-five'
import { generateQuestionSixToThirty } from './questions-six-to-thirty'
import { createSeededRandom, shuffle } from '../../thi-thu/_exam/shuffle'
import { generateTestPackQuestion, type ThiHuongTestPack } from './test-packs'
import type { GeneratedQuestionOne } from './question-one'
import type { GeneratedQuestionTwo } from './question-two'
import type { GeneratedQuestionThree } from './question-three'
import type { GeneratedQuestionFour } from './question-four'
import type { GeneratedQuestionFive } from './question-five'
import type { GeneratedQuestionSixToThirty } from './questions-six-to-thirty'
import { THI_HUONG_PAGE_COUNT, THI_HUONG_QUESTION_COUNT, THI_HUONG_QUESTIONS_PER_PAGE } from './constants'

export { THI_HUONG_DURATION_SECONDS, THI_HUONG_PAGE_COUNT, THI_HUONG_QUESTION_COUNT, THI_HUONG_QUESTIONS_PER_PAGE } from './constants'

export type ThiHuongSourcePack = 'test1' | ThiHuongTestPack
export type ThiHuongQuestionSource = { pack: ThiHuongSourcePack; sourceNumber: number }

const SOURCE_PACKS: readonly ThiHuongSourcePack[] = ['test1', 'test2', 'test3', 'test4', 'test5']

export function isMixedThiHuongAttemptId(attemptId: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(attemptId)
}

export function createMixedThiHuongAttemptId() {
  const randomId = randomUUID()
  const timestamp = Date.now().toString(16).padStart(12, '0').slice(-12)
  return `${timestamp.slice(0, 8)}-${timestamp.slice(8)}-7${randomId.slice(15, 18)}-${randomId.slice(19, 23)}-${randomId.slice(24)}`
}

function getMixedQuestionSources(attemptId: string): Record<number, ThiHuongQuestionSource> {
  const sourceByOriginalNumber = Object.fromEntries(Array.from({ length: THI_HUONG_QUESTION_COUNT }, (_, index) => {
    const sourceNumber = index + 1
    const random = createSeededRandom(`${attemptId}:source-pack:${sourceNumber}`)
    const pack = SOURCE_PACKS[Math.floor(random() * SOURCE_PACKS.length)]
    return [sourceNumber, { pack, sourceNumber }]
  })) as Record<number, ThiHuongQuestionSource>

  const sourceByFinalNumber: Record<number, ThiHuongQuestionSource> = {}
  for (let group = 0; group < THI_HUONG_PAGE_COUNT; group += 1) {
    const firstSourceNumber = group * THI_HUONG_QUESTIONS_PER_PAGE + 1
    const sourceNumbers = shuffle(
      Array.from({ length: THI_HUONG_QUESTIONS_PER_PAGE }, (_, index) => firstSourceNumber + index),
      createSeededRandom(`${attemptId}:group-order:${group + 1}`),
    )
    sourceNumbers.forEach((sourceNumber, index) => {
      sourceByFinalNumber[firstSourceNumber + index] = sourceByOriginalNumber[sourceNumber]
    })
  }
  return sourceByFinalNumber
}

export function generateTestOneQuestion(number: number, seed: string): GeneratedQuestionSixToThirty {
  if (number === 1) {
    const generated: GeneratedQuestionOne = generateQuestionOne(seed)
    return {
      id: generated.id,
      number,
      seed,
      mode: 'choice',
      prompt: `Quan sát bốn hình dưới đây. ${generated.prompt}`,
      options: generated.options.map(option => ({ id: option.id, text: option.word, visual: option.visual, label: option.label })),
      expected: { choiceId: generated.correctOptionId },
    }
  }
  if (number === 2) {
    const generated: GeneratedQuestionTwo = generateQuestionTwo(seed)
    return {
      id: generated.id,
      number,
      seed,
      mode: 'choice',
      prompt: `Điền g hoặc gh vào chỗ trống: “${generated.prefix}…${generated.suffix}”`,
      options: generated.options.map(value => ({ id: value, text: value })),
      expected: { choiceId: generated.answer },
    }
  }
  if (number === 3) {
    const generated: GeneratedQuestionThree = generateQuestionThree(seed)
    return {
      id: generated.id,
      number,
      seed,
      mode: 'choice',
      prompt: generated.prompt,
      options: generated.options.map(option => ({ id: option.id, text: option.text, label: option.label })),
      expected: { choiceId: generated.answerOptionId },
    }
  }
  if (number === 4) {
    const generated: GeneratedQuestionFour = generateQuestionFour(seed)
    return {
      id: generated.id,
      number,
      seed,
      mode: 'sequence',
      prompt: 'Xếp các thẻ để kể việc bạn nhỏ làm. Ghi 1, 2, 3 trước các thẻ.',
      items: generated.items,
      expected: { values: Object.fromEntries(Object.entries(generated.answerOrder).map(([id, order]) => [id, String(order)])) },
    }
  }
  if (number === 5) {
    const generated: GeneratedQuestionFive = generateQuestionFive(seed)
    return {
      id: generated.id,
      number,
      seed,
      mode: 'choice',
      prompt: generated.prompt,
      image: generated.image,
      options: generated.options.map(option => ({ id: option.id, text: option.text, label: option.label })),
      expected: { choiceId: generated.answerOptionId },
    }
  }
  return generateQuestionSixToThirty(number, seed)
}

export function generateMixedThiHuongExam(attemptId: string) {
  const sources = getMixedQuestionSources(attemptId)
  const examSeeds: Record<number, string> = {}
  const questions = Array.from({ length: THI_HUONG_QUESTION_COUNT }, (_, index) => {
    const number = index + 1
    const source = sources[number]
    const questionSeed = `${attemptId}:source:${source.pack}:${source.sourceNumber}`
    examSeeds[number] = questionSeed
    const generated = source.pack === 'test1'
      ? generateTestOneQuestion(source.sourceNumber, questionSeed)
      : generateTestPackQuestion(source.pack, source.sourceNumber, questionSeed)
    return {
      source,
      questionSeed,
      question: { ...generated, id: `${generated.id}-position-${number}`, number },
    }
  })
  return { examSeeds, questions }
}

export function getThiHuongQuestionSeed(attemptId: string, questionNumber: number) {
  if (isMixedThiHuongAttemptId(attemptId)) {
    const source = getMixedQuestionSources(attemptId)[questionNumber]
    return `${attemptId}:source:${source.pack}:${source.sourceNumber}`
  }
  return `${attemptId}:${questionNumber}`
}

export function generateThiHuongExam(attemptId: string) {
  const examSeeds: Record<number, string> = {}
  const seeds = Array.from({ length: THI_HUONG_QUESTION_COUNT }, (_, index) => {
    const number = index + 1
    const seed = getThiHuongQuestionSeed(attemptId, number)
    examSeeds[number] = seed
    return seed
  })

  const generatedOne = generateQuestionOne(seeds[0])
  const generatedTwo = generateQuestionTwo(seeds[1])
  const generatedThree = generateQuestionThree(seeds[2])
  const generatedFour = generateQuestionFour(seeds[3])
  const generatedFive = generateQuestionFive(seeds[4])

  const questionOne = {
    id: generatedOne.id,
    prompt: generatedOne.prompt,
    targetRhyme: generatedOne.targetRhyme,
    options: generatedOne.options.map(({ category: _category, categoryLabel: _categoryLabel, rhyme: _rhyme, ...option }) => option),
  }
  const questionTwo = {
    id: generatedTwo.id,
    prefix: generatedTwo.prefix,
    suffix: generatedTwo.suffix,
    options: generatedTwo.options,
  }
  const questionThree = {
    id: generatedThree.id,
    prompt: generatedThree.prompt,
    options: generatedThree.options,
  }
  const questionFour = {
    id: generatedFour.id,
    items: generatedFour.items,
  }
  const questionFive = {
    id: generatedFive.id,
    prompt: generatedFive.prompt,
    image: generatedFive.image,
    options: generatedFive.options,
  }
  const questionsSixToThirty = Array.from({ length: 25 }, (_, index) => {
    const number = index + 6
    const questionSeed = seeds[number - 1]
    const { seed: _seed, expected: _expected, ...question } = generateQuestionSixToThirty(number, questionSeed)
    return { question, questionSeed }
  })

  return { examSeeds, questionOne, questionTwo, questionThree, questionFour, questionFive, questionsSixToThirty }
}
