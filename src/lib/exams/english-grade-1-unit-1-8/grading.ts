import { EXAM_BLUEPRINT, SKILL_LABELS, TYPE_LABELS } from './config'
import { UNITS } from './data'
import type { ExamAnswer, ExamAttempt, ExamQuestion, ExamResult, Statistic } from './types'

const normalize = (value: string) => value.trim().toLowerCase()
export function hasAnswer(answer?: ExamAnswer): boolean {
  if (!answer) return false
  switch (answer.kind) {
    case 'choice': return answer.optionId.length > 0
    case 'fill': return answer.value.trim().length > 0
    case 'boolean': return true
    case 'matching': return Object.keys(answer.pairs).length > 0
    case 'arrange': return answer.tileIds.length > 0
  }
}
export function isComplete(q: ExamQuestion, answer?: ExamAnswer): boolean {
  if (!hasAnswer(answer) || !answer) return false
  if (q.type === 'MATCH_WORD_IMAGE') return answer.kind === 'matching' && q.words.every(w => Boolean(answer.pairs[w.id]))
  if (q.type === 'ARRANGE_LETTERS') return answer.kind === 'arrange' && answer.tileIds.length === q.tiles.length
  return true
}
export function isCorrect(q: ExamQuestion, answer?: ExamAnswer): boolean {
  if (!answer) return false
  switch (q.type) {
    case 'FILL_FIRST_LETTER': case 'FILL_MISSING_LETTER': return answer.kind === 'fill' && normalize(answer.value) === q.correctLetter
    case 'TRUE_FALSE': return answer.kind === 'boolean' && answer.value === q.correctValue
    case 'MATCH_WORD_IMAGE': return answer.kind === 'matching' && Object.entries(q.correctPairs).every(([word, image]) => answer.pairs[word] === image)
    case 'ARRANGE_LETTERS': return answer.kind === 'arrange' && new Set(answer.tileIds).size === q.tiles.length
      && answer.tileIds.length === q.tiles.length
      && normalize(answer.tileIds.map(id => q.tiles.find(t => t.id === id)?.letter ?? '').join('')) === normalize(q.correctWord)
    default: return answer.kind === 'choice' && answer.optionId === q.correctOptionId
  }
}
export function answerText(q: ExamQuestion, answer?: ExamAnswer): string {
  if (!answer || !hasAnswer(answer)) return 'Chưa trả lời'
  switch (answer.kind) {
    case 'choice': {
      if (!('options' in q)) return '—'
      const option = q.options.find(o => o.id === answer.optionId)
      return option?.text ?? `Hình ${q.options.findIndex(o => o.id === answer.optionId) + 1}`
    }
    case 'boolean': return answer.value ? '✓ Đúng' : '✕ Sai'
    case 'fill': return answer.value
    case 'matching': return q.type === 'MATCH_WORD_IMAGE' ? q.words.map(w => {
      const target = q.targets.find(t => t.id === answer.pairs[w.id])
      return `${w.text} → ${target ? `hình ${q.targets.indexOf(target) + 1}` : 'chưa nối'}`
    }).join('; ') : '—'
    case 'arrange': return q.type === 'ARRANGE_LETTERS' ? answer.tileIds.map(id => q.tiles.find(t => t.id === id)?.letter ?? '').join('') : '—'
  }
}
export function correctAnswerText(q: ExamQuestion): string {
  switch (q.type) {
    case 'FILL_FIRST_LETTER': case 'FILL_MISSING_LETTER': return `${q.correctLetter} → ${q.word}`
    case 'TRUE_FALSE': return q.correctValue ? '✓ Đúng' : '✕ Sai'
    case 'MATCH_WORD_IMAGE': return q.words.map(w => `${w.text} → hình ${q.targets.findIndex(t => t.id === q.correctPairs[w.id]) + 1}`).join('; ')
    case 'ARRANGE_LETTERS': return q.correctWord
    default: {
      const option = q.options.find(o => o.id === q.correctOptionId)!
      return option.text ?? `Hình ${q.options.indexOf(option) + 1}: ${q.vocabulary.map(v => v.word).join(' and ')}`
    }
  }
}
export function gradeExam(attempt: ExamAttempt, submittedAt: number): ExamResult {
  const grades = attempt.questions.map(q => {
    const answer = attempt.answers[q.id], correct = isCorrect(q, answer)
    return { questionId: q.id, answered: hasAnswer(answer), complete: isComplete(q, answer), correct, points: correct ? 10 : 0 }
  })
  const statistics = (groups: { id: string; label: string; matches: (q: ExamQuestion) => boolean }[]): Statistic[] => groups.map(group => {
    const questions = attempt.questions.filter(group.matches)
    const correct = questions.filter(q => grades.find(g => g.questionId === q.id)!.correct).length
    return { id: group.id, label: group.label, total: questions.length, correct, accuracy: questions.length ? Math.round(correct / questions.length * 100) : 0 }
  })
  const weak = new Map<string, ExamResult['weakVocabulary'][number]>(), letters = new Map<string, number>()
  for (const q of attempt.questions) {
    const answer = attempt.answers[q.id]
    if (isCorrect(q, answer)) continue
    if (q.type === 'MATCH_LETTER_CASE') { letters.set(q.letter!, (letters.get(q.letter!) ?? 0) + 1); continue }
    const ids = q.type === 'MATCH_WORD_IMAGE'
      ? q.words.filter(w => answer?.kind !== 'matching' || answer.pairs[w.id] !== q.correctPairs[w.id]).map(w => w.vocabularyId)
      : q.vocabularyIds
    for (const id of ids) {
      const v = q.vocabulary.find(v => v.id === id)!
      const previous = weak.get(id) ?? { vocabulary: v, unitIds: [], mistakes: 0 }
      if (!previous.unitIds.includes(q.unitId)) previous.unitIds.push(q.unitId)
      previous.mistakes += 1
      weak.set(id, previous)
    }
  }
  const correctCount = grades.filter(g => g.correct).length, unansweredCount = grades.filter(g => !g.answered).length
  return {
    id: attempt.attemptId, attemptId: attempt.attemptId, userId: attempt.userId, blueprintId: attempt.blueprintId,
    examId: attempt.examId, generatorVersion: attempt.generatorVersion, seed: attempt.seed, grade: 1, subject: 'english',
    unitIds: [...EXAM_BLUEPRINT.units], score: correctCount * 10, maxScore: 300, correctCount,
    wrongCount: 30 - correctCount - unansweredCount, unansweredCount, accuracy: Math.round(correctCount / 30 * 100),
    durationSeconds: Math.max(0, Math.floor((Math.min(submittedAt, attempt.expiresAt) - attempt.startedAt) / 1000)),
    unitStatistics: statistics(UNITS.map(u => ({ id: String(u.id), label: `Unit ${u.id}`, matches: q => q.unitId === u.id }))),
    skillStatistics: statistics(Object.entries(SKILL_LABELS).map(([id, label]) => ({ id, label, matches: q => q.skill === id }))),
    typeStatistics: statistics(Object.entries(TYPE_LABELS).map(([id, label]) => ({ id, label, matches: q => q.type === id }))),
    weakVocabularyIds: Array.from(weak.keys()), weakVocabulary: Array.from(weak.values()).sort((a, b) => b.mistakes - a.mistakes),
    weakLetters: Array.from(letters).map(([letter, mistakes]) => ({ letter, mistakes })), grades, startedAt: attempt.startedAt, submittedAt,
  }
}
