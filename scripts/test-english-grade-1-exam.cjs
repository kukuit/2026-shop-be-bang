const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const load = require('./lib/load-project-ts.cjs')()
const root = 'src/lib/exams/english-grade-1-unit-1-8/'
const { generateExam, examFingerprint } = load(root + 'generator.ts')
const { EXAM_BLUEPRINT, EXAM_ID, GENERATOR_VERSION } = load(root + 'config.ts')
const { VOCABULARY, VOCABULARY_BY_ID, UNITS, SENTENCE_PATTERNS } = load(root + 'data.ts')
const { validateExam, validateQuestion, validAnswer } = load(root + 'validation.ts')
const { gradeExam, isCorrect, isComplete } = load(root + 'grading.ts')
const { getVocabularyImage, getVocabularyAudio } = load(root + 'assets.ts')
const store = load(root + 'storage.ts')
const files = new Set(), distinct = new Set(), allocations = new Set(), coverage = new Set()

assert.equal(VOCABULARY.length, 31)
assert.equal(VOCABULARY.reduce((sum, v) => sum + v.units.length, 0), 32)
assert.equal(VOCABULARY.filter(v => v.id === 'desk').length, 1)
assert.deepEqual(VOCABULARY_BY_ID.desk.units.map(u => u.targetLetterIndex), [0, 1])
assert.equal(VOCABULARY_BY_ID.chicken.units[0].targetLetterIndex, 2)

function imageCheck(image) {
  assert.ok(image.frame.x >= 0 && image.frame.y >= 0)
  assert.ok(image.frame.x + image.frame.width <= image.sourceWidth + 0.01)
  assert.ok(image.frame.y + image.frame.height <= image.sourceHeight + 0.01)
  files.add(image.src)
}
for (const v of VOCABULARY) {
  imageCheck(getVocabularyImage(v.id)); files.add(getVocabularyAudio(v.id))
  for (const u of v.units) assert.equal(v.word[u.targetLetterIndex].toLowerCase(), u.targetLetter)
}

