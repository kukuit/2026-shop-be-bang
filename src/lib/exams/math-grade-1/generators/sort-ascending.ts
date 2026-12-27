import { base, numbers, type Generator } from './shared'
import type { Random } from '../random'
import type { SortQuestion } from '../types'
export function sorting(random: Random, descending: boolean): SortQuestion {
  let values = random.shuffle(numbers).slice(0, 4)
  const correctAnswer = [...values].sort((a, b) => descending ? b - a : a - b)
  if (values.every((n, i) => n === correctAnswer[i])) values = [...values.slice(1), values[0]]
  const type = descending ? 'SORT_DESC' : 'SORT_ASC'
  return { ...base(type, `Bấm các số theo thứ tự từ ${descending ? 'lớn đến bé' : 'bé đến lớn'}:`, [...values].sort((a, b) => a - b).join(','),
    `Thứ tự từ ${descending ? 'lớn đến bé' : 'bé đến lớn'} là: ${correctAnswer.join(', ')}.`),
    type, answerType: 'sort' as const, payload: { numbers: values }, correctAnswer }
}
export const sortAscending: Generator = random => sorting(random, false)
