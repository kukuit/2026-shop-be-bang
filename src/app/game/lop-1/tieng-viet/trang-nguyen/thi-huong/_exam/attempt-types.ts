export type ThiHuongAnswer =
  | { kind: 'choice'; value: string }
  | { kind: 'sequence'; values: Record<string, string> }
  | { kind: 'structured'; value: { choiceId?: string; values?: Record<string, string>; text?: Record<string, string> } }

export type ThiHuongQuestionGrade = {
  answered: boolean
  isCorrect: boolean
  correctText: string
  correctOptionId?: string
  correctValue?: string
  correctOrder?: Record<string, number>
}

export type ThiHuongGradeMap = Record<number, ThiHuongQuestionGrade>
export type ThiHuongAnswerMap = Record<number, ThiHuongAnswer>

export const THI_HUONG_ATTEMPT_VERSION = 1 as const
export const THI_HUONG_EXAM_KEY = 'trang-nguyen-tieng-viet-lop-1-thi-huong' as const

export type ThiHuongLocalAttempt = {
  id: string
  version: typeof THI_HUONG_ATTEMPT_VERSION
  status: 'IN_PROGRESS' | 'SUBMITTING'
  examKey: typeof THI_HUONG_EXAM_KEY
  startedAt: string
  durationSeconds: number
  currentPage: number
  answers: ThiHuongAnswerMap
}

export type ThiHuongCompletedAttempt = {
  id: string
  status: 'SUBMITTED' | 'EXPIRED'
  examKey: typeof THI_HUONG_EXAM_KEY
  startedAt: string
  submittedAt: string
  durationSeconds: number
  elapsedSeconds: number
  totalQuestions: number
  score: number
  correctCount: number
  wrongCount: number
  unansweredCount: number
  answers: ThiHuongAnswerMap
  grades: ThiHuongGradeMap
}
