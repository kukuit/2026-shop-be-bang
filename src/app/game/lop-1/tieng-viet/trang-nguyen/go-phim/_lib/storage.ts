export const GO_PHIM_HISTORY_KEY = 'trang-nguyen-go-phim-history-v1'

export type TypingAttemptSummary = {
  id: string
  lessonId: number
  submittedAt: string
  correctCount: number
  totalQuestions: number
  score: number
  questionResults?: TypingQuestionResult[]
}

export type TypingQuestionResult = {
  id: number
  texts: [string, string, string]
  answers: [string, string, string]
  textCorrect: [boolean, boolean, boolean]
  isCorrect: boolean
}

export type WeakAreaSummary = { label: string; mistakes: number }

export function isTypingAttemptSummary(value: unknown): value is TypingAttemptSummary {
  if (!value || typeof value !== 'object') return false
  const item = value as Partial<TypingAttemptSummary>
  const validBase = typeof item.id === 'string'
    && Number.isInteger(item.lessonId) && Number(item.lessonId) >= 1 && Number(item.lessonId) <= 10
    && typeof item.submittedAt === 'string'
    && Number.isFinite(Date.parse(item.submittedAt))
    && Number.isInteger(item.correctCount) && Number(item.correctCount) >= 0 && Number(item.correctCount) <= 10
    && item.totalQuestions === 10
    && Number.isInteger(item.score) && Number(item.score) >= 0 && Number(item.score) <= 100
  if (!validBase || item.questionResults === undefined) return validBase
  return Array.isArray(item.questionResults) && item.questionResults.length === 10
    && item.questionResults.every((question, index) => Boolean(question)
      && question.id === index + 1
      && Array.isArray(question.texts) && question.texts.length === 3 && question.texts.every(text => typeof text === 'string')
      && Array.isArray(question.answers) && question.answers.length === 3 && question.answers.every(text => typeof text === 'string')
      && Array.isArray(question.textCorrect) && question.textCorrect.length === 3 && question.textCorrect.every(value => typeof value === 'boolean')
      && typeof question.isCorrect === 'boolean')
}

export function readTypingHistory(): TypingAttemptSummary[] {
  if (typeof window === 'undefined') return []
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(GO_PHIM_HISTORY_KEY) ?? '[]')
    return Array.isArray(parsed)
      ? parsed.filter(isTypingAttemptSummary).sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt))
      : []
  } catch {
    return []
  }
}

function removeSpaces(value: string) {
  return Array.from(value).filter(character => !/\s/.test(character)).join('')
}

function baseLetter(character: string) {
  return character.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, match => match === 'Đ' ? 'D' : 'd')
    .toLocaleLowerCase('vi-VN')
}

function specialVowelLabel(character: string) {
  const labels: Record<string, string> = {
    ă: 'Chữ ă', â: 'Chữ â', ê: 'Chữ ê', ô: 'Chữ ô', ơ: 'Chữ ơ', ư: 'Chữ ư', đ: 'Chữ đ',
  }
  return labels[character.toLocaleLowerCase('vi-VN')]
}

function letterMarks(character: string) {
  const decomposed = character.normalize('NFD')
  const parts = Array.from(decomposed)
  const marks = parts.slice(1)
  const toneMarks: Record<string, string> = {
    '\u0301': 'Dấu sắc',
    '\u0300': 'Dấu huyền',
    '\u0309': 'Dấu hỏi',
    '\u0303': 'Dấu ngã',
    '\u0323': 'Dấu nặng',
  }
  return {
    shape: marks.filter(mark => !toneMarks[mark]).join(''),
    tone: marks.map(mark => toneMarks[mark]).find(Boolean) ?? null,
  }
}

/** Categorizes a failed text so lesson history can show recurring skills to practice. */
export function getTypingErrorAreas(expected: string, typed: string): string[] {
  const expectedCharacters = Array.from(removeSpaces(expected))
  const typedCharacters = Array.from(removeSpaces(typed))
  const sameBase = expectedCharacters.length === typedCharacters.length
    && expectedCharacters.every((character, index) => baseLetter(character) === baseLetter(typedCharacters[index]))

  if (!sameBase) return ['Gõ sai chữ']

  const areas = new Set<string>()
  const expectedSpaces = Array.from(expected).filter(character => /\s/.test(character)).join('')
  const typedSpaces = Array.from(typed).filter(character => /\s/.test(character)).join('')
  if (expectedSpaces !== typedSpaces) areas.add('Dấu cách')
  if (expected.toLocaleLowerCase('vi-VN') === typed.toLocaleLowerCase('vi-VN') && expected !== typed) areas.add('Chữ hoa')

  expectedCharacters.forEach((expectedCharacter, index) => {
    const typedCharacter = typedCharacters[index]
    const expectedMarks = letterMarks(expectedCharacter)
    const typedMarks = letterMarks(typedCharacter)
    const expectedSpecial = specialVowelLabel(expectedCharacter)
    const typedSpecial = specialVowelLabel(typedCharacter)
    if (expectedMarks.shape !== typedMarks.shape || expectedSpecial !== typedSpecial) {
      const special = expectedSpecial ?? typedSpecial
      if (special) areas.add(special)
    }
    if (expectedMarks.tone !== typedMarks.tone) areas.add(expectedMarks.tone ?? 'Dấu ngang')
  })

  if (areas.size === 0) areas.add('Dấu câu')
  return Array.from(areas)
}

export function summarizeWeakAreas(attempts: TypingAttemptSummary[]): WeakAreaSummary[] {
  const counts = new Map<string, number>()
  for (const attempt of attempts) {
    for (const question of attempt.questionResults ?? []) {
      question.texts.forEach((expected, index) => {
        if (question.textCorrect[index]) return
        for (const area of getTypingErrorAreas(expected, question.answers[index])) {
          counts.set(area, (counts.get(area) ?? 0) + 1)
        }
      })
    }
  }
  return Array.from(counts, ([label, mistakes]) => ({ label, mistakes }))
    .sort((left, right) => right.mistakes - left.mistakes || left.label.localeCompare(right.label, 'vi'))
}

export function saveTypingAttempt(attempt: TypingAttemptSummary): boolean {
  if (typeof window === 'undefined') return false
  try {
    const history = readTypingHistory()
    const next = [attempt, ...history.filter(item => item.id !== attempt.id)].slice(0, 500)
    window.localStorage.setItem(GO_PHIM_HISTORY_KEY, JSON.stringify(next))
    return true
  } catch {
    return false
  }
}

export function compareTypingText(typed: string, expected: string) {
  // Keep spaces and letter case significant; normalize Unicode so Vietnamese IME input
  // in NFC or decomposed form compares consistently.
  return typed.normalize('NFC') === expected.normalize('NFC')
}
