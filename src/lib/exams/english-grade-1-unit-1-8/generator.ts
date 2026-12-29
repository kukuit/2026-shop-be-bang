import { createRandom, type Random } from '../math-grade-1/random'
import { snapshotVocabulary, getVocabularyImage } from './assets'
import { EXAM_BLUEPRINT } from './config'
import { SENTENCE_PATTERNS, UNITS, VOCABULARY_BY_ID } from './data'
import type { ExamQuestion, Option, QuestionType, Skill } from './types'

const instructions: Record<QuestionType, [string, string, Skill]> = {
  LOOK_CHOOSE_WORD: ['Look and choose.', 'Nhìn hình và chọn từ đúng.', 'vocabulary'],
  WORD_CHOOSE_IMAGE: ['Read and choose.', 'Đọc từ và chọn hình đúng.', 'vocabulary'],
  LISTEN_CHOOSE_IMAGE: ['Listen and choose.', 'Bấm loa, nghe và chọn hình.', 'listening'],
  LISTEN_CHOOSE_WORD: ['Listen and choose the word.', 'Bấm loa, nghe và chọn từ.', 'listening'],
  FILL_FIRST_LETTER: ['Look and write.', 'Điền chữ cái đầu còn thiếu.', 'spelling'],
  FILL_MISSING_LETTER: ['Look and write.', 'Điền chữ cái còn thiếu.', 'spelling'],
  MATCH_LETTER_CASE: ['Choose the correct letter.', 'Chọn chữ hoa hoặc chữ thường tương ứng.', 'spelling'],
  TRUE_FALSE: ['Read and tick or cross.', 'Từ có đúng với hình không?', 'vocabulary'],
  MATCH_WORD_IMAGE: ['Look and match.', 'Chọn từ rồi chọn hình để nối. Có thể kéo thả từ vào hình.', 'vocabulary'],
  COMPLETE_SENTENCE: ['Look and complete.', 'Nhìn hình và chọn từ hoàn thành câu.', 'sentences'],
  SENTENCE_CHOOSE_IMAGE: ['Read and choose.', 'Đọc câu và chọn hình đúng.', 'sentences'],
  ARRANGE_LETTERS: ['Look and arrange.', 'Chọn hoặc kéo chữ vào ô trống. Bấm chữ đã chọn để bỏ.', 'spelling'],
}
type Candidate = { unitId: number; ids: string[]; sentence?: string; patternWords?: string[]; caseUpper?: boolean }

function candidates(type: QuestionType): Candidate[] {
  const out: Candidate[] = []
  for (const unit of UNITS) {
    if (type === 'MATCH_LETTER_CASE') {
      out.push({ unitId: unit.id, ids: [], caseUpper: true }, { unitId: unit.id, ids: [], caseUpper: false })
    } else if (type === 'COMPLETE_SENTENCE' || type === 'SENTENCE_CHOOSE_IMAGE') {
      for (const pattern of SENTENCE_PATTERNS.filter(p => p.unitId === unit.id && p.imageSupported)) {
        // Combinations are tested by sentence-image questions, not ambiguous two-blank fills.
        for (const word of pattern.words.filter(w => type !== 'COMPLETE_SENTENCE' || !w.includes('+'))) {
          out.push({ unitId: unit.id, ids: word.split('+'), sentence: pattern.template,
            patternWords: pattern.words })
        }
      }
    } else if (type === 'MATCH_WORD_IMAGE') {
      for (let omitted = 0; omitted < unit.words.length; omitted++) out.push({ unitId: unit.id, ids: unit.words.filter((_, i) => i !== omitted) })
    } else {
      for (const id of unit.words) {
        const mapping = VOCABULARY_BY_ID[id].units.find(u => u.unitId === unit.id)!
        if (type === 'FILL_FIRST_LETTER' && mapping.targetLetterIndex !== 0) continue
        if (type === 'FILL_MISSING_LETTER' && mapping.targetLetterIndex === 0) continue
        out.push({ unitId: unit.id, ids: [id] })
      }
    }
  }
  return out
}

