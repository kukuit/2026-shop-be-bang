import { NUMBER_WORDS } from '../config'
import { base, choices, type Generator } from './shared'
export const writeNumber: Generator = random => {
  const target = random.int(0, 10)
  return { ...base('WRITE_NUMBER', `Số “${NUMBER_WORDS[target]}” được viết là số nào?`, String(target), `“${NUMBER_WORDS[target]}” được viết là ${target}.`),
    type: 'WRITE_NUMBER', answerType: 'choice', payload: { target, numbers: [target] },
    options: choices(random, target).map(String), correctAnswer: String(target) }
}
