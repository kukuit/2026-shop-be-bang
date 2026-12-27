const assert = require('node:assert/strict')
const load = require('./lib/load-project-ts.cjs')()
const root = 'src/lib/exams/math-grade-1/'
const { EXAM_CONFIG, EXAM_DURATION_MS, NUMBER_WORDS } = load(root + 'config.ts')
const { generateExam, GENERATORS } = load(root + 'generate-exam.ts')
const { createRandom } = load(root + 'random.ts')
const { validateQuestion } = load(root + 'validate.ts')
const { gradeExam, isCorrect, isComplete, correctAnswerText } = load(root + 'grading.ts')
const { SHAPE_TEMPLATES } = load(root + 'assets.ts')
const { createAttempt, updateAnswer, finishAttempt, parseAttempt, saveAttempt, loadAttempt, listAttempts, expireAttempts, STORAGE_PREFIX } = load(root + 'storage.ts')
const operate = (a, op, b) => op === '+' ? a + b : a - b
const compare = (a, b) => a < b ? '<' : a > b ? '>' : '='
const bounded = n => assert.ok(Number.isInteger(n) && n >= 0 && n <= 10, `Out of range: ${n}`)

// Counts independently derived from geometry, including all merged shapes.
const geometry = {
  'triangle-halves': { bases: [20, 120, 220], paths: ['M 120 20 L 220 180 L 20 180 Z', 'M 120 20 L 120 180'] },
  'triangle-fan': { bases: [15, 85, 155, 225], paths: ['M 120 20 L 225 180 L 15 180 Z', 'M 120 20 L 85 180', 'M 120 20 L 155 180'] },
  'square-grid': { xs: [40, 120, 200], ys: [20, 100, 180], paths: ['M 40 20 H 200 V 180 H 40 Z', 'M 120 20 V 180', 'M 40 100 H 200'] },
  'rectangle-pair': { xs: [20, 120, 220], ys: [55, 145], paths: ['M 20 55 H 220 V 145 H 20 Z', 'M 120 55 V 145'] },
  'rectangle-triple': { xs: [15, 85, 155, 225], ys: [60, 140], paths: ['M 15 60 H 225 V 140 H 15 Z', 'M 85 60 V 140', 'M 155 60 V 140'] },
}
const geometryCounts = {}
for (const template of SHAPE_TEMPLATES) {
  const g = geometry[template.id]
  assert.ok(g, 'Every new template needs independent geometry verification')
  assert.deepEqual(template.paths, g.paths)
  let count = 0
  if (g.bases) count = g.bases.length * (g.bases.length - 1) / 2
  else for (let a = 0; a < g.xs.length; a++) for (let b = a + 1; b < g.xs.length; b++) {
    for (let c = 0; c < g.ys.length; c++) for (let d = c + 1; d < g.ys.length; d++) {
      const square = g.xs[b] - g.xs[a] === g.ys[d] - g.ys[c]
      if (template.target === 'square' ? square : !square) count++
    }
  }
  assert.equal(template.count, count)
  geometryCounts[template.id] = count
}