function makeQuestion(type: QuestionType, c: Candidate, random: Random, ordinal: number): ExamQuestion {
  const unit = UNITS[c.unitId - 1], vocabulary = c.ids.map(snapshotVocabulary), v = vocabulary[0]
  const [instruction, hint, skill] = instructions[type]
  const key = `${type}:${c.unitId}:${c.ids.join('+')}:${c.caseUpper ?? ''}`
  const base = { id: `q-${ordinal}`, fingerprint: key, type, unitId: c.unitId, vocabularyIds: c.ids, vocabulary,
    instruction, hint, skill, points: 10 as const, difficulty: 'easy' as const,
    explanation: v ? `${v.word}: ${v.meaning}.` : `Chữ ${unit.letter.toUpperCase()} và ${unit.letter} là một cặp chữ hoa, chữ thường.` }
  const distractors = random.shuffle(unit.words.filter(id => !c.ids.includes(id))).slice(0, 2)
  const wordOptions = (ids: string[]): Option[] => random.shuffle(ids).map(id => ({ id: `option-${id}`, text: snapshotVocabulary(id).word }))
  const imageOptions = (groups: string[]): Option[] => random.shuffle(groups).map(group => ({ id: `option-${group}`, images: group.split('+').map(getVocabularyImage) }))
  switch (type) {
    case 'MATCH_LETTER_CASE': {
      const letter = c.caseUpper ? unit.letter.toUpperCase() : unit.letter
      const correct = c.caseUpper ? unit.letter : unit.letter.toUpperCase()
      const wrong = random.shuffle(UNITS.filter(u => u.id !== unit.id)).slice(0, 2).map(u => c.caseUpper ? u.letter : u.letter.toUpperCase())
      return { ...base, type, letter: unit.letter, text: `${letter} → ?`,
        options: random.shuffle([correct, ...wrong]).map(text => ({ id: `letter-${text}`, text })), correctOptionId: `letter-${correct}` }
    }
    case 'FILL_FIRST_LETTER': case 'FILL_MISSING_LETTER': {
      const mapping = VOCABULARY_BY_ID[v.id].units.find(u => u.unitId === c.unitId)!
      return { ...base, type, image: v.image, word: v.word, missingIndex: mapping.targetLetterIndex, correctLetter: mapping.targetLetter }
    }
    case 'TRUE_FALSE': {
      const correctValue = ordinal % 2 === 0
      const text = correctValue ? v.word : snapshotVocabulary(random.pick(distractors)).word
      return { ...base, type, image: v.image, text, correctValue,
        fingerprint: `${key}:${text}`, explanation: `${v.word}: ${v.meaning}. “${text}” ${correctValue ? 'đúng' : 'không đúng'} với hình.` }
    }
    case 'MATCH_WORD_IMAGE': {
      const words = random.shuffle(vocabulary).map(word => ({ id: `word-${word.id}`, text: word.word, vocabularyId: word.id }))
      const targets = random.shuffle(vocabulary).map(word => ({ id: `image-${word.id}`, image: word.image, vocabularyId: word.id }))
      return { ...base, type, words, targets, correctPairs: Object.fromEntries(vocabulary.map(word => [`word-${word.id}`, `image-${word.id}`])),
        explanation: vocabulary.map(word => `${word.word}: ${word.meaning}`).join('; ') + '.' }
    }
    case 'ARRANGE_LETTERS': {
      const original = Array.from(v.word.toLowerCase()).map((letter, i) => ({ id: `tile-${i}`, letter }))
      let tiles = random.shuffle(original)
      if (tiles.map(t => t.letter).join('') === v.word.toLowerCase()) {
        const i = tiles.findIndex(t => t.letter !== tiles[0].letter)
        ;[tiles[0], tiles[i]] = [tiles[i], tiles[0]]
      }
      return { ...base, type, image: v.image, tiles, correctWord: v.word }
    }
    case 'COMPLETE_SENTENCE': case 'SENTENCE_CHOOSE_IMAGE': {
      const word = vocabulary.map(w => w.word).join(' and ')
      const sentence = c.sentence!.replace('{word}', word)
      const wrong = random.shuffle(c.patternWords!.filter(w => w !== c.ids.join('+'))).slice(0, 2)
      return { ...base, type, fingerprint: `${key}:${sentence}`, text: type === 'COMPLETE_SENTENCE' ? c.sentence!.replace('{word}', '______') : sentence,
        images: type === 'COMPLETE_SENTENCE' ? vocabulary.map(w => w.image) : undefined,
        options: type === 'COMPLETE_SENTENCE' ? wordOptions([v.id, ...wrong]) : imageOptions([c.ids.join('+'), ...wrong]),
        correctOptionId: `option-${c.ids.join('+')}`, explanation: `${sentence} (${vocabulary.map(w => w.meaning).join(' và ')}).` }
    }
    default: {
      const listening = type === 'LISTEN_CHOOSE_IMAGE' || type === 'LISTEN_CHOOSE_WORD'
      const imageAnswers = type === 'WORD_CHOOSE_IMAGE' || type === 'LISTEN_CHOOSE_IMAGE'
      return { ...base, type, text: type === 'WORD_CHOOSE_IMAGE' ? v.word : undefined,
        images: type === 'LOOK_CHOOSE_WORD' ? [v.image] : undefined,
        audio: listening ? { text: v.word, src: v.audio } : undefined,
        options: imageAnswers ? imageOptions([v.id, ...distractors]) : wordOptions([v.id, ...distractors]), correctOptionId: `option-${v.id}` }
    }
  }
}

