'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import type { ThiHuongAnswer, ThiHuongAnswerMap, ThiHuongCompletedAttempt, ThiHuongGradeMap, ThiHuongLocalAttempt } from '../_exam/attempt-types'
import { createThiHuongAttempt, loadLocalThiHuongAttempt, removeLocalThiHuongAttempt, saveLocalThiHuongAttempt } from '../_lib/local-attempt'
import styles from './question-one.module.css'

const STORAGE_KEY = 'trang-nguyen-thi-huong-history-v1'
const RESULTS_STORAGE_KEY = 'trang-nguyen-thi-huong-results-v1'
const HISTORY_LIMIT = 300
const RESULT_LIMIT = 100
const QUESTION_COUNT = 30
const EXAM_PATH = '/game/lop-1/tieng-viet/trang-nguyen/thi-huong'

type HistoryEntry = { id: string; question: number; isCorrect: boolean; response: string; correctAnswer: string; createdAt: string }
export type CompletedExamResult = {
  id: string
  createdAt: string
  correctCount: number
  wrongCount: number
  unansweredCount: number
  totalQuestions: number
  score: number
}
type QuestionStatus = 'answered' | 'correct' | 'wrong' | 'unanswered'
type HistoryContextValue = {
  recordAttempt: (question: number, isCorrect: boolean, response: string, correctAnswer: string) => void
  clearAttempt: (question: number) => void
  saveResponse: (question: number, response: ThiHuongAnswer) => void
  beginExam: (attemptId: string) => ThiHuongLocalAttempt
  completeExam: (attempt: ThiHuongCompletedAttempt) => CompletedExamResult
  setCurrentPage: (page: number) => void
  statusByQuestion: Record<number, QuestionStatus>
  responsesByQuestion: ThiHuongAnswerMap
  examGrades: ThiHuongGradeMap
  examActive: boolean
  reviewWrongOnly: boolean
  setReviewWrongOnly: (value: boolean) => void
  currentAttempt: ThiHuongLocalAttempt | null
  completedAttempt: ThiHuongCompletedAttempt | null
  attemptLoaded: boolean
  attemptLoadError: string | null
}

const emptyResult = (): CompletedExamResult => ({
  id: '', createdAt: '', correctCount: 0, wrongCount: 0, unansweredCount: QUESTION_COUNT, totalQuestions: QUESTION_COUNT, score: 0,
})

const LocalExamHistoryContext = createContext<HistoryContextValue>({
  recordAttempt: () => undefined,
  clearAttempt: () => undefined,
  saveResponse: () => undefined,
  beginExam: attemptId => createThiHuongAttempt(attemptId),
  completeExam: () => emptyResult(),
  setCurrentPage: () => undefined,
  statusByQuestion: {},
  responsesByQuestion: {},
  examGrades: {},
  examActive: false,
  reviewWrongOnly: false,
  setReviewWrongOnly: () => undefined,
  currentAttempt: null,
  completedAttempt: null,
  attemptLoaded: true,
  attemptLoadError: null,
})

export function useLocalExamHistory() {
  return useContext(LocalExamHistoryContext)
}

function readArray<T>(key: string, isValid: (value: unknown) => value is T): T[] {
  try {
    const stored = localStorage.getItem(key)
    const parsed: unknown = stored ? JSON.parse(stored) : []
    return Array.isArray(parsed) ? parsed.filter(isValid) : []
  } catch {
    return []
  }
}

function isHistoryEntry(item: unknown): item is HistoryEntry {
  if (!item || typeof item !== 'object') return false
  const entry = item as Partial<HistoryEntry>
  return typeof entry.id === 'string' && typeof entry.question === 'number'
    && typeof entry.isCorrect === 'boolean' && typeof entry.createdAt === 'string'
}

function isCompletedResult(item: unknown): item is CompletedExamResult {
  if (!item || typeof item !== 'object') return false
  const result = item as Partial<CompletedExamResult>
  return typeof result.id === 'string' && typeof result.createdAt === 'string'
    && typeof result.correctCount === 'number' && typeof result.wrongCount === 'number'
    && typeof result.unansweredCount === 'number' && typeof result.totalQuestions === 'number'
    && typeof result.score === 'number'
}

function hasResponseValue(response: ThiHuongAnswer): boolean {
  if (response.kind === 'choice') return Boolean(response.value.trim())
  if (response.kind === 'sequence') return Object.values(response.values).some(value => value.trim())
  return Boolean(response.value.choiceId?.trim())
    || Object.values(response.value.values ?? {}).some(value => value.trim())
    || Object.values(response.value.text ?? {}).some(value => value.trim())
}

