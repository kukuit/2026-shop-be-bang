import { EXAM_CONFIG } from './config'
import { createRandom } from './random'
import { validateQuestion } from './validate'
import { readNumber } from './generators/read-number'
import { writeNumber } from './generators/write-number'
import { calculateExpression } from './generators/calculate-expression'
import { missingNumber } from './generators/missing-number'
import { sortAscending } from './generators/sort-ascending'
import { sortDescending } from './generators/sort-descending'
import { compareNumber } from './generators/compare-number'
import { compareExpression } from './generators/compare-expression'
import { findMin } from './generators/find-min'
import { findMax } from './generators/find-max'
import { imageExpression } from './generators/image-expression'
import { countShapes } from './generators/count-shapes'
import { identifyShape } from './generators/identify-shape'
import type { Generator } from './generators/shared'
import type { ExamConfig, Question, QuestionType } from './types'

export const GENERATORS: Record<QuestionType, Generator> = {
  READ_NUMBER: readNumber, WRITE_NUMBER: writeNumber, CALCULATE_EXPRESSION: calculateExpression,
  MISSING_NUMBER: missingNumber, SORT_ASC: sortAscending, SORT_DESC: sortDescending, COMPARE_NUMBER: compareNumber,
  COMPARE_EXPRESSION: compareExpression, FIND_MIN: findMin, FIND_MAX: findMax, IMAGE_EXPRESSION: imageExpression,
  COUNT_SHAPES: countShapes, IDENTIFY_SHAPE: identifyShape,
}

export function generateExam(config: ExamConfig = EXAM_CONFIG, seed: string): Question[] {
  const entries = Object.entries(config.counts) as [QuestionType, number][]
  if (!['GROUPED', 'SHUFFLED'].includes(config.order) || entries.some(([type, count]) => !Object.hasOwn(GENERATORS, type)
    || !Number.isInteger(count) || count < 0) || entries.reduce((sum, [, count]) => sum + count, 0) !== 30) {
    throw new Error('Cấu hình bộ đề phải có đúng 30 câu và các dạng hợp lệ.')
  }
  const random = createRandom(seed), signatures = new Set<string>(), questions: Question[] = []
  // Config key order defines knowledge groups. Difficulty is sorted inside each group.
  for (const [type, count] of entries) {
    const group: Question[] = []
    for (let index = 0; index < count; index++) {
      let accepted = false
      for (let retry = 0; retry < 500; retry++) {
        const q = GENERATORS[type](random, index)
        if (validateQuestion(q) && !signatures.has(q.signature)) {
          signatures.add(q.signature)
          group.push({ ...q, id: `q-${questions.length + group.length + 1}` })
          accepted = true
          break
        }
      }
      if (!accepted) throw new Error(`Không đủ câu hỏi duy nhất cho dạng ${type}. Hãy giảm số câu của dạng này.`)
    }
    questions.push(...group.sort((a, b) => a.difficulty - b.difficulty))
  }
  return config.order === 'SHUFFLED' ? random.shuffle(questions) : questions
}
