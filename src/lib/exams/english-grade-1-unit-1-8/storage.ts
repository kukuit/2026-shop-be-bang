import { EXAM_BLUEPRINT, EXAM_ID, GENERATOR_VERSION } from './config'
import { examFingerprint, generateExam } from './generator'
import { gradeExam } from './grading'
import { validAnswer, validateExam } from './validation'
import type { ExamAnswer, ExamAttempt } from './types'

export const STORAGE_PREFIX = `shopbebang:exam:${EXAM_BLUEPRINT.id}:v1:`
export const STORAGE_ERROR = 'Chưa lưu được bài trên trình duyệt. Hãy cho phép lưu trữ hoặc giải phóng dung lượng rồi bấm Thử lưu lại.'
const GUEST_KEY = 'shopbebang:exam:guest-id'
const duration = EXAM_BLUEPRINT.durationSeconds * 1000
const record = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v)

function storage(): Storage {
  if (typeof window === 'undefined') throw new Error('Trình duyệt chưa sẵn sàng.')
  return window.localStorage
}
export function createAttemptId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, '0')).join('-')
}
export function resolveOwnerId(userId?: string): string {
  if (userId) return `user:${userId}`
  let id = storage().getItem(GUEST_KEY)
  if (!id || !/^[a-zA-Z0-9-]{1,100}$/.test(id)) {
    id = createAttemptId()
    storage().setItem(GUEST_KEY, id)
  }
  return `guest:${id}`
}
export function ownerPrefix(ownerId: string): string { return STORAGE_PREFIX + encodeURIComponent(ownerId) + ':' }
export function attemptStorageKey(ownerId: string, attemptId: string): string { return ownerPrefix(ownerId) + attemptId }

export function createAttempt(ownerId: string, userId?: string, previous?: ExamAttempt, now = Date.now()): ExamAttempt {
  const attemptId = createAttemptId(), seed = createAttemptId()
  const questions = generateExam(seed, previous ? examFingerprint(previous.questions) : undefined)
  return { version: 1, attemptId, ownerId, userId, examId: EXAM_ID, blueprintId: EXAM_BLUEPRINT.id,
    generatorVersion: GENERATOR_VERSION, seed, questions, answers: {}, answeredAt: {}, currentPage: 0, questionsPerPage: 1,
    startedAt: now, expiresAt: now + duration, status: 'in_progress', revision: 0 }
}

