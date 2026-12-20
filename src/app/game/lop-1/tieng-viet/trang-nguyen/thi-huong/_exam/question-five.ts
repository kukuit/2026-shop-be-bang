import { createSeededRandom, pick, shuffle, stableHash } from '../../thi-thu/_exam/shuffle'

const CORRECT_OPTION = { id: 'inside-covered-basket', text: 'Trong giỏ có nắp.' } as const
const DISTRACTORS = [
  { id: 'under-long-handle', text: 'Dưới giỏ có quai dài.' },
  { id: 'inside-long-handle', text: 'Trong giỏ có quai dài.' },
  { id: 'outside-baskets', text: 'Chìa khóa nằm ngoài hai chiếc giỏ.' },
  { id: 'under-covered-basket', text: 'Dưới giỏ có nắp.' },
  { id: 'beside-covered-basket', text: 'Bên cạnh giỏ có nắp.' },
  { id: 'on-table', text: 'Chìa khóa nằm trên bàn.' },
] as const

export type GeneratedQuestionFive = {
  id: string
  seed: string
  prompt: string
  image: string
  options: Array<{ id: string; label: string; text: string }>
  answerOptionId: typeof CORRECT_OPTION.id
  /** Lets the test route avoid repeating the same pair of distractors. */
  combinationKey: string
}

function buildQuestion(seed: string, distractors: readonly typeof DISTRACTORS[number][]): GeneratedQuestionFive {
  const random = createSeededRandom(seed)
  const choiceSet = shuffle([CORRECT_OPTION, ...distractors], random)
  return {
    id: `q5-${stableHash(seed)}`,
    seed,
    prompt: 'Quan sát hai chiếc giỏ. Chìa khóa nằm ở đâu?',
    image: '/games/lessons/lop-1/tieng-viet/trang-nguyen/images/thi-huong/test1-cau5.png',
    options: choiceSet.map((option, index) => ({ ...option, label: String.fromCharCode(65 + index) })),
    answerOptionId: CORRECT_OPTION.id,
    combinationKey: distractors.map(option => option.id).sort().join('|'),
  }
}

export function generateQuestionFive(seed: string): GeneratedQuestionFive {
  const random = createSeededRandom(seed)
  const distractors = shuffle([...DISTRACTORS], random).slice(0, 2)
  return buildQuestion(seed, distractors)
}

/** Creates ten unique three-choice sets around the pictured basket and key. */
export function generateQuestionFiveTestSet(seed: string, count = 10): GeneratedQuestionFive[] {
  const questions: GeneratedQuestionFive[] = []
  const seen = new Set<string>()
  let attempt = 0
  while (questions.length < count && attempt < 120) {
    const question = generateQuestionFive(`${seed}:${attempt}`)
    attempt += 1
    if (seen.has(question.combinationKey)) continue
    seen.add(question.combinationKey)
    questions.push(question)
  }
  if (questions.length < count) throw new Error(`Question 5 could generate only ${questions.length} unique choice sets`)
  return questions
}
