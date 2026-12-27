import { VISUAL_ITEMS } from '../assets'
import { base, operate, type Generator } from './shared'
export const imageExpression: Generator = (random, index) => {
  const operator = index % 2 === 0 ? '+' : '−'
  // Nonempty groups / nonempty remaining group keep the diagrams unambiguous.
  const a = random.int(operator === '+' ? 1 : 2, operator === '+' ? 9 : 10)
  const b = random.int(1, operator === '+' ? 10 - a : a - 1)
  const item = random.pick(Object.keys(VISUAL_ITEMS))
  const result = operate(a, operator, b)
  return { ...base('IMAGE_EXPRESSION', operator === '+' ? 'Nhìn hai nhóm hình và viết phép cộng.' : 'Nhìn hình và viết phép trừ. Các hình gạch chéo đã được bớt đi.',
    `${operator}:${a}:${b}:${item}`, `${a} ${operator} ${b} = ${result}.${operator === '+' ? ` Cũng chấp nhận ${b} + ${a} = ${result}.` : ''}`, 2),
    type: 'IMAGE_EXPRESSION', answerType: 'equation', payload: { a, b, operator, item }, correctAnswer: { a, b, operator, result } }
}