function toResult(attempt: ThiHuongCompletedAttempt): CompletedExamResult {
  return {
    id: attempt.id,
    createdAt: attempt.submittedAt,
    correctCount: attempt.correctCount,
    wrongCount: attempt.wrongCount,
    unansweredCount: attempt.unansweredCount,
    totalQuestions: attempt.totalQuestions,
    score: attempt.score,
  }
}

function statusesFromGrades(grades: ThiHuongGradeMap): Record<number, QuestionStatus> {
  return Object.fromEntries(Object.entries(grades).map(([question, grade]) => [
    Number(question), !grade.answered ? 'unanswered' : grade.isCorrect ? 'correct' : 'wrong',
  ])) as Record<number, QuestionStatus>
}

function statusesFromAnswers(answers: ThiHuongAnswerMap): Record<number, QuestionStatus> {
  return Object.fromEntries(Object.keys(answers).map(question => [Number(question), 'answered'])) as Record<number, QuestionStatus>
}

function isCompletedAttempt(value: unknown): value is ThiHuongCompletedAttempt {
  if (!value || typeof value !== 'object') return false
  const attempt = value as Partial<ThiHuongCompletedAttempt>
  return typeof attempt.id === 'string' && (attempt.status === 'SUBMITTED' || attempt.status === 'EXPIRED')
    && typeof attempt.startedAt === 'string' && typeof attempt.submittedAt === 'string'
    && typeof attempt.score === 'number' && Boolean(attempt.answers) && Boolean(attempt.grades)
}