// Independent oracle: derive solutions from operands/visuals, never the saved correctAnswer.
function solution(q) {
  const p = q.payload
  switch (q.type) {
    case 'READ_NUMBER': return NUMBER_WORDS[p.target]
    case 'WRITE_NUMBER': return String(p.target)
    case 'FIND_MIN': return String(Math.min(...p.numbers))
    case 'FIND_MAX': return String(Math.max(...p.numbers))
    case 'CALCULATE_EXPRESSION': {
      p.operands.forEach(bounded)
      let result = p.operands[0]
      p.operators.forEach((op, i) => { result = operate(result, op, p.operands[i + 1]); bounded(result) })
      assert.equal(result, p.result)
      return String(result)
    }
    case 'MISSING_NUMBER': {
      const candidates = Array.from({ length: 11 }, (_, n) => n).filter(n => {
        const values = [...p.operands]; values[p.missingIndex] = n
        return operate(values[0], p.operators[0], values[1]) === p.result
      })
      assert.equal(candidates.length, 1)
      return String(candidates[0])
    }
    case 'SORT_ASC': case 'SORT_DESC': return [...p.numbers].sort((a, b) => q.type === 'SORT_ASC' ? a - b : b - a)
    case 'COMPARE_NUMBER': return compare(p.operands[0], p.right)
    case 'COMPARE_EXPRESSION': {
      const result = operate(p.operands[0], p.operators[0], p.operands[1]); bounded(result)
      return compare(result, p.right)
    }
    case 'IMAGE_EXPRESSION': {
      assert.ok(p.a > 0 && p.b > 0)
      assert.ok((p.operator === '+' ? p.a + p.b : p.a) <= 10)
      return { a: String(p.a), b: String(p.b), operator: p.operator, result: String(operate(p.a, p.operator, p.b)) }
    }
    case 'COUNT_SHAPES': return String(p.templateId ? geometryCounts[p.templateId] : p.shapes.filter(s => s === p.target).length)
    case 'IDENTIFY_SHAPE': return p.target
    default: throw new Error(q.type)
  }
}
const distinctExams = new Set()
for (let seed = 0; seed < 1000; seed++) {
  const questions = generateExam(EXAM_CONFIG, `exam-test-${seed}`)
  assert.equal(questions.length, 30)
  assert.equal(new Set(questions.map(q => q.id)).size, 30)
  assert.equal(new Set(questions.map(q => q.signature)).size, 30)
  distinctExams.add(questions.map(q => q.signature).join('|'))
  for (const [type, count] of Object.entries(EXAM_CONFIG.counts)) assert.equal(questions.filter(q => q.type === type).length, count)
  const answers = {}
  for (const q of questions) {
    assert.ok(validateQuestion(q), q.type)
    const answer = solution(q)
    assert.ok(isCorrect(q, answer), `Oracle answer rejected: ${q.signature}`)
    assert.ok(isComplete(q, answer))
    assert.equal(isCorrect(q, ''), false)
    assert.equal(isCorrect(q, undefined), false)
    assert.equal(isCorrect(q, '11'), false)
    assert.equal(isCorrect(q, ' '), false)
    assert.ok(correctAnswerText(q))
    answers[q.id] = answer
    if ('options' in q) {
      assert.equal(new Set(q.options).size, q.options.length)
      assert.equal(q.options.filter(option => isCorrect(q, option)).length, 1)
    }
    if (q.answerType === 'sort') {
      assert.notDeepEqual(q.payload.numbers, answer)
      assert.equal(isCorrect(q, answer.slice(0, 3)), false)
      assert.equal(isCorrect(q, [...answer].reverse()), false)
    }
    if (q.answerType === 'equation') {
      assert.equal(isCorrect(q, { ...answer, result: '' }), false)
      assert.equal(isCorrect(q, { ...answer, a: String((+answer.a + 1) % 11) }), false)
      assert.equal(isCorrect(q, { ...answer, a: answer.b, b: answer.a }), q.payload.operator === '+' || answer.a === answer.b)
    }
  }
  for (const type of ['COMPARE_NUMBER', 'COMPARE_EXPRESSION']) assert.deepEqual(new Set(questions.filter(q => q.type === type).map(q => solution(q))), new Set(['<', '>', '=']))
  assert.equal(questions.filter(q => q.type === 'IMAGE_EXPRESSION' && q.payload.operator === '+').length, 1)
  assert.equal(questions.filter(q => q.type === 'IMAGE_EXPRESSION' && q.payload.operator === '−').length, 1)
  assert.equal(questions.filter(q => q.type === 'COUNT_SHAPES' && q.payload.templateId).length, 1)
  assert.equal(new Set(questions.filter(q => q.type === 'CALCULATE_EXPRESSION').map(q => q.payload.operators.join(''))).size, 4)
  const result = gradeExam({ questions, answers, startedAt: 0, expiresAt: null }, 123456)
  assert.equal(result.score, 300); assert.equal(result.correct, 30); assert.equal(result.accuracy, 100)
  assert.equal(result.durationSeconds, 123); assert.equal(result.byType.length, 13)
}
assert.equal(distinctExams.size, 1000)
assert.deepEqual(generateExam(EXAM_CONFIG, 'stable'), generateExam(EXAM_CONFIG, 'stable'))
const grouped = generateExam({ ...EXAM_CONFIG, order: 'GROUPED' }, 'grouped')
assert.deepEqual(grouped.map(q => q.type), Object.entries(EXAM_CONFIG.counts).flatMap(([type, count]) => Array(count).fill(type)))
assert.throws(() => generateExam({ ...EXAM_CONFIG, counts: { READ_NUMBER: 30 } }, 'impossible'), /Không đủ/)
assert.throws(() => generateExam({ ...EXAM_CONFIG, counts: { READ_NUMBER: 29 } }, 'bad'), /30 câu/)
for (const [type, generator] of Object.entries(GENERATORS)) for (let i = 0; i < 50; i++) {
  const q = generator(createRandom(`unit-${type}-${i}`), i)
  assert.equal(q.type, type); assert.ok(validateQuestion(q)); assert.ok(isCorrect(q, solution(q)))
}

// Persistence, reload, deadlines, tracking metadata, corrupt data, and stale-tab protection.
const saved = new Map()
global.window = { localStorage: { get length() { return saved.size }, key: i => [...saved.keys()][i],
  getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value), removeItem: key => saved.delete(key) } }