export function parseAttempt(raw: string): ExamAttempt | null {
  try {
    const value: unknown = JSON.parse(raw)
    if (!record(value) || value.version !== 1 || value.examId !== EXAM_ID || value.blueprintId !== EXAM_BLUEPRINT.id
      || typeof value.attemptId !== 'string' || !/^[a-zA-Z0-9-]{1,100}$/.test(value.attemptId)
      || typeof value.ownerId !== 'string' || !/^(user|guest):.{1,200}$/.test(value.ownerId)
      || (value.userId !== undefined && (typeof value.userId !== 'string' || value.ownerId !== `user:${value.userId}`))
      || (value.ownerId.startsWith('user:') && typeof value.userId !== 'string')
      || typeof value.generatorVersion !== 'string' || !value.generatorVersion
      || typeof value.seed !== 'string' || !value.seed
      || !Number.isSafeInteger(value.startedAt) || Number(value.startedAt) < 0
      || value.expiresAt !== Number(value.startedAt) + duration
      || (value.questionsPerPage !== undefined && value.questionsPerPage !== 1)
      || !Number.isInteger(value.currentPage) || Number(value.currentPage) < 0
      || Number(value.currentPage) > (value.questionsPerPage === 1 ? 29 : 5)
      || !Number.isSafeInteger(value.revision) || Number(value.revision) < 0
      || !['in_progress', 'submitted', 'expired'].includes(String(value.status))
      || !validateExam(value.questions) || !record(value.answers) || !record(value.answeredAt)) return null
    const a = value as unknown as ExamAttempt
    // Older drafts stored six pages of five questions. Resume at that page's first question.
    if (value.questionsPerPage === undefined) a.currentPage *= 5
    a.questionsPerPage = 1
    const ids = new Map(a.questions.map(q => [q.id, q]))
    if (Object.entries(a.answers).some(([id, answer]) => !ids.has(id) || !validAnswer(ids.get(id)!, answer))
      || Object.entries(a.answeredAt).some(([id, time]) => !ids.has(id) || !Number.isFinite(time) || time < a.startedAt || time >= a.expiresAt)) return null
    if (a.status === 'in_progress') {
      if (a.submittedAt !== undefined || a.result !== undefined) return null
    } else {
      if (!Number.isSafeInteger(a.submittedAt) || a.submittedAt! < a.startedAt || a.submittedAt! > a.expiresAt
        || (a.status === 'expired' && a.submittedAt !== a.expiresAt)) return null
      a.result = gradeExam(a, a.submittedAt!)
    }
    return a
  } catch { return null }
}
export function loadAttempt(ownerId: string, attemptId: string): ExamAttempt | null {
  const raw = storage().getItem(attemptStorageKey(ownerId, attemptId))
  const attempt = raw ? parseAttempt(raw) : null
  return attempt?.attemptId === attemptId && attempt.ownerId === ownerId ? attempt : null
}
export function listAttempts(ownerId: string): { attempts: ExamAttempt[]; invalidCount: number } {
  const local = storage(), prefix = ownerPrefix(ownerId), attempts: ExamAttempt[] = []
  let invalidCount = 0
  for (let i = 0; i < local.length; i++) {
    const key = local.key(i)
    if (!key?.startsWith(prefix)) continue
    const raw = local.getItem(key), attempt = raw ? parseAttempt(raw) : null
    if (attempt?.ownerId === ownerId && key === attemptStorageKey(ownerId, attempt.attemptId)) attempts.push(attempt)
    else invalidCount += 1
  }
  return { attempts: attempts.sort((a, b) => b.startedAt - a.startedAt || b.attemptId.localeCompare(a.attemptId)), invalidCount }
}
export function saveAttempt(attempt: ExamAttempt): void {
  const serialized = JSON.stringify(attempt)
  if (!parseAttempt(serialized)) throw new Error('Dữ liệu phiên thi không hợp lệ.')
  const local = storage(), key = attemptStorageKey(attempt.ownerId, attempt.attemptId), previousRaw = local.getItem(key)
  const existing = previousRaw ? parseAttempt(previousRaw) : null
  if (previousRaw && !existing) throw new Error('Dữ liệu đã lưu không hợp lệ. Hãy tải lại trang; bản gốc vẫn được giữ.')
  if (existing && (existing.revision > attempt.revision
    || (existing.revision === attempt.revision && JSON.stringify(existing) !== serialized)
    || (existing.status !== 'in_progress' && JSON.stringify(existing) !== serialized))) {
    throw new Error('Phiên này đã được cập nhật ở tab khác. Hãy tải lại trang để tiếp tục.')
  }
  local.setItem(key, serialized)
}
export function updateAnswer(attempt: ExamAttempt, questionId: string, answer: ExamAnswer, now = Date.now()): ExamAttempt {
  if (attempt.status !== 'in_progress' || now >= attempt.expiresAt || now < attempt.startedAt) return attempt
  const q = attempt.questions.find(q => q.id === questionId)
  if (!q || !validAnswer(q, answer)) return attempt
  return { ...attempt, answers: { ...attempt.answers, [questionId]: answer },
    answeredAt: { ...attempt.answeredAt, [questionId]: now }, revision: attempt.revision + 1 }
}
export function finishAttempt(attempt: ExamAttempt, now = Date.now()): ExamAttempt {
  if (attempt.status !== 'in_progress') return attempt
  const expired = now >= attempt.expiresAt, submittedAt = expired ? attempt.expiresAt : Math.max(attempt.startedAt, now)
  return { ...attempt, status: expired ? 'expired' : 'submitted', submittedAt,
    result: gradeExam(attempt, submittedAt), revision: attempt.revision + 1 }
}
export function expireAttempts(attempts: ExamAttempt[], now = Date.now()): ExamAttempt[] {
  return attempts.map(a => {
    if (a.status !== 'in_progress' || now < a.expiresAt) return a
    const next = finishAttempt(a, now)
    saveAttempt(next)
    return next
  })
}