export default function LocalExamHistoryProvider({
  children,
  enabled = true,
  attemptId,
  startedInitially = false,
  showHistory = enabled,
}: {
  children: ReactNode
  enabled?: boolean
  attemptId?: string
  startedInitially?: boolean
  showHistory?: boolean
}) {
  const [entries, setEntries] = useState<HistoryEntry[]>([])
  const [completedResults, setCompletedResults] = useState<CompletedExamResult[]>([])
  const [statusByQuestion, setStatusByQuestion] = useState<Record<number, QuestionStatus>>({})
  const [responsesByQuestion, setResponsesByQuestion] = useState<ThiHuongAnswerMap>({})
  const [examGrades, setExamGrades] = useState<ThiHuongGradeMap>({})
  const [examActive, setExamActive] = useState(false)
  const [reviewWrongOnly, setReviewWrongOnly] = useState(false)
  const [currentAttempt, setCurrentAttempt] = useState<ThiHuongLocalAttempt | null>(null)
  const [completedAttempt, setCompletedAttempt] = useState<ThiHuongCompletedAttempt | null>(null)
  const [attemptLoaded, setAttemptLoaded] = useState(!startedInitially)
  const [attemptLoadError, setAttemptLoadError] = useState<string | null>(null)
  const entriesRef = useRef<HistoryEntry[]>([])
  const resultsRef = useRef<CompletedExamResult[]>([])
  const responsesRef = useRef<ThiHuongAnswerMap>({})
  const currentAttemptRef = useRef<ThiHuongLocalAttempt | null>(null)
  const activeExamIdRef = useRef<string | null>(null)

  const saveResults = useCallback((nextResults: CompletedExamResult[]) => {
    resultsRef.current = nextResults
    setCompletedResults(nextResults)
    try { localStorage.setItem(RESULTS_STORAGE_KEY, JSON.stringify(nextResults)) } catch {}
  }, [])

  const applyCompletedAttempt = useCallback((attempt: ThiHuongCompletedAttempt) => {
    const result = toResult(attempt)
    setCompletedAttempt(attempt)
    setExamGrades(attempt.grades)
    setResponsesByQuestion(attempt.answers)
    responsesRef.current = attempt.answers
    setStatusByQuestion(statusesFromGrades(attempt.grades))
    setExamActive(false)
    setCurrentAttempt(null)
    currentAttemptRef.current = null
    activeExamIdRef.current = null
    removeLocalThiHuongAttempt(attempt.id)
    const nextResults = [result, ...resultsRef.current.filter(item => item.id !== result.id)].slice(0, RESULT_LIMIT)
    saveResults(nextResults)
  }, [saveResults])

  useEffect(() => {
    if (!enabled) return
    const savedEntries = readArray(STORAGE_KEY, isHistoryEntry).slice(0, HISTORY_LIMIT).map(item => ({
      ...item,
      correctAnswer: typeof item.correctAnswer === 'string' ? item.correctAnswer : '',
      response: typeof item.response === 'string' ? item.response : '',
    }))
    const savedResults = readArray(RESULTS_STORAGE_KEY, isCompletedResult).slice(0, RESULT_LIMIT)
    entriesRef.current = savedEntries
    resultsRef.current = savedResults
    setEntries(savedEntries)
    setCompletedResults(savedResults)
  }, [enabled])

  useEffect(() => {
    if (!showHistory) return
    let cancelled = false
    void fetch('/api/exams/trang-nguyen/thi-huong/attempts', { cache: 'no-store' })
      .then(async response => response.ok ? response.json() as Promise<{ attempts?: unknown[] }> : null)
      .then(payload => {
        if (cancelled || !Array.isArray(payload?.attempts)) return
        const serverResults = payload.attempts.filter(isCompletedAttempt).map(toResult)
        const merged = [...serverResults, ...resultsRef.current.filter(local => !serverResults.some(server => server.id === local.id))]
          .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt)).slice(0, RESULT_LIMIT)
        saveResults(merged)
      })
      .catch(() => undefined)
    return () => { cancelled = true }
  }, [saveResults, showHistory])

  useEffect(() => {
    if (!enabled || !startedInitially || !attemptId) {
      setAttemptLoaded(true)
      return
    }
    let cancelled = false
    setAttemptLoaded(false)
    setAttemptLoadError(null)

    const local = loadLocalThiHuongAttempt(attemptId)
    if (local && local.status === 'IN_PROGRESS') {
      currentAttemptRef.current = local
      activeExamIdRef.current = local.id
      responsesRef.current = local.answers
      setCurrentAttempt(local)
      setResponsesByQuestion(local.answers)
      setStatusByQuestion(statusesFromAnswers(local.answers))
      setExamActive(true)
      setAttemptLoaded(true)
      return
    }

    void fetch(`/api/exams/trang-nguyen/thi-huong/attempts/${attemptId}`, { cache: 'no-store' })
      .then(async response => {
        if (response.ok) {
          const payload = await response.json() as { attempt?: unknown }
          if (isCompletedAttempt(payload.attempt)) {
            if (!cancelled) applyCompletedAttempt(payload.attempt)
            return true
          }
        }
        return false
      })
      .then(found => {
        if (cancelled) return
        if (found) {
          setAttemptLoaded(true)
          return
        }
        if (local && local.status === 'SUBMITTING') {
          currentAttemptRef.current = local
          activeExamIdRef.current = local.id
          responsesRef.current = local.answers
          setCurrentAttempt(local)
          setResponsesByQuestion(local.answers)
          setStatusByQuestion(statusesFromAnswers(local.answers))
          setExamActive(true)
          setAttemptLoaded(true)
          return
        }
        setAttemptLoadError('Không tìm thấy lượt thi trên thiết bị này. Hãy bắt đầu một lượt mới.')
        setAttemptLoaded(true)
      })
      .catch(() => {
        if (cancelled) return
        if (local && local.status === 'SUBMITTING') {
          currentAttemptRef.current = local
          activeExamIdRef.current = local.id
          responsesRef.current = local.answers
          setCurrentAttempt(local)
          setResponsesByQuestion(local.answers)
          setStatusByQuestion(statusesFromAnswers(local.answers))
          setExamActive(true)
        } else {
          setAttemptLoadError('Chưa tải được lượt thi. Hãy thử tải lại trang.')
        }
        setAttemptLoaded(true)
      })

    return () => { cancelled = true }
  }, [applyCompletedAttempt, attemptId, enabled, startedInitially])

  const recordAttempt = useCallback((question: number, isCorrect: boolean, response: string, correctAnswer: string) => {
    if (!enabled) return
    const nextEntries = [{
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      question,
      isCorrect,
      response: response.slice(0, 180),
      correctAnswer: correctAnswer.slice(0, 180),
      createdAt: new Date().toISOString(),
    }, ...entriesRef.current].slice(0, HISTORY_LIMIT)
    entriesRef.current = nextEntries
    setEntries(nextEntries)
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(nextEntries)) } catch {}
  }, [enabled])

  const clearAttempt = useCallback((question: number) => {
    if (!activeExamIdRef.current) return
    const nextAnswers = { ...responsesRef.current }
    delete nextAnswers[question]
    responsesRef.current = nextAnswers
    setResponsesByQuestion(nextAnswers)
    setStatusByQuestion(current => {
      const next = { ...current }
      delete next[question]
      return next
    })
    const attempt = currentAttemptRef.current
    if (attempt) {
      const next = { ...attempt, answers: nextAnswers }
      currentAttemptRef.current = next
      setCurrentAttempt(next)
      saveLocalThiHuongAttempt(next)
    }
  }, [])

  const saveResponse = useCallback((question: number, response: ThiHuongAnswer) => {
    if (!activeExamIdRef.current) return
    const nextResponses = { ...responsesRef.current, [question]: response }
    if (!hasResponseValue(response)) delete nextResponses[question]
    responsesRef.current = nextResponses
    setResponsesByQuestion(nextResponses)
    setStatusByQuestion(current => {
      const next = { ...current }
      if (hasResponseValue(response)) next[question] = 'answered'
      else delete next[question]
      return next
    })
    const attempt = currentAttemptRef.current
    if (attempt) {
      const next = { ...attempt, answers: nextResponses }
      currentAttemptRef.current = next
      setCurrentAttempt(next)
      saveLocalThiHuongAttempt(next)
    }
  }, [])

  const beginExam = useCallback((id: string) => {
    if (!enabled) return createThiHuongAttempt(id)
    const attempt = createThiHuongAttempt(id)
    saveLocalThiHuongAttempt(attempt)
    currentAttemptRef.current = attempt
    activeExamIdRef.current = attempt.id
    responsesRef.current = {}
    setCurrentAttempt(attempt)
    setCompletedAttempt(null)
    setResponsesByQuestion({})
    setExamGrades({})
    setExamActive(true)
    setStatusByQuestion({})
    setReviewWrongOnly(false)
    setAttemptLoadError(null)
    return attempt
  }, [enabled])

  const completeExam = useCallback((attempt: ThiHuongCompletedAttempt) => {
    applyCompletedAttempt(attempt)
    return toResult(attempt)
  }, [applyCompletedAttempt])

  const setCurrentPage = useCallback((page: number) => {
    const attempt = currentAttemptRef.current
    if (!attempt) return
    const next = { ...attempt, currentPage: Math.max(1, Math.min(6, Math.floor(page))) }
    currentAttemptRef.current = next
    setCurrentAttempt(next)
    saveLocalThiHuongAttempt(next)
  }, [])

  const value: HistoryContextValue = {
    recordAttempt,
    clearAttempt,
    saveResponse,
    beginExam,
    completeExam,
    setCurrentPage,
    statusByQuestion,
    responsesByQuestion,
    examGrades,
    examActive,
    reviewWrongOnly,
    setReviewWrongOnly,
    currentAttempt,
    completedAttempt,
    attemptLoaded,
    attemptLoadError,
  }

  return <LocalExamHistoryContext.Provider value={value}>
    {children}
    {enabled && showHistory && <aside className={styles.historyPanel}>
      <details open>
        <summary>Kết quả các lượt thi · {completedResults.length} lượt</summary>
        {completedResults.length === 0
          ? <p>Chưa có kết quả thi nào được lưu trên tài khoản hoặc thiết bị này.</p>
          : <ol>{completedResults.map(result => <li key={result.id}>
            <Link href={EXAM_PATH + '/' + result.id}>
              <span><strong>{result.score}/{result.totalQuestions * 10} điểm</strong> · Đúng {result.correctCount} · Sai {result.wrongCount} · Chưa trả lời {result.unansweredCount}</span>
            </Link>
            <time dateTime={result.createdAt}>{new Date(result.createdAt).toLocaleString('vi-VN')}</time>
          </li>)}</ol>}
        {completedResults.length > 0 && <p>Tối đa {RESULT_LIMIT} lượt thi gần nhất được lưu trên trình duyệt.</p>}
      </details>
    </aside>}
    {enabled && showHistory && <aside className={styles.historyPanel}>
      <details>
        <summary>Lịch sử trả lời từng câu trên thiết bị này · {entries.length} lượt</summary>
        {entries.length === 0
          ? <p>Chưa có lượt trả lời nào được lưu.</p>
          : <ol>{entries.slice(0, 30).map(entry => <li key={entry.id}>
            <span><strong>Câu {entry.question}</strong> · {entry.isCorrect ? 'Đúng' : 'Sai'} · Đã chọn: {entry.response}{entry.correctAnswer ? ` · Đáp án: ${entry.correctAnswer}` : ''}</span>
            <time dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString('vi-VN')}</time>
          </li>)}</ol>}
        {entries.length > 30 && <p>Đang hiển thị 30 lượt gần nhất. Tối đa {HISTORY_LIMIT} lượt được giữ trên trình duyệt.</p>}
        <p>Dữ liệu lịch sử trả lời từng câu chỉ lưu trên thiết bị này.</p>
      </details>
    </aside>}
  </LocalExamHistoryContext.Provider>
}