let draft = createAttempt('session-test', 'TEST', 1000)
saveAttempt(draft)
const q = draft.questions[0]
draft = updateAnswer(draft, q.id, solution(q), 2500)
draft = { ...draft, currentIndex: 6, revision: draft.revision + 1 }
saveAttempt(draft)
assert.deepEqual(loadAttempt(draft.id), draft)
assert.equal(loadAttempt(draft.id).expiresAt, 1000 + EXAM_DURATION_MS)
assert.equal(loadAttempt(draft.id).answeredAt[q.id], 2500)
assert.equal(loadAttempt(draft.id).currentIndex, 6)
assert.deepEqual(updateAnswer(draft, q.id, '', draft.expiresAt), draft)
assert.throws(() => saveAttempt({ ...draft, currentIndex: 3 }), /tab khác/)
saveAttempt(draft) // Idempotent retry.
const ended = finishAttempt(draft, draft.expiresAt + 9999)
assert.equal(ended.status, 'EXPIRED'); assert.equal(ended.submittedAt, draft.expiresAt)
assert.equal(ended.result.score, 10); assert.equal(ended.result.unanswered, 29); assert.equal(ended.result.wrong, 0)
assert.equal(ended.result.durationSeconds, 1800)
saveAttempt(ended)
assert.throws(() => saveAttempt(draft), /tab khác/)
assert.throws(() => saveAttempt({ ...ended, answers: {}, revision: ended.revision + 1 }), /tab khác/)
assert.deepEqual(finishAttempt(ended), ended)
assert.deepEqual(updateAnswer(ended, q.id, ''), ended)
assert.deepEqual(loadAttempt(ended.id).result, ended.result)
const corruptTotals = { ...ended, result: { score: 999 } }
assert.equal(parseAttempt(JSON.stringify(corruptTotals)).result.score, 10)
for (const patch of [{ questions: [] }, { questions: [null] }, { answers: { unknown: '2' } }, { expiresAt: 1 }, { version: 0 }, { checked: null }, { answeredAt: [] }]) {
  assert.equal(parseAttempt(JSON.stringify({ ...ended, ...patch })), null)
}
assert.equal(parseAttempt('{broken'), null)
const withBadAnswer = { ...draft, answers: { [q.id]: { a: '<script>', b: '', operator: '', result: '' } } }
assert.equal(parseAttempt(JSON.stringify(withBadAnswer)), null)
saved.set(STORAGE_PREFIX + 'bad', '{invalid')
saved.set('unrelated:storage', 'keep')
assert.equal(listAttempts().attempts.length, 1); assert.equal(listAttempts().invalidCount, 1)
let practice = createAttempt('practice-test', 'PRACTICE', 1000, ['IDENTIFY_SHAPE'])
assert.equal(practice.expiresAt, null); assert.equal(practice.questions[0].type, 'IDENTIFY_SHAPE')
saveAttempt(practice)
practice = updateAnswer(practice, practice.questions[0].id, solution(practice.questions[0]), 2000)
practice = { ...practice, checked: { [practice.questions[0].id]: true } }
practice = updateAnswer(practice, practice.questions[0].id, solution(practice.questions[0]), 3000)
assert.equal(practice.checked[practice.questions[0].id], undefined)
assert.equal(finishAttempt(practice, 4000).status, 'SUBMITTED')
assert.equal(finishAttempt(practice, 4000).result.durationSeconds, 3)
const incomplete = createAttempt('partial-test', 'PRACTICE', 0)
const sort = incomplete.questions.find(q => q.answerType === 'sort')
incomplete.answers[sort.id] = [sort.payload.numbers[0]]
const partialResult = gradeExam(incomplete, 1000)
assert.equal(partialResult.wrong, 1); assert.equal(partialResult.unanswered, 29); assert.equal(partialResult.score, 0)
const pending = createAttempt('history-expiration', 'TEST', 0)
saveAttempt(pending)
assert.equal(expireAttempts([pending], EXAM_DURATION_MS)[0].status, 'EXPIRED')
assert.equal(loadAttempt(pending.id).status, 'EXPIRED')
const originalSetItem = window.localStorage.setItem
window.localStorage.setItem = () => { throw new Error('QuotaExceededError') }
assert.throws(() => saveAttempt(createAttempt('quota-test', 'PRACTICE')), /QuotaExceeded/)
window.localStorage.setItem = originalSetItem
assert.equal(saved.get('unrelated:storage'), 'keep')
console.log('PASS: 1,000 distinct seeded exams / 30,000 questions, 13 generators, exact blueprint, comparison coverage, 4 expression patterns, independent grading, verified SVG geometry, persistence/reload, timer, expiry, partial answers, stale tabs and storage failures.')
