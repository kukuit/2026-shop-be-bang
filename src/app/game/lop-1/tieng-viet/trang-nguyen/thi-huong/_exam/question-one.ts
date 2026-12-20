import { QUESTION_25_CATEGORY_META, QUESTION_25_WORDS, getQuestion25Visual } from '../../thi-thu/_exam/question25-knowledge'
import { createSeededRandom, pick, shuffle, stableHash } from '../../thi-thu/_exam/shuffle'
import type { ExamVisual, Question25Category, Question25WordKnowledgeItem } from '../../thi-thu/_exam/types'

const SOURCE_CATEGORIES: readonly Question25Category[] = ['fruit', 'object', 'animal']
const OPTION_LABELS = ['A', 'B', 'C', 'D'] as const

export type QuestionOneOption = {
  id: string
  label: typeof OPTION_LABELS[number]
  word: string
  category: Question25Category
  categoryLabel: string
  rhyme: string
  visual: ExamVisual
}

export type GeneratedQuestionOne = {
  id: string
  seed: string
  prompt: string
  targetRhyme: string
  options: QuestionOneOption[]
  correctOptionId: string
  /** Used only to make the test gallery avoid showing the same four images and target twice. */
  combinationKey: string
}

type QuestionOneItem = {
  id: string
  word: string
  category: Question25Category
  rhyme: string
  visual: ExamVisual
}

function getQuestionOnePool(): QuestionOneItem[] {
  const seen = new Set<string>()
  return QUESTION_25_WORDS.flatMap((item: Question25WordKnowledgeItem) => {
    if (!SOURCE_CATEGORIES.includes(item.category) || !item.rhyme?.trim()) return []
    const visual = getQuestion25Visual(item)
    if (!visual?.sprite) return []
    const id = `${item.category}:${item.id}`
    if (seen.has(id)) return []
    seen.add(id)
    return [{
      id,
      word: item.word.normalize('NFC'),
      category: item.category,
      rhyme: item.rhyme.normalize('NFC').toLocaleLowerCase('vi-VN'),
      visual,
    }]
  })
}

function canBuildChoices(target: QuestionOneItem, pool: readonly QuestionOneItem[]): boolean {
  const distractors = pool.filter(item => item.category === target.category
    && item.id !== target.id && item.rhyme !== target.rhyme)
  return distractors.length >= 3
}

function createChoices(target: QuestionOneItem, pool: readonly QuestionOneItem[], random: () => number): QuestionOneItem[] {
  const distractors = pool.filter(item => item.category === target.category
    && item.id !== target.id && item.rhyme !== target.rhyme)
  return shuffle([target, ...shuffle(distractors, random).slice(0, 3)], random)
}

export function generateQuestionOne(seed: string): GeneratedQuestionOne {
  const random = createSeededRandom(seed)
  const pool = getQuestionOnePool()
  const eligibleTargets = pool.filter(item => canBuildChoices(item, pool))
  if (!eligibleTargets.length) throw new Error('Question 1 has no rhyme target with four valid image choices')

  // Balance target words across fruit, objects and animals instead of letting the
  // larger object/animal pools dominate every generated question.
  const eligibleCategories = SOURCE_CATEGORIES.filter(category => eligibleTargets.some(item => item.category === category))
  const targetCategory = pick(eligibleCategories, random)
  const target = pick(eligibleTargets.filter(item => item.category === targetCategory), random)
  const selected = createChoices(target, pool, random)
  const options: QuestionOneOption[] = selected.map((item, index) => ({
    id: item.id,
    label: OPTION_LABELS[index],
    word: item.word,
    category: item.category,
    categoryLabel: QUESTION_25_CATEGORY_META[item.category].label,
    rhyme: item.rhyme,
    visual: item.visual,
  }))

  if (options.length !== 4 || new Set(options.map(option => option.id)).size !== 4
    || new Set(options.map(option => option.category)).size !== 1
    || options.filter(option => option.rhyme === target.rhyme).length !== 1) {
    throw new Error('Question 1 must have four unique images from one category and exactly one matching rhyme')
  }

  const groupNoun = QUESTION_25_CATEGORY_META[target.category].label
  const capitalizedGroupNoun = `${groupNoun[0].toLocaleUpperCase('vi-VN')}${groupNoun.slice(1)}`

  return {
    id: `q1-${stableHash(seed)}`,
    seed,
    prompt: `${capitalizedGroupNoun} nào có vần ${target.rhyme}? Khoanh chữ cái dưới hình đó.`,
    targetRhyme: target.rhyme,
    options,
    correctOptionId: target.id,
    combinationKey: `${target.rhyme}:${options.map(option => option.id).sort().join('|')}`,
  }
}
