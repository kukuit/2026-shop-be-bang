import { z } from 'zod'
import { NUMBER_WORDS, SHAPE_NAMES } from './config'
import { SHAPE_TEMPLATES, VISUAL_ITEMS } from './assets'
import { compare, operate } from './generators/shared'
import type { Answer, Question } from './types'

const n = z.number().int().min(0).max(10)
const operator = z.enum(['+', '−'])
const shape = z.enum(['triangle', 'square', 'circle', 'rectangle'])
const base = {
  id: z.string(), topic: z.string(), prompt: z.string().min(1), signature: z.string().min(1),
  explanation: z.string().min(1), difficulty: z.union([z.literal(1), z.literal(2)]),
}
const questionSchema = z.discriminatedUnion('answerType', [
  z.object({ ...base, type: z.enum(['READ_NUMBER', 'WRITE_NUMBER', 'FIND_MIN', 'FIND_MAX']), answerType: z.literal('choice'),
    payload: z.object({ target: n, numbers: z.array(n).min(1).max(4) }), options: z.array(z.string()).length(4), correctAnswer: z.string() }),
  z.object({ ...base, type: z.enum(['CALCULATE_EXPRESSION', 'MISSING_NUMBER']), answerType: z.literal('number'),
    payload: z.object({ operands: z.array(n).min(2).max(3), operators: z.array(operator).min(1).max(2), missingIndex: z.number().int().min(0).max(1).optional(), result: n }), correctAnswer: n }),
  z.object({ ...base, type: z.enum(['SORT_ASC', 'SORT_DESC']), answerType: z.literal('sort'),
    payload: z.object({ numbers: z.array(n).length(4) }), correctAnswer: z.array(n).length(4) }),
  z.object({ ...base, type: z.enum(['COMPARE_NUMBER', 'COMPARE_EXPRESSION']), answerType: z.literal('comparison'),
    payload: z.object({ operands: z.array(n).min(1).max(2), operators: z.array(operator).max(1), right: n }),
    options: z.array(z.enum(['<', '>', '='])).length(3), correctAnswer: z.enum(['<', '>', '=']) }),
  z.object({ ...base, type: z.literal('IMAGE_EXPRESSION'), answerType: z.literal('equation'),
    payload: z.object({ a: n, b: n, operator, item: z.string() }), correctAnswer: z.object({ a: n, b: n, operator, result: n }) }),
  z.object({ ...base, type: z.literal('COUNT_SHAPES'), answerType: z.literal('count'),
    payload: z.object({ target: shape, shapes: z.array(shape).max(10), templateId: z.string().optional() }), correctAnswer: n }),
  z.object({ ...base, type: z.literal('IDENTIFY_SHAPE'), answerType: z.literal('shape'),
    payload: z.object({ target: shape, colors: z.array(z.string().regex(/^#[0-9a-f]{6}$/i)).length(4) }), options: z.array(shape).length(4), correctAnswer: shape }),
])
const inRange = (value: number) => Number.isInteger(value) && value >= 0 && value <= 10
const same = (a: number[], b: number[]) => a.length === b.length && a.every((n, i) => n === b[i])
export function validateQuestion(value: unknown): value is Question {
  const parsed = questionSchema.safeParse(value)
  if (!parsed.success) return false
  const q = parsed.data
  if ('options' in q && (new Set(q.options).size !== q.options.length || !(q.options as readonly string[]).includes(q.correctAnswer))) return false
  switch (q.answerType) {
    case 'choice': {
      const expected = q.type === 'READ_NUMBER' ? NUMBER_WORDS[q.payload.target] : String(q.type === 'FIND_MIN'
        ? Math.min(...q.payload.numbers) : q.type === 'FIND_MAX' ? Math.max(...q.payload.numbers) : q.payload.target)
      return q.correctAnswer === expected && (q.type === 'READ_NUMBER' || q.type === 'WRITE_NUMBER'
        ? q.payload.numbers.length === 1 : q.payload.numbers.length === 4 && new Set(q.payload.numbers).size === 4
          && q.options.every(option => q.payload.numbers.includes(Number(option))))
    }
    case 'number': {
      const { operands, operators, result, missingIndex } = q.payload
      if (operators.length !== operands.length - 1) return false
      let sum = operands[0]
      for (let i = 1; i < operands.length; i++) {
        sum = operate(sum, operators[i - 1], operands[i])
        if (!inRange(sum)) return false
      }
      return sum === result && (q.type === 'CALCULATE_EXPRESSION'
        ? operands.length === 3 && q.correctAnswer === sum
        : operands.length === 2 && missingIndex !== undefined && q.correctAnswer === operands[missingIndex])
    }
    case 'sort': {
      const sorted = [...q.payload.numbers].sort((a, b) => q.type === 'SORT_ASC' ? a - b : b - a)
      return new Set(q.payload.numbers).size === 4 && same(q.correctAnswer, sorted) && !same(q.payload.numbers, sorted)
    }
    case 'comparison': {
      const { operands, operators, right } = q.payload
      if (operands.length !== (q.type === 'COMPARE_NUMBER' ? 1 : 2) || operators.length !== operands.length - 1) return false
      const left = operators.length ? operate(operands[0], operators[0], operands[1]) : operands[0]
      return inRange(left) && q.correctAnswer === compare(left, right)
    }
    case 'equation': {
      const p = q.payload, a = q.correctAnswer
      return p.a > 0 && p.b > 0 && Object.hasOwn(VISUAL_ITEMS, p.item) && (p.operator === '+' ? p.a + p.b <= 10 : p.b < p.a)
        && a.a === p.a && a.b === p.b && a.operator === p.operator && a.result === operate(p.a, p.operator, p.b)
    }
    case 'count': {
      const p = q.payload
      if (p.templateId) {
        const template = SHAPE_TEMPLATES.find(t => t.id === p.templateId)
        return Boolean(template && template.target === p.target && template.count === q.correctAnswer && p.shapes.length === 0)
      }
      return p.shapes.length > 0 && q.correctAnswer > 0 && q.correctAnswer === p.shapes.filter(s => s === p.target).length
    }
    case 'shape': return q.options.length === 4 && q.correctAnswer === q.payload.target && q.options.every(s => s in SHAPE_NAMES)
  }
}

export function validAnswer(question: Question, answer: unknown): answer is Answer {
  if (answer === undefined) return false
  switch (question.answerType) {
    case 'choice': case 'shape': case 'comparison':
      return typeof answer === 'string' && (question.options as string[]).includes(answer)
    case 'number': case 'count': return typeof answer === 'string' && /^(?:|[0-9]|10)$/.test(answer)
    case 'sort': return Array.isArray(answer) && answer.length <= 4 && new Set(answer).size === answer.length
      && answer.every(n => typeof n === 'number' && question.payload.numbers.includes(n))
    case 'equation': {
      if (!answer || typeof answer !== 'object' || Array.isArray(answer)) return false
      const a = answer as Record<string, unknown>
      return ['a', 'b', 'result'].every(key => typeof a[key] === 'string' && /^(?:|[0-9]|10)$/.test(a[key] as string))
        && typeof a.operator === 'string' && ['', '+', '−'].includes(a.operator)
    }
  }
}
