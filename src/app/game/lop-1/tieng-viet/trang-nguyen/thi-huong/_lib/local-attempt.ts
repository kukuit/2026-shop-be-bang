import {
  THI_HUONG_ATTEMPT_VERSION,
  THI_HUONG_EXAM_KEY,
  type ThiHuongLocalAttempt,
} from '../_exam/attempt-types'

const STORAGE_PREFIX = 'trang-nguyen:thi-huong:'

function storageKey(attemptId: string) {
  return `${STORAGE_PREFIX}${attemptId}`
}

export function createThiHuongAttempt(attemptId: string): ThiHuongLocalAttempt {
  return {
    id: attemptId,
    version: THI_HUONG_ATTEMPT_VERSION,
    status: 'IN_PROGRESS',
    examKey: THI_HUONG_EXAM_KEY,
    startedAt: new Date().toISOString(),
    durationSeconds: 30 * 60,
    currentPage: 1,
    answers: {},
  }
}

export function saveLocalThiHuongAttempt(attempt: ThiHuongLocalAttempt) {
  if (typeof window === 'undefined') return false
  try {
    localStorage.setItem(storageKey(attempt.id), JSON.stringify(attempt))
    return true
  } catch {
    return false
  }
}

export function loadLocalThiHuongAttempt(attemptId: string): ThiHuongLocalAttempt | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(storageKey(attemptId))
    if (!raw) return null
    const attempt = JSON.parse(raw) as Partial<ThiHuongLocalAttempt>
    if (attempt.id !== attemptId || attempt.version !== THI_HUONG_ATTEMPT_VERSION
      || attempt.examKey !== THI_HUONG_EXAM_KEY
      || (attempt.status !== 'IN_PROGRESS' && attempt.status !== 'SUBMITTING')
      || typeof attempt.startedAt !== 'string' || !Number.isFinite(Date.parse(attempt.startedAt))
      || attempt.durationSeconds !== 30 * 60
      || !Number.isInteger(attempt.currentPage) || (attempt.currentPage ?? 0) < 1 || (attempt.currentPage ?? 0) > 6
      || !attempt.answers || typeof attempt.answers !== 'object' || Array.isArray(attempt.answers)) return null
    return attempt as ThiHuongLocalAttempt
  } catch {
    return null
  }
}

export function removeLocalThiHuongAttempt(attemptId: string) {
  if (typeof window === 'undefined') return
  try { localStorage.removeItem(storageKey(attemptId)) } catch {}
}
