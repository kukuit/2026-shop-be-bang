import type { Vocabulary } from './types'

export const UNITS = [
  { id: 1, title: 'In the school playground', meaning: 'Ở sân trường', letter: 'b', words: ['ball', 'bike', 'book', 'bill'] },
  { id: 2, title: 'In the dining room', meaning: 'Trong phòng ăn', letter: 'c', words: ['cat', 'car', 'cake', 'cup'] },
  { id: 3, title: 'At the street market', meaning: 'Ở chợ', letter: 'a', words: ['apple', 'hat', 'bag', 'can'] },
  { id: 4, title: 'In the bedroom', meaning: 'Trong phòng ngủ', letter: 'd', words: ['dog', 'duck', 'desk', 'door'] },
  { id: 5, title: 'At the fish and chip shop', meaning: 'Ở cửa hàng đồ ăn', letter: 'i', words: ['fish', 'chips', 'chicken', 'milk'] },
  { id: 6, title: 'In the classroom', meaning: 'Trong lớp học', letter: 'e', words: ['bell', 'desk', 'pencil', 'pen'] },
  { id: 7, title: 'In the garden', meaning: 'Trong vườn', letter: 'g', words: ['girl', 'gate', 'garden', 'goat'] },
  { id: 8, title: 'In the park', meaning: 'Trong công viên', letter: 'h', words: ['head', 'horse', 'hair', 'hand'] },
] as const
const meanings: Record<string, [string, string]> = {
  ball: ['quả bóng', 'toy'], bike: ['xe đạp', 'vehicle'], book: ['quyển sách', 'school'], bill: ['bạn Bill', 'person'],
  cat: ['con mèo', 'animal'], car: ['ô tô', 'vehicle'], cake: ['bánh ngọt', 'food'], cup: ['cái cốc', 'object'],
  apple: ['quả táo', 'food'], hat: ['cái mũ', 'object'], bag: ['cái túi', 'school'], can: ['lon nước', 'object'],
  dog: ['con chó', 'animal'], duck: ['con vịt', 'animal'], desk: ['bàn học', 'school'], door: ['cánh cửa', 'object'],
  fish: ['cá', 'food'], chips: ['khoai tây chiên', 'food'], chicken: ['thịt gà', 'food'], milk: ['sữa', 'food'],
  bell: ['cái chuông', 'school'], pencil: ['bút chì', 'school'], pen: ['bút mực', 'school'], girl: ['bé gái', 'person'],
  gate: ['cổng', 'place'], garden: ['khu vườn', 'place'], goat: ['con dê', 'animal'], head: ['đầu', 'body'],
  horse: ['con ngựa', 'animal'], hair: ['tóc', 'body'], hand: ['bàn tay', 'body'],
}
export const VOCABULARY: Vocabulary[] = Object.entries(meanings).map(([id, [meaning, category]]) => ({
  id, word: id === 'bill' ? 'Bill' : id, meaning, category,
  units: UNITS.filter(unit => (unit.words as readonly string[]).includes(id)).map(unit => ({
    unitId: unit.id, targetLetter: unit.letter, targetLetterIndex: id.indexOf(unit.letter),
  })),
}))
export const VOCABULARY_BY_ID = Object.fromEntries(VOCABULARY.map(v => [v.id, v]))

// Whitelists are deliberately independent of the target-letter vocabulary.
// No greeting-image questions until distinct meeting/leaving scene assets exist.
export const SENTENCE_PATTERNS = [
  { unitId: 1, template: 'Hi, {word}.', words: ['bill'], imageSupported: false },
  { unitId: 1, template: 'Bye, {word}.', words: ['bill'], imageSupported: false },
  { unitId: 2, template: 'I have a {word}.', words: ['cat', 'car', 'cake', 'cup'], imageSupported: true },
  { unitId: 3, template: 'This is my {word}.', words: ['apple', 'hat', 'bag', 'can'], imageSupported: true },
  { unitId: 4, template: 'This is a {word}.', words: ['dog', 'duck', 'desk', 'door'], imageSupported: true },
  { unitId: 5, template: 'I like {word}.', words: ['fish', 'chips', 'chicken', 'milk'], imageSupported: true },
  { unitId: 5, template: 'I like {word}.', words: ['chicken+milk', 'fish+chips', 'chicken+chips', 'fish+milk'], imageSupported: true },
  { unitId: 6, template: "It's a red {word}.", words: ['pen', 'pencil', 'bag', 'bell'], imageSupported: true },
  { unitId: 7, template: "There's a {word}.", words: ['girl', 'gate', 'garden', 'goat'], imageSupported: true },
  { unitId: 8, template: 'your {word}', words: ['head', 'hair', 'hand'], imageSupported: true },
]
