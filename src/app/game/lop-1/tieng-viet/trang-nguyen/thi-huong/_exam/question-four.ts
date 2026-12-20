import { createSeededRandom, shuffle, stableHash } from '../../thi-thu/_exam/shuffle'

const SENTENCE_PARTS = [
  { id: 'tea', text: 'một chén trà', order: 3 },
  { id: 'subject', text: 'Bé', order: 1 },
  { id: 'pour', text: 'rót cho bà', order: 2 },
] as const

export type GeneratedQuestionFour = {
  id: string
  seed: string
  items: Array<{ id: string; text: string }>
  answerOrder: Record<string, number>
}

function allOrders<T>(items: readonly T[]): T[][] {
  if (items.length < 2) return [[...items]]
  return items.flatMap((item, index) => allOrders([...items.slice(0, index), ...items.slice(index + 1)]).map(rest => [item, ...rest]))
}

function buildQuestion(items: readonly typeof SENTENCE_PARTS[number][], seed: string): GeneratedQuestionFour {
  return {
    id: `q4-${stableHash(seed)}`,
    seed,
    items: items.map(({ id, text }) => ({ id, text })),
    answerOrder: Object.fromEntries(items.map(item => [item.id, item.order])),
  }
}

export function generateQuestionFour(seed: string): GeneratedQuestionFour {
  const random = createSeededRandom(seed)
  return buildQuestion(shuffle([...SENTENCE_PARTS], random), seed)
}

/** Cycles through all six block orders before repeating, so each ten-question set covers them all. */
export function generateQuestionFourTestSet(seed: string, count = 10): GeneratedQuestionFour[] {
  const random = createSeededRandom(seed)
  const orders = shuffle(allOrders(SENTENCE_PARTS), random)
  return Array.from({ length: count }, (_, index) =>
    buildQuestion(orders[index % orders.length], `${seed}:${index}`),
  )
}
