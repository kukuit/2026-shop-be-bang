import type { GameImage } from '@/components/games/general/game-image'

export type QuestionType = 'LOOK_CHOOSE_WORD' | 'WORD_CHOOSE_IMAGE' | 'LISTEN_CHOOSE_IMAGE' | 'LISTEN_CHOOSE_WORD'
  | 'FILL_FIRST_LETTER' | 'FILL_MISSING_LETTER' | 'MATCH_LETTER_CASE' | 'TRUE_FALSE' | 'MATCH_WORD_IMAGE'
  | 'COMPLETE_SENTENCE' | 'SENTENCE_CHOOSE_IMAGE' | 'ARRANGE_LETTERS'
export type Skill = 'vocabulary' | 'listening' | 'spelling' | 'sentences'
export type Vocabulary = {
  id: string; word: string; meaning: string; category: string
  units: { unitId: number; targetLetter: string; targetLetterIndex: number }[]
}
export type VocabularySnapshot = { id: string; word: string; meaning: string; image: GameImage; audio?: string }
type QuestionBase<T extends QuestionType> = {
  id: string; fingerprint: string; type: T; unitId: number; vocabularyIds: string[]
  vocabulary: VocabularySnapshot[]; instruction: string; hint: string; points: 10
  difficulty: 'easy' | 'medium' | 'hard'; skill: Skill; explanation: string
}
export type Option = { id: string; text?: string; images?: GameImage[] }
export type ChoiceQuestion = QuestionBase<'LOOK_CHOOSE_WORD' | 'WORD_CHOOSE_IMAGE' | 'LISTEN_CHOOSE_IMAGE'
  | 'LISTEN_CHOOSE_WORD' | 'MATCH_LETTER_CASE' | 'COMPLETE_SENTENCE' | 'SENTENCE_CHOOSE_IMAGE'> & {
  options: Option[]; correctOptionId: string; text?: string; images?: GameImage[]
  audio?: { text: string; src?: string }; letter?: string
}
export type FillQuestion = QuestionBase<'FILL_FIRST_LETTER' | 'FILL_MISSING_LETTER'> & {
  image: GameImage; word: string; missingIndex: number; correctLetter: string
}
export type TrueFalseQuestion = QuestionBase<'TRUE_FALSE'> & { image: GameImage; text: string; correctValue: boolean }
export type MatchingQuestion = QuestionBase<'MATCH_WORD_IMAGE'> & {
  words: { id: string; text: string; vocabularyId: string }[]
  targets: { id: string; image: GameImage; vocabularyId: string }[]
  correctPairs: Record<string, string>
}
export type ArrangeQuestion = QuestionBase<'ARRANGE_LETTERS'> & {
  image: GameImage; tiles: { id: string; letter: string }[]; correctWord: string
}
export type ExamQuestion = ChoiceQuestion | FillQuestion | TrueFalseQuestion | MatchingQuestion | ArrangeQuestion
export type ExamAnswer = { kind: 'choice'; optionId: string } | { kind: 'fill'; value: string }
  | { kind: 'boolean'; value: boolean } | { kind: 'matching'; pairs: Record<string, string> }
  | { kind: 'arrange'; tileIds: string[] }
export type QuestionGrade = { questionId: string; answered: boolean; complete: boolean; correct: boolean; points: number }
export type Statistic = { id: string; label: string; total: number; correct: number; accuracy: number }
export type ExamResult = {
  id: string; attemptId: string; userId?: string; blueprintId: string; examId: string; generatorVersion: string; seed: string
  grade: 1; subject: 'english'; unitIds: number[]; score: number; maxScore: 300
  correctCount: number; wrongCount: number; unansweredCount: number; accuracy: number; durationSeconds: number
  unitStatistics: Statistic[]; skillStatistics: Statistic[]; typeStatistics: Statistic[]
  weakVocabularyIds: string[]; weakVocabulary: { vocabulary: VocabularySnapshot; unitIds: number[]; mistakes: number }[]
  weakLetters: { letter: string; mistakes: number }[]; grades: QuestionGrade[]; startedAt: number; submittedAt: number
}
export type ExamAttempt = {
  version: 1; attemptId: string; ownerId: string; userId?: string; examId: 'english-grade-1-unit-1-8'
  blueprintId: string; generatorVersion: string; seed: string; questions: ExamQuestion[]
  answers: Record<string, ExamAnswer>; answeredAt: Record<string, number>; currentPage: number; questionsPerPage: 1
  startedAt: number; expiresAt: number; submittedAt?: number; status: 'in_progress' | 'submitted' | 'expired'
  result?: ExamResult; revision: number
}
