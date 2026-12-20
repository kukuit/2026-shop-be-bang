import { createSeededRandom, shuffle, stableHash } from '../../thi-thu/_exam/shuffle'

const OPTIONS = [
  { id: 'broom', text: 'Chổi' },
  { id: 'towel', text: 'Khăn' },
  { id: 'comb', text: 'Lược' },
  { id: 'spoon', text: 'Thìa' },
] as const

const QUESTION_VARIANTS = [
  { prompt: 'Bé dùng gì để chải tóc?', answerOptionId: 'comb' },
  { prompt: 'Bé dùng gì để quét nhà?', answerOptionId: 'broom' },
  { prompt: 'Bé dùng gì để lau mặt?', answerOptionId: 'towel' },
  { prompt: 'Bé dùng gì để ăn canh?', answerOptionId: 'spoon' },
] as const

type QuestionThreeVariant = typeof QUESTION_VARIANTS[number]

export type GeneratedQuestionThree = {
  id: string
  seed: string
  prompt: string
  options: Array<{ id: string; label: string; text: string }>
  answerOptionId: QuestionThreeVariant['answerOptionId']
}

function createQuestionThree(seed: string, variantIndex: number): GeneratedQuestionThree {
  const random = createSeededRandom(seed)
  const variant = QUESTION_VARIANTS[variantIndex]
  if (!variant) throw new Error(`Question 3 variant ${variantIndex} does not exist`)
  return {
    id: `q3-${stableHash(seed)}`,
    seed,
    prompt: variant.prompt,
    options: shuffle([...OPTIONS], random).map((option, index) => ({ ...option, label: String.fromCharCode(65 + index) })),
    answerOptionId: variant.answerOptionId,
  }
}

export function generateQuestionThree(seed: string): GeneratedQuestionThree {
  const random = createSeededRandom(seed)
  const variantIndex = Math.floor(random() * QUESTION_VARIANTS.length)
  return createQuestionThree(seed, variantIndex)
}

/** Covers every prompt, then creates distinct prompt and A–D order pairs. */
export function generateQuestionThreeTestSet(seed: string, count = 10): GeneratedQuestionThree[] {
  const questions: GeneratedQuestionThree[] = []
  const seenVariantsAndOrders = new Set<string>()
  let attempt = 0
  while (questions.length < count && attempt < 320) {
    const questionSeed = `${seed}:${attempt}`
    const variantIndex = questions.length < QUESTION_VARIANTS.length
      ? questions.length
      : Math.floor(createSeededRandom(questionSeed)() * QUESTION_VARIANTS.length)
    const question = createQuestionThree(questionSeed, variantIndex)
    attempt += 1
    const variantAndOrderKey = `${question.prompt}|${question.options.map(option => option.id).join('|')}`
    if (seenVariantsAndOrders.has(variantAndOrderKey)) continue
    seenVariantsAndOrders.add(variantAndOrderKey)
    questions.push(question)
  }
  if (questions.length < count) throw new Error(`Question 3 could generate only ${questions.length} unique prompt and choice combinations`)
  return questions
}