// Independent answers derive from stimulus snapshots/mappings, not cached correct fields.
function solution(q) {
  const v = q.vocabulary[0]
  switch (q.type) {
    case 'MATCH_LETTER_CASE': {
      const letter = q.text.split(' ')[0]
      const opposite = letter === letter.toUpperCase() ? letter.toLowerCase() : letter.toUpperCase()
      return { kind: 'choice', optionId: q.options.find(o => o.text === opposite).id }
    }
    case 'FILL_FIRST_LETTER': case 'FILL_MISSING_LETTER':
      return { kind: 'fill', value: VOCABULARY_BY_ID[v.id].units.find(u => u.unitId === q.unitId).targetLetter.toUpperCase() }
    case 'TRUE_FALSE': return { kind: 'boolean', value: q.text === v.word }
    case 'MATCH_WORD_IMAGE': return { kind: 'matching', pairs: Object.fromEntries(q.words.map(w => [w.id, q.targets.find(t => t.vocabularyId === w.vocabularyId).id])) }
    case 'ARRANGE_LETTERS': {
      const available = [...q.tiles]
      return { kind: 'arrange', tileIds: Array.from(v.word.toLowerCase()).map(letter => {
        const i = available.findIndex(t => t.letter === letter)
        return available.splice(i, 1)[0].id
      }) }
    }
    default: {
      const words = q.vocabulary.map(v => v.word).join(' and ')
      const option = q.options.find(o => o.text ? o.text === words : o.images.map(i => i.key).join('+') === q.vocabularyIds.join('+'))
      return { kind: 'choice', optionId: option.id }
    }
  }
}
function fixture(questions, answers = {}) {
  return { version: 1, attemptId: 'oracle', ownerId: 'guest:test', examId: EXAM_ID, blueprintId: EXAM_BLUEPRINT.id,
    generatorVersion: GENERATOR_VERSION, seed: 'oracle', questions, answers, answeredAt: {}, currentPage: 0,
    startedAt: 1000, expiresAt: 1801000, revision: 0, status: 'in_progress' }
}
for (let seed = 0; seed < 1000; seed++) {
  const qs = generateExam(`english-exam-${seed}`), answers = {}, frequencies = new Map(), typeWords = new Set()
  assert.ok(validateExam(qs), `Invalid exam ${seed}`)
  const unitCounts = UNITS.map(u => qs.filter(q => q.unitId === u.id).length)
  assert.equal(unitCounts.filter(n => n === 4).length, 6)
  assert.equal(unitCounts.filter(n => n === 3).length, 2)
  allocations.add(unitCounts.join(',')); distinct.add(examFingerprint(qs))
  for (const [type, count] of Object.entries(EXAM_BLUEPRINT.questionDistribution)) assert.equal(qs.filter(q => q.type === type).length, count)
  assert.deepEqual(qs.filter(q => q.type === 'TRUE_FALSE').map(q => q.correctValue).sort(), [false, true])
  for (let i = 0; i < qs.length; i++) {
    const q = qs[i]; coverage.add(q.type)
    if (i >= 2) {
      assert.ok(!(q.type === qs[i - 1].type && q.type === qs[i - 2].type))
      assert.ok(!(q.unitId === qs[i - 1].unitId && q.unitId === qs[i - 2].unitId))
    }
    for (const id of q.vocabularyIds) {
      frequencies.set(id, (frequencies.get(id) ?? 0) + 1)
      assert.ok(frequencies.get(id) <= 2)
      assert.ok(!typeWords.has(q.type + ':' + id)); typeWords.add(q.type + ':' + id)
    }
    if ('options' in q) assert.equal(new Set(q.options.map(o => o.text ?? o.images.map(i => i.key).join('+'))).size, 3)
    if ('missingIndex' in q) {
      const unit = VOCABULARY_BY_ID[q.vocabularyIds[0]].units.find(u => u.unitId === q.unitId)
      assert.equal(q.missingIndex, unit.targetLetterIndex)
      assert.equal(q.word[q.missingIndex].toLowerCase(), unit.targetLetter)
    }
    if (q.type === 'COMPLETE_SENTENCE' || q.type === 'SENTENCE_CHOOSE_IMAGE') {
      assert.ok(SENTENCE_PATTERNS.some(p => p.unitId === q.unitId && p.imageSupported && p.words.includes(q.vocabularyIds.join('+'))
        && q.text === p.template.replace('{word}', q.type === 'COMPLETE_SENTENCE' ? '______' : q.vocabulary.map(v => v.word).join(' and '))))
      assert.ok(!q.text.includes('your horse'))
      if (q.unitId === 6) assert.ok(q.vocabularyIds.every(id => ['pen', 'pencil', 'bag', 'bell'].includes(id)))
    }
    const a = solution(q); answers[q.id] = a
    assert.ok(validAnswer(q, a)); assert.ok(isComplete(q, a)); assert.ok(isCorrect(q, a), q.fingerprint)
    assert.equal(isCorrect(q, undefined), false)
  }
  const graded = gradeExam(fixture(qs, answers), 121000)
  assert.equal(graded.score, 300); assert.equal(graded.correctCount, 30); assert.equal(graded.durationSeconds, 120)
  assert.equal(graded.weakVocabulary.length, 0); assert.equal(graded.weakLetters.length, 0)
}
assert.equal(distinct.size, 1000); assert.ok(allocations.size > 20); assert.equal(coverage.size, 12)
assert.deepEqual(generateExam('stable'), generateExam('stable'))
const qs = generateExam('stable')
assert.notEqual(examFingerprint(generateExam('stable', examFingerprint(qs))), examFingerprint(qs))
assert.equal(gradeExam(fixture(qs), 2000).score, 0)
assert.equal(gradeExam(fixture(qs), 2000).unansweredCount, 30)
const wrongAnswers = Object.fromEntries(qs.map(q => {
  const a = solution(q)
  if (a.kind === 'choice') a.optionId = q.options.find(o => o.id !== a.optionId).id
  else if (a.kind === 'fill') a.value = 'z'
  else if (a.kind === 'boolean') a.value = !a.value
  else if (a.kind === 'matching') { const ids = Object.keys(a.pairs); [a.pairs[ids[0]], a.pairs[ids[1]]] = [a.pairs[ids[1]], a.pairs[ids[0]]] }
  else a.tileIds = []
  return [q.id, a]
}))
assert.equal(gradeExam(fixture(qs, wrongAnswers), 2000).score, 0)
const matching = qs.find(q => q.type === 'MATCH_WORD_IMAGE'), partial = solution(matching)
delete partial.pairs[matching.words[0].id]
assert.equal(isCorrect(matching, partial), false); assert.equal(isComplete(matching, partial), false)
const matchingOnly = gradeExam(fixture([matching], { [matching.id]: partial }), 2000)
assert.deepEqual(matchingOnly.weakVocabularyIds, [matching.words[0].vocabularyId])
const letter = qs.find(q => q.type === 'MATCH_LETTER_CASE')
const caseOnly = gradeExam(fixture([letter]), 2000)
assert.equal(caseOnly.weakVocabulary.length, 0); assert.equal(caseOnly.weakLetters.length, 1)
for (const file of files) {
  assert.ok(file && fs.existsSync(path.join('public', file)), 'Missing asset: ' + file)
  if (file.endsWith('.wav')) assert.equal(fs.readFileSync(path.join('public', file)).toString('ascii', 0, 4), 'RIFF')
}
const png = fs.readFileSync('public/images/exam/english/grade-1/vocabulary-atlas.png')
assert.equal(png.readUInt32BE(16), 1254); assert.equal(png.readUInt32BE(20), 1254)

