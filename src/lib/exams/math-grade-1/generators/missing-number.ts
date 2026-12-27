import { base, pair, type Generator } from './shared'
export const missingNumber: Generator = random => {
  const operator = random.pick(['+', '−'] as const)
  const { a, b, result } = pair(random, operator)
  const missingIndex = random.int(0, 1)
  const prompt = `${missingIndex === 0 ? '□' : a} ${operator} ${missingIndex === 1 ? '□' : b} = ${result}`
  return { ...base('MISSING_NUMBER', `Điền số còn thiếu: ${prompt}`, prompt, `${a} ${operator} ${b} = ${result}, nên số cần điền là ${missingIndex === 0 ? a : b}.`),
    type: 'MISSING_NUMBER', answerType: 'number', payload: { operands: [a, b], operators: [operator], missingIndex, result },
    correctAnswer: missingIndex === 0 ? a : b }
}
