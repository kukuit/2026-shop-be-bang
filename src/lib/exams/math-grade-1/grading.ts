import { POINTS_PER_QUESTION, SHAPE_NAMES, TYPE_LABELS } from './config'
import { validAnswer } from './validate'
import type { Answer, Attempt, EquationAnswer, ExamResult, Question, QuestionType } from './types'

export function hasAnswer(answer: Answer | undefined): boolean {
  if (answer === undefined || answer === '') return false
  if (Array.isArray(answer)) return answer.length > 0
  if (typeof answer === 'object') return Object.values(answer).some(value => value !== '')
  return true
}
export function isComplete(question: Question, answer: Answer | undefined) {
  if (!validAnswer(question, answer)) return false
  if (Array.isArray(answer)) return answer.length === 4
  if (typeof answer === 'object') return Object.values(answer).every(value => value !== '')
  return answer !== ''
}
export function isCorrect(question: Question, answer: Answer | undefined): boolean {
  if (!isComplete(question, answer)) return false
  switch (question.answerType) {
    case 'sort': return Array.isArray(answer) && question.correctAnswer.every((n, i) => answer[i] === n)
    case 'equation': {
      const value = answer as EquationAnswer, expected = question.correctAnswer
      const sameOperands = Number(value.a) === expected.a && Number(value.b) === expected.b
      const swapped = expected.operator === '+' && Number(value.a) === expected.b && Number(value.b) === expected.a
      return value.operator === expected.operator && Number(value.result) === expected.result && (sameOperands || swapped)
    }
    case 'count': case 'number': return Number(answer) === question.correctAnswer
    default: return answer === question.correctAnswer
  }
}
export function gradeExam(attempt: Pick<Attempt, 'questions' | 'answers' | 'startedAt' | 'expiresAt'>, end: number): ExamResult {
  const grades = attempt.questions.map(q => {
    const answered = hasAnswer(attempt.answers[q.id]), correct = isCorrect(q, attempt.answers[q.id])
    return { questionId: q.id, type: q.type, answered, correct, points: correct ? POINTS_PER_QUESTION : 0 }
  })
  const correct = grades.filter(g => g.correct).length, unanswered = grades.filter(g => !g.answered).length
  const byType = (Object.keys(TYPE_LABELS) as QuestionType[]).map(type => {
    const group = grades.filter(g => g.type === type)
    return { type, total: group.length, correct: group.filter(g => g.correct).length,
      wrong: group.filter(g => g.answered && !g.correct).length, unanswered: group.filter(g => !g.answered).length }
  })
  return { score: correct * POINTS_PER_QUESTION, correct, wrong: grades.length - correct - unanswered, unanswered,
    accuracy: Math.round(correct / grades.length * 100),
    durationSeconds: Math.max(0, Math.floor((Math.min(end, attempt.expiresAt ?? end) - attempt.startedAt) / 1000)), grades, byType }
}
export function answerText(question: Question, answer?: Answer): string {
  if (!hasAnswer(answer)) return 'Chưa trả lời'
  if (Array.isArray(answer)) return answer.join(', ')
  if (typeof answer === 'object') return `${answer.a || '□'} ${answer.operator || '□'} ${answer.b || '□'} = ${answer.result || '□'}`
  if (question.answerType === 'shape') return `Hình ${SHAPE_NAMES[answer as keyof typeof SHAPE_NAMES]}`
  return String(answer)
}
export function correctAnswerText(question: Question): string {
  const answer = question.correctAnswer
  if (typeof answer === 'number') return String(answer)
  if (question.answerType === 'equation') {
    const a = question.correctAnswer
    return `${a.a} ${a.operator} ${a.b} = ${a.result}`
  }
  return answerText(question, answer as Answer)
}
