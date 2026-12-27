import { base, operate, pair, type Generator } from './shared'
import type { Operator } from '../types'
export const calculateExpression: Generator = (random, index) => {
  const patterns: [Operator, Operator][] = [['+', '+'], ['+', '−'], ['−', '+'], ['−', '−']]
  const operators = patterns[index % patterns.length]
  const { a, b, result: intermediate } = pair(random, operators[0])
  const c = random.int(0, operators[1] === '+' ? 10 - intermediate : intermediate)
  const result = operate(intermediate, operators[1], c)
  const expression = `${a} ${operators[0]} ${b} ${operators[1]} ${c}`
  return { ...base('CALCULATE_EXPRESSION', `${expression} = ?`, expression,
    `Tính từ trái sang phải: ${a} ${operators[0]} ${b} = ${intermediate}; ${intermediate} ${operators[1]} ${c} = ${result}.`, 2),
    type: 'CALCULATE_EXPRESSION', answerType: 'number', payload: { operands: [a, b, c], operators, result }, correctAnswer: result }
}
