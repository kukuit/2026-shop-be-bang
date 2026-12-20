import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/auth/current-user'
import { rejectCrossSiteMutation } from '@/lib/auth/request-security'
import { saveSubmittedThiHuongAttempt } from '@/lib/trangNguyenExam'
import {
  getThiHuongQuestionSeed,
} from '@/app/game/lop-1/tieng-viet/trang-nguyen/thi-huong/_exam/generate-exam'
import { THI_HUONG_DURATION_SECONDS, THI_HUONG_QUESTION_COUNT } from '@/app/game/lop-1/tieng-viet/trang-nguyen/thi-huong/_exam/constants'
import { THI_HUONG_ATTEMPT_VERSION, THI_HUONG_EXAM_KEY, type ThiHuongAnswerMap } from '@/app/game/lop-1/tieng-viet/trang-nguyen/thi-huong/_exam/attempt-types'
import { gradeThiHuongExam } from '@/app/game/lop-1/tieng-viet/trang-nguyen/thi-huong/_lib/grade-exam'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const textMapSchema = z.record(z.string().max(80), z.string().max(180)).refine(value => Object.keys(value).length <= 8)
const answerSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('choice'), value: z.string().max(120) }).strict(),
  z.object({ kind: z.literal('sequence'), values: textMapSchema }).strict(),
  z.object({
    kind: z.literal('structured'),
    value: z.object({
      choiceId: z.string().max(120).optional(),
      values: textMapSchema.optional(),
      text: z.record(z.string().max(80), z.string().max(180)).refine(value => Object.keys(value).length <= 8).optional(),
    }).strict(),
  }).strict(),
])

const answersSchema = z.record(z.string().regex(/^(?:[1-9]|[12]\d|30)$/), answerSchema)
const payloadSchema = z.object({
  attemptId: z.string().uuid(),
  version: z.literal(THI_HUONG_ATTEMPT_VERSION),
  status: z.enum(['IN_PROGRESS', 'SUBMITTING']),
  examKey: z.literal(THI_HUONG_EXAM_KEY),
  startedAt: z.string().datetime(),
  durationSeconds: z.literal(THI_HUONG_DURATION_SECONDS),
  currentPage: z.number().int().min(1).max(6),
  answers: answersSchema,
}).strict()

export async function POST(request: Request) {
  const rejected = rejectCrossSiteMutation(request)
  if (rejected) return rejected
  const parsed = payloadSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ message: 'Dữ liệu nộp bài không hợp lệ.' }, { status: 400 })

  const payload = parsed.data
  const startedAtMs = Date.parse(payload.startedAt)
  if (!Number.isFinite(startedAtMs) || startedAtMs > Date.now()) {
    return NextResponse.json({ message: 'Phiên thi không hợp lệ.' }, { status: 400 })
  }

  const answers = Object.fromEntries(Object.entries(payload.answers).map(([number, answer]) => [Number(number), answer])) as ThiHuongAnswerMap
  const seeds = Object.fromEntries(Array.from({ length: THI_HUONG_QUESTION_COUNT }, (_, index) => {
    const number = index + 1
    return [number, getThiHuongQuestionSeed(payload.attemptId, number)]
  }))
  const grades = gradeThiHuongExam(seeds, answers)
  const correctCount = Object.values(grades).filter(grade => grade.isCorrect).length
  const answeredCount = Object.values(grades).filter(grade => grade.answered).length
  const wrongCount = answeredCount - correctCount
  const submittedAt = new Date().toISOString()
  const attempt = {
    id: payload.attemptId,
    status: 'SUBMITTED' as const,
    examKey: THI_HUONG_EXAM_KEY,
    startedAt: payload.startedAt,
    submittedAt,
    durationSeconds: THI_HUONG_DURATION_SECONDS,
    elapsedSeconds: Math.max(0, Math.min(THI_HUONG_DURATION_SECONDS, Math.floor((Date.now() - startedAtMs) / 1000))),
    totalQuestions: THI_HUONG_QUESTION_COUNT,
    score: correctCount * 10,
    correctCount,
    wrongCount,
    unansweredCount: THI_HUONG_QUESTION_COUNT - answeredCount,
    answers,
    grades,
  }

  try {
    const user = await getCurrentUser()
    const saved = await saveSubmittedThiHuongAttempt(attempt, user?.id ?? null)
    return NextResponse.json({ attempt: saved }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    console.error('[ThiHuongExam] Could not persist submitted attempt', error)
    return NextResponse.json({ message: 'Chưa thể lưu kết quả. Bài làm vẫn còn trên thiết bị, hãy thử nộp lại.' }, { status: 500 })
  }
}
