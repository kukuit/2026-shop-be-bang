import { z } from 'zod'
import { EXAM_BLUEPRINT } from './config'
import type { ExamAnswer, ExamQuestion } from './types'

const text = z.string().min(1).max(1000)
const localPath = z.string().regex(/^\/(?!\/)[^?#]+\.(png|webp|jpg|mp3|wav)$/)
const image = z.object({ src: localPath, sourceWidth: z.number().positive(), sourceHeight: z.number().positive(), key: text, alt: text,
  frame: z.object({ x: z.number().nonnegative(), y: z.number().nonnegative(), width: z.number().positive(), height: z.number().positive() }) })
const base = z.object({ id: z.string().regex(/^q-\d+$/), fingerprint: text, unitId: z.number().int().min(1).max(8),
  vocabularyIds: z.array(text).max(3), vocabulary: z.array(z.object({ id: text, word: text, meaning: text, image, audio: localPath.optional() })).max(3),
  instruction: text, hint: text, points: z.literal(10), difficulty: z.enum(['easy', 'medium', 'hard']),
  skill: z.enum(['vocabulary', 'listening', 'spelling', 'sentences']), explanation: text })
const questionSchema = z.discriminatedUnion('type', [
  base.extend({ type: z.enum(['LOOK_CHOOSE_WORD', 'WORD_CHOOSE_IMAGE', 'LISTEN_CHOOSE_IMAGE', 'LISTEN_CHOOSE_WORD', 'MATCH_LETTER_CASE', 'COMPLETE_SENTENCE', 'SENTENCE_CHOOSE_IMAGE']),
    options: z.array(z.object({ id: text, text: text.optional(), images: z.array(image).min(1).max(2).optional() })).length(3),
    correctOptionId: text, text: text.optional(), images: z.array(image).max(2).optional(), letter: z.string().regex(/^[abcdeghi]$/).optional(),
    audio: z.object({ text, src: localPath.optional() }).optional() }),
  base.extend({ type: z.enum(['FILL_FIRST_LETTER', 'FILL_MISSING_LETTER']), image, word: text, missingIndex: z.number().int().nonnegative(), correctLetter: z.string().regex(/^[abcdeghi]$/) }),
  base.extend({ type: z.literal('TRUE_FALSE'), image, text, correctValue: z.boolean() }),
  base.extend({ type: z.literal('MATCH_WORD_IMAGE'), words: z.array(z.object({ id: text, text, vocabularyId: text })).length(3),
    targets: z.array(z.object({ id: text, image, vocabularyId: text })).length(3), correctPairs: z.record(text, text) }),
  base.extend({ type: z.literal('ARRANGE_LETTERS'), image, tiles: z.array(z.object({ id: text, letter: z.string().regex(/^[a-z]$/) })).min(2).max(20), correctWord: text }),
])

export function validateQuestion(value: unknown): value is ExamQuestion {
  const parsed = questionSchema.safeParse(value)
  if (!parsed.success) return false
  const q = parsed.data
  if (new Set(q.vocabularyIds).size !== q.vocabularyIds.length || q.vocabulary.length !== q.vocabularyIds.length
    || q.vocabulary.some(v => !q.vocabularyIds.includes(v.id))) return false
  if ('options' in q) {
    if (new Set(q.options.map(o => o.id)).size !== 3 || !q.options.some(o => o.id === q.correctOptionId)
      || q.options.some(o => Boolean(o.text) === Boolean(o.images))) return false
    if ((q.type === 'LISTEN_CHOOSE_IMAGE' || q.type === 'LISTEN_CHOOSE_WORD') && (!q.audio || q.text || q.images)) return false
    if (q.type === 'MATCH_LETTER_CASE' && (!q.letter || q.vocabulary.length > 0)) return false
  }
  if ('missingIndex' in q && (q.missingIndex >= q.word.length || q.word[q.missingIndex].toLowerCase() !== q.correctLetter
    || (q.type === 'FILL_FIRST_LETTER' ? q.missingIndex !== 0 : q.missingIndex === 0))) return false
  if (q.type === 'MATCH_WORD_IMAGE') {
    if (new Set(q.words.map(w => w.id)).size !== 3 || new Set(q.targets.map(t => t.id)).size !== 3
      || new Set(Object.values(q.correctPairs)).size !== 3 || Object.keys(q.correctPairs).length !== 3
      || q.words.some(w => !q.targets.some(t => t.id === q.correctPairs[w.id] && t.vocabularyId === w.vocabularyId))) return false
  }
  if (q.type === 'ARRANGE_LETTERS' && (new Set(q.tiles.map(t => t.id)).size !== q.tiles.length
    || q.tiles.map(t => t.letter).sort().join('') !== q.correctWord.toLowerCase().split('').sort().join('')
    || q.tiles.map(t => t.letter).join('') === q.correctWord.toLowerCase())) return false
  return true
}

export function validateExam(value: unknown): value is ExamQuestion[] {
  if (!Array.isArray(value) || value.length !== 30 || !value.every(validateQuestion)) return false
  const questions: ExamQuestion[] = value
  if (new Set(questions.map(q => q.id)).size !== 30 || new Set(questions.map(q => q.fingerprint)).size !== 30) return false
  for (const [type, count] of Object.entries(EXAM_BLUEPRINT.questionDistribution)) if (questions.filter(q => q.type === type).length !== count) return false
  if (EXAM_BLUEPRINT.units.some(id => ![3, 4].includes(questions.filter(q => q.unitId === id).length))) return false
  const usage = new Map<string, number>(), pairs = new Set<string>()
  for (const q of questions) for (const id of q.vocabularyIds) {
    const key = `${q.type}:${id}`
    if (pairs.has(key)) return false
    pairs.add(key)
    usage.set(id, (usage.get(id) ?? 0) + 1)
    if (usage.get(id)! > 2) return false
  }
  return true
}

export function validAnswer(q: ExamQuestion, value: unknown): value is ExamAnswer {
  if (!value || typeof value !== 'object' || !('kind' in value)) return false
  const a = value as Record<string, unknown>
  if ('options' in q) return a.kind === 'choice' && typeof a.optionId === 'string' && q.options.some(o => o.id === a.optionId)
  if ('missingIndex' in q) return a.kind === 'fill' && typeof a.value === 'string' && /^[a-zA-Z\s]{0,4}$/.test(a.value)
  if (q.type === 'TRUE_FALSE') return a.kind === 'boolean' && typeof a.value === 'boolean'
  if (q.type === 'ARRANGE_LETTERS') return a.kind === 'arrange' && Array.isArray(a.tileIds)
    && new Set(a.tileIds).size === a.tileIds.length && a.tileIds.every(id => typeof id === 'string' && q.tiles.some(t => t.id === id))
  if (q.type === 'MATCH_WORD_IMAGE') {
    if (a.kind !== 'matching' || !a.pairs || typeof a.pairs !== 'object' || Array.isArray(a.pairs)) return false
    const entries = Object.entries(a.pairs)
    return new Set(entries.map(([, imageId]) => imageId)).size === entries.length
      && entries.every(([wordId, imageId]) => q.words.some(w => w.id === wordId) && q.targets.some(t => t.id === imageId))
  }
  return false
}
