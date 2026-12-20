import { createSeededRandom, pick, shuffle, stableHash } from '../../thi-thu/_exam/shuffle'

const QUESTION_TWO_ITEMS = [
  { id: 'wrap-banh', prefix: 'Bà ', suffix: 'ói bánh.', targetWord: 'gói', answer: 'g' },
  { id: 'rooster', prefix: 'Con ', suffix: 'à trống gáy vang.', targetWord: 'gà', answer: 'g' },
  { id: 'knock-door', prefix: 'Bé ', suffix: 'õ cửa nhà bà.', targetWord: 'gõ', answer: 'g' },
  { id: 'meet-friend', prefix: 'Bé ', suffix: 'ặp bạn ở cổng.', targetWord: 'gặp', answer: 'g' },
  { id: 'sticky-rice', prefix: 'Mẹ mua ', suffix: 'ạo nếp.', targetWord: 'gạo', answer: 'g' },
  { id: 'send-letter', prefix: 'Bố ', suffix: 'ửi thư cho bà.', targetWord: 'gửi', answer: 'g' },
  { id: 'fold-clothes', prefix: 'Bé ', suffix: 'ấp quần áo gọn gàng.', targetWord: 'gấp', answer: 'g' },
  { id: 'ginger', prefix: 'Bà mua ', suffix: 'ừng tươi.', targetWord: 'gừng', answer: 'g' },
  { id: 'wooden-chair', prefix: 'Em ngồi trên chiếc ', suffix: 'ế gỗ.', targetWord: 'ghế', answer: 'gh' },
  { id: 'visit-grandma', prefix: 'Bé ', suffix: 'é thăm bà.', targetWord: 'ghé', answer: 'gh' },
  { id: 'write-name', prefix: 'Bé ', suffix: 'i tên vào vở.', targetWord: 'ghi', answer: 'gh' },
  { id: 'pin-picture', prefix: 'Bé ', suffix: 'im tranh lên tường.', targetWord: 'ghim', answer: 'gh' },
  { id: 'crab', prefix: 'Con ', suffix: 'ẹ bò trên cát.', targetWord: 'ghẹ', answer: 'gh' },
  { id: 'listen-bird', prefix: 'Bé ', suffix: 'é tai nghe tiếng chim.', targetWord: 'ghé', answer: 'gh' },
] as const

export type QuestionTwoAnswer = 'g' | 'gh'

export type GeneratedQuestionTwo = {
  id: string
  seed: string
  templateId: string
  prefix: string
  suffix: string
  targetWord: string
  answer: QuestionTwoAnswer
  options: QuestionTwoAnswer[]
}

type QuestionTwoItem = typeof QUESTION_TWO_ITEMS[number]

function buildQuestion(item: QuestionTwoItem, seed: string): GeneratedQuestionTwo {
  const random = createSeededRandom(seed)
  return {
    id: `q2-${stableHash(`${seed}:${item.id}`)}`,
    seed,
    templateId: item.id,
    prefix: item.prefix,
    suffix: item.suffix,
    targetWord: item.targetWord,
    answer: item.answer,
    options: shuffle(['g', 'gh'], random),
  }
}

export function generateQuestionTwo(seed: string): GeneratedQuestionTwo {
  const random = createSeededRandom(seed)
  return buildQuestion(pick(QUESTION_TWO_ITEMS, random), seed)
}

/** Builds ten distinct question variants, with balanced g/gh targets and shuffled order. */
export function generateQuestionTwoTestSet(seed: string, count = 10): GeneratedQuestionTwo[] {
  const random = createSeededRandom(seed)
  const gItems = shuffle(QUESTION_TWO_ITEMS.filter(item => item.answer === 'g'), random).slice(0, Math.ceil(count / 2))
  const ghItems = shuffle(QUESTION_TWO_ITEMS.filter(item => item.answer === 'gh'), random).slice(0, Math.floor(count / 2))
  return shuffle([...gItems, ...ghItems], random)
    .map((item, index) => buildQuestion(item, `${seed}:${index}:${item.id}`))
}