const saved = new Map()
global.window = { localStorage: { get length() { return saved.size }, key: i => Array.from(saved.keys())[i],
  getItem: k => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v), removeItem: k => saved.delete(k) } }
const owner = store.resolveOwnerId(), userOwner = store.resolveOwnerId('student-1')
assert.equal(store.resolveOwnerId(), owner); assert.notEqual(userOwner, owner)
let attempt = store.createAttempt(owner, undefined, undefined, 1000)
assert.equal(attempt.questionsPerPage, 1)
store.saveAttempt(attempt)
attempt = store.updateAnswer(attempt, attempt.questions[0].id, solution(attempt.questions[0]), 1500)
attempt = { ...attempt, currentPage: 29, revision: attempt.revision + 1 }
store.saveAttempt(attempt)
assert.equal(JSON.stringify(store.loadAttempt(owner, attempt.attemptId)), JSON.stringify(attempt))
assert.equal(store.loadAttempt(userOwner, attempt.attemptId), null)
assert.equal(store.listAttempts(userOwner).attempts.length, 0)
assert.throws(() => store.saveAttempt({ ...attempt, currentPage: 1 }), /tab khác/)
store.saveAttempt(attempt)
const ended = store.finishAttempt(attempt, attempt.expiresAt + 1000)
assert.equal(ended.status, 'expired'); assert.equal(ended.submittedAt, attempt.expiresAt)
assert.equal(ended.result.durationSeconds, 1800); assert.equal(ended.result.score, 10)
store.saveAttempt(ended); store.saveAttempt(ended)
assert.deepEqual(store.finishAttempt(ended), ended)
assert.deepEqual(store.updateAnswer(ended, ended.questions[0].id, solution(ended.questions[0])), ended)
assert.throws(() => store.saveAttempt(attempt), /tab khác/)
assert.equal(store.parseAttempt(JSON.stringify({ ...ended, result: { score: 999 } })).result.score, 10)
for (const patch of [{ questions: [] }, { answers: { unknown: { kind: 'fill', value: 'b' } } }, { ownerId: 'user:other' },
  { expiresAt: 42 }, { currentPage: 30 }, { questionsPerPage: 5 }, { status: 'in_progress' }, { answeredAt: { [ended.questions[0].id]: ended.expiresAt + 1 } }]) {
  const parsed = store.parseAttempt(JSON.stringify({ ...ended, ...patch }))
  assert.equal(parsed, null)
}
// Keep old five-question-page drafts, answers and deadlines when the UI switches to one question.
const legacy = { ...attempt, attemptId: 'legacy-layout', currentPage: 4 }
delete legacy.questionsPerPage
const legacyKey = store.attemptStorageKey(owner, legacy.attemptId)
saved.set(legacyKey, JSON.stringify(legacy))
const migrated = store.loadAttempt(owner, legacy.attemptId)
assert.equal(migrated.currentPage, 20)
assert.equal(migrated.questionsPerPage, 1)
assert.deepEqual(migrated.answers, legacy.answers)
assert.deepEqual(migrated.questions, JSON.parse(JSON.stringify(legacy.questions)))
assert.equal(migrated.expiresAt, legacy.expiresAt)
store.saveAttempt(migrated)
assert.deepEqual(store.loadAttempt(owner, legacy.attemptId), migrated)
assert.equal(store.parseAttempt(JSON.stringify({ ...legacy, currentPage: 6 })), null)
saved.delete(legacyKey)
saved.set(store.ownerPrefix(owner) + 'bad', '{bad json')
assert.equal(store.listAttempts(owner).invalidCount, 1)
const next = store.createAttempt(owner, undefined, ended, 5000); store.saveAttempt(next)
assert.notEqual(next.attemptId, ended.attemptId); assert.notEqual(next.seed, ended.seed)
assert.equal(store.loadAttempt(owner, ended.attemptId).result.score, 10)
assert.equal(store.listAttempts(owner).attempts.length, 2)
store.expireAttempts([next], next.expiresAt)
assert.equal(store.loadAttempt(owner, next.attemptId).status, 'expired')
const originalSet = window.localStorage.setItem
window.localStorage.setItem = () => { throw new Error('QuotaExceededError') }
assert.throws(() => store.saveAttempt(store.createAttempt(owner)), /QuotaExceeded/)
window.localStorage.setItem = originalSet
console.log(`PASS: 1000 seeds / 30000 questions; 12 types, ${allocations.size} Unit allocations, vocabulary caps, independent scoring, sentence whitelists, ${files.size} local assets, per-pair weak vocabulary, owner isolation, reload snapshots, deadlines, idempotent submit, stale tabs, corrupt data, quota errors.`)