export function examFingerprint(questions: ExamQuestion[]): string {
  return questions.map(q => q.fingerprint).sort().join('|')
}

export function generateExam(seed: string, previousFingerprint?: string): ExamQuestion[] {
  const random = createRandom(seed)
  const distribution = EXAM_BLUEPRINT.questionDistribution
  // Restrictive types go first; a bounded restart handles quota/vocabulary collisions.
  const order: QuestionType[] = ['MATCH_WORD_IMAGE', 'FILL_MISSING_LETTER', 'COMPLETE_SENTENCE', 'SENTENCE_CHOOSE_IMAGE',
    'FILL_FIRST_LETTER', 'MATCH_LETTER_CASE', 'TRUE_FALSE', 'ARRANGE_LETTERS', 'LOOK_CHOOSE_WORD',
    'WORD_CHOOSE_IMAGE', 'LISTEN_CHOOSE_IMAGE', 'LISTEN_CHOOSE_WORD']
  const pools = Object.fromEntries(order.map(type => [type, candidates(type)])) as Record<QuestionType, Candidate[]>
  for (let retry = 0; retry < 200; retry++) {
    const fourUnits = new Set(random.shuffle(UNITS).slice(0, 6).map(u => u.id))
    const remaining = new Map<number, number>(UNITS.map(u => [u.id, fourUnits.has(u.id) ? 4 : 3]))
    const usage = new Map<string, number>(), used = new Set<string>(), questions: ExamQuestion[] = []
    let failed = false
    for (const type of order) {
      for (let slot = 0; slot < distribution[type]; slot++) {
        const eligible = random.shuffle(pools[type]).filter(c => (remaining.get(c.unitId) ?? 0) > 0
          && c.ids.every(id => (usage.get(id) ?? 0) < 2)
          && (c.ids.length ? c.ids.every(id => !used.has(`${type}:${id}`)) : !used.has(`${type}:${c.unitId}`)))
        if (!eligible.length) { failed = true; break }
        // Prefer units with more unfilled places, with random ties.
        eligible.sort((a, b) => remaining.get(b.unitId)! - remaining.get(a.unitId)!)
        const c = random.pick(eligible.slice(0, Math.min(4, eligible.length)))
        const q = makeQuestion(type, c, random, type === 'TRUE_FALSE' ? slot : questions.length)
        q.id = `q-${questions.length}`
        questions.push(q)
        remaining.set(c.unitId, remaining.get(c.unitId)! - 1)
        c.ids.forEach(id => usage.set(id, (usage.get(id) ?? 0) + 1))
        if (c.ids.length) c.ids.forEach(id => used.add(`${type}:${id}`))
        else used.add(`${type}:${c.unitId}`)
      }
      if (failed) break
    }
    if (failed || questions.length !== 30 || examFingerprint(questions) === previousFingerprint) continue
    for (let ordering = 0; ordering < 100; ordering++) {
      const shuffled = random.shuffle(questions)
      if (shuffled.every((q, i) => i < 2 || !((q.type === shuffled[i - 1].type && q.type === shuffled[i - 2].type)
        || (q.unitId === shuffled[i - 1].unitId && q.unitId === shuffled[i - 2].unitId)))) return shuffled
    }
  }
  throw new Error('Chưa tạo được đề đủ 30 câu theo ma trận. Bé hãy bấm tạo đề lại nhé.')
}
