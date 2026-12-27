import { base, compare, numbers, operate, type Generator } from './shared'
export const compareExpression: Generator = (random, index) => {
  const required = ['<', '>', '='][index % 3]
  const result = random.int(required === '>' ? 1 : 0, required === '<' ? 9 : 10)
  const operator = random.pick(['+', '−'] as const)
  const b = random.int(0, operator === '+' ? result : 10 - result)
  const a = operator === '+' ? result - b : result + b
  const right = random.pick(numbers.filter(n => compare(result, n) === required))
  const correctAnswer = compare(operate(a, operator, b), right)
  const expression = `${a} ${operator} ${b}`
  return { ...base('COMPARE_EXPRESSION', `Chọn dấu thích hợp: ${expression} … ${right}`, `${expression}:${right}`,
    `${expression} = ${result}. Vì ${result} ${correctAnswer} ${right}, nên điền dấu ${correctAnswer}.`, 2),
    type: 'COMPARE_EXPRESSION', answerType: 'comparison', payload: { operands: [a, b], operators: [operator], right },
    options: ['<', '>', '='], correctAnswer }
}
