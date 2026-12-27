import { EXAM_CONFIG, EXAM_DURATION_MS, EXAM_ID } from './config'
import { generateExam } from './generate-exam'
import { gradeExam } from './grading'
import { validAnswer, validateQuestion } from './validate'
import type { Answer, Attempt, ExamMode, QuestionType } from './types'

export const STORAGE_PREFIX = 'shopbebang:exam:math-grade-1:exam-1:v1:'
export const STORAGE_ERROR = 'Chưa lưu được bài trên trình duyệt. Hãy cho phép lưu trữ hoặc giải phóng dung lượng rồi bấm Thử lưu lại.'

export function createAttemptId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  // getRandomValues also works on local HTTP/LAN previews without randomUUID.
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, '0')).join('-')
}

export function createAttempt(id: string, mode: ExamMode, now = Date.now(), focusTypes: QuestionType[] = []): Attempt {
  const questions = generateExam(EXAM_CONFIG, id)
  // Keep the full 30-question blueprint; put weak topics first in a fresh practice session.
  if (mode === 'PRACTICE' && focusTypes.length) questions.sort((a, b) => Number(focusTypes.includes(b.type)) - Number(focusTypes.includes(a.type)))
  return { version: 1, examId: EXAM_ID, id, seed: id, mode, status: 'IN_PROGRESS', questions,
    answers: {}, answeredAt: {}, checked: {}, startedAt: now, expiresAt: mode === 'TEST' ? now + EXAM_DURATION_MS : null,
    submittedAt: null, currentIndex: 0, result: null, revision: 0 }
}

export function parseAttempt(raw: string): Attempt | null {
  try {
    const a = JSON.parse(raw) as Attempt
    if (!a || a.version !== 1 || a.examId !== EXAM_ID || typeof a.id !== 'string' || !/^[a-zA-Z0-9-]{1,100}$/.test(a.id)
      || typeof a.seed !== 'string' || !['PRACTICE', 'TEST'].includes(a.mode)
      || !['IN_PROGRESS', 'SUBMITTED', 'EXPIRED'].includes(a.status) || !Number.isFinite(a.startedAt) || a.startedAt < 0
      || (a.mode === 'TEST' ? a.expiresAt !== a.startedAt + EXAM_DURATION_MS : a.expiresAt !== null)
      || !Number.isInteger(a.currentIndex) || a.currentIndex < 0 || a.currentIndex >= 30
      || !Number.isInteger(a.revision) || a.revision < 0
      || !Array.isArray(a.questions) || a.questions.length !== 30 || !a.questions.every(validateQuestion)
      || new Set(a.questions.map(q => q.id)).size !== 30 || a.questions.some(q => !/^q-\d+$/.test(q.id))
      || new Set(a.questions.map(q => q.signature)).size !== 30
      || !a.answers || typeof a.answers !== 'object' || Array.isArray(a.answers)
      || !a.answeredAt || typeof a.answeredAt !== 'object' || Array.isArray(a.answeredAt)
      || !a.checked || typeof a.checked !== 'object' || Array.isArray(a.checked)) return null
    const ids = new Set(a.questions.map(q => q.id))
    if (Object.entries(a.answers).some(([id, answer]) => !ids.has(id) || !validAnswer(a.questions.find(q => q.id === id)!, answer))
      || Object.entries(a.answeredAt).some(([id, time]) => !ids.has(id) || !Number.isFinite(time) || time < a.startedAt)
      || Object.entries(a.checked).some(([id, checked]) => !ids.has(id) || typeof checked !== 'boolean')) return null
    if (a.status === 'IN_PROGRESS') {
      if (a.submittedAt !== null || a.result !== null) return null
    } else {
      if (typeof a.submittedAt !== 'number' || !Number.isFinite(a.submittedAt) || a.submittedAt < a.startedAt
        || (a.status === 'EXPIRED' && (a.expiresAt === null || a.submittedAt !== a.expiresAt))) return null
      // Derive display totals from the immutable answers instead of trusting cached totals.
      a.result = gradeExam(a, a.submittedAt)
    }
    return a
  } catch { return null }
}

function browserStorage(): Storage {
  if (typeof window === 'undefined') throw new Error('Trình duyệt chưa sẵn sàng.')
  return window.localStorage
}
export function loadAttempt(id: string): Attempt | null {
  const raw = browserStorage().getItem(STORAGE_PREFIX + id)
  const attempt = raw ? parseAttempt(raw) : null
  return attempt?.id === id ? attempt : null
}
export function listAttempts(): { attempts: Attempt[]; invalidCount: number } {
  const storage = browserStorage(), attempts: Attempt[] = []
  let invalidCount = 0
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index)
    if (!key?.startsWith(STORAGE_PREFIX)) continue
    const raw = storage.getItem(key), attempt = raw ? parseAttempt(raw) : null
    if (attempt && key === STORAGE_PREFIX + attempt.id) attempts.push(attempt)
    else invalidCount++
  }
  return { attempts: attempts.sort((a, b) => b.startedAt - a.startedAt || b.id.localeCompare(a.id)), invalidCount }
}
export function saveAttempt(attempt: Attempt): void {
  const storage = browserStorage(), existing = loadAttempt(attempt.id)
  // A stale tab must not overwrite a newer response or turn a submitted session back into a draft.
  if (existing && (existing.revision > attempt.revision
    || (existing.revision === attempt.revision && JSON.stringify(existing) !== JSON.stringify(attempt))
    || (existing.status !== 'IN_PROGRESS' && JSON.stringify(existing) !== JSON.stringify(attempt)))) {
    throw new Error('Phiên này đã được cập nhật ở tab khác. Hãy tải lại trang để tiếp tục.')
  }
  storage.setItem(STORAGE_PREFIX + attempt.id, JSON.stringify(attempt))
}
export function updateAnswer(attempt: Attempt, questionId: string, answer: Answer, now = Date.now()): Attempt {
  if (attempt.status !== 'IN_PROGRESS' || (attempt.expiresAt !== null && now >= attempt.expiresAt)) return attempt
  const question = attempt.questions.find(q => q.id === questionId)
  if (!question || !validAnswer(question, answer)) return attempt
  const checked = { ...attempt.checked }
  delete checked[questionId]
  return { ...attempt, answers: { ...attempt.answers, [questionId]: answer },
    answeredAt: { ...attempt.answeredAt, [questionId]: now }, checked, revision: attempt.revision + 1 }
}
export function finishAttempt(attempt: Attempt, now = Date.now()): Attempt {
  if (attempt.status !== 'IN_PROGRESS') return attempt
  const expired = attempt.expiresAt !== null && now >= attempt.expiresAt
  const submittedAt = expired ? attempt.expiresAt! : now
  return { ...attempt, status: expired ? 'EXPIRED' : 'SUBMITTED', submittedAt,
    result: gradeExam(attempt, submittedAt), revision: attempt.revision + 1 }
}
export function expireAttempts(attempts: Attempt[], now = Date.now()): Attempt[] {
  return attempts.map(attempt => {
    if (attempt.status !== 'IN_PROGRESS' || attempt.expiresAt === null || now < attempt.expiresAt) return attempt
    const next = finishAttempt(attempt, now)
    saveAttempt(next)
    return next
  })
}
