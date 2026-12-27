import { base, compare, type Generator } from './shared'
export const compareNumber: Generator = (random, index) => {
  const required = ['<', '>', '='][index % 3]
  const a = random.int(required === '>' ? 1 : 0, required === '<' ? 9 : 10)
  const b = required === '<' ? random.int(a + 1, 10) : required === '>' ? random.int(0, a - 1) : a
  const correctAnswer = compare(a, b)
  return { ...base('COMPARE_NUMBER', `Chọn dấu thích hợp: ${a} … ${b}`, `${a}:${b}`, `${a} ${correctAnswer} ${b}.`),
    type: 'COMPARE_NUMBER', answerType: 'comparison', payload: { operands: [a], operators: [], right: b },
    options: ['<', '>', '='], correctAnswer }
}
