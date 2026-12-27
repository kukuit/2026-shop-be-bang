import { NUMBER_WORDS } from '../config'
import { base, choices, type Generator } from './shared'
export const readNumber: Generator = random => {
  const target = random.int(0, 10)
  return { ...base('READ_NUMBER', `Số ${target} được đọc là gì?`, String(target), `Số ${target} được đọc là “${NUMBER_WORDS[target]}”.`),
    type: 'READ_NUMBER', answerType: 'choice', payload: { target, numbers: [target] },
    options: choices(random, target).map(n => NUMBER_WORDS[n]), correctAnswer: NUMBER_WORDS[target] }
}
