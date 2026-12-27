import { base, numbers, type Generator } from './shared'
import type { Random } from '../random'
import type { ChoiceQuestion } from '../types'
export function findExtreme(random: Random, maximum: boolean): ChoiceQuestion {
  const values = random.shuffle(numbers).slice(0, 4)
  const target = maximum ? Math.max(...values) : Math.min(...values)
  const type = maximum ? 'FIND_MAX' : 'FIND_MIN'
  return { ...base(type, `Chọn số ${maximum ? 'lớn' : 'bé'} nhất trong các số sau:`, [...values].sort((a, b) => a - b).join(','),
    `Trong các số ${values.join(', ')}, số ${maximum ? 'lớn' : 'bé'} nhất là ${target}.`),
    type, answerType: 'choice' as const, payload: { target, numbers: values }, options: values.map(String), correctAnswer: String(target) }
}
export const findMin: Generator = random => findExtreme(random, false)
