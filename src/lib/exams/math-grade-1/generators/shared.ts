import { TYPE_LABELS } from '../config'
import type { Random } from '../random'
import type { Question, QuestionType, Operator } from '../types'

export type Generator = (random: Random, index: number) => Question
export const numbers = Array.from({ length: 11 }, (_, n) => n)
export const operate = (a: number, operator: Operator, b: number) => operator === '+' ? a + b : a - b
export const compare = (a: number, b: number) => a < b ? '<' : a > b ? '>' : '='
export function base(type: QuestionType, prompt: string, signature: string, explanation: string, difficulty: 1 | 2 = 1) {
  return { id: '', type, topic: TYPE_LABELS[type], prompt, signature: `${type}:${signature}`, explanation, difficulty }
}
export function choices(random: Random, target: number) {
  return random.shuffle([target, ...random.shuffle(numbers.filter(n => n !== target)).slice(0, 3)])
}
export function pair(random: Random, operator: Operator) {
  const a = random.int(0, 10)
  const b = random.int(0, operator === '+' ? 10 - a : a)
  return { a, b, result: operate(a, operator, b) }
}
