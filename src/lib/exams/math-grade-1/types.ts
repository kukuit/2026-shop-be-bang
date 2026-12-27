export type Shape = 'triangle' | 'square' | 'circle' | 'rectangle'
export type Operator = '+' | '−'
export type Comparison = '<' | '>' | '='
export type QuestionType = 'READ_NUMBER' | 'WRITE_NUMBER' | 'CALCULATE_EXPRESSION' | 'MISSING_NUMBER'
  | 'SORT_ASC' | 'SORT_DESC' | 'COMPARE_NUMBER' | 'COMPARE_EXPRESSION' | 'FIND_MIN' | 'FIND_MAX'
  | 'IMAGE_EXPRESSION' | 'COUNT_SHAPES' | 'IDENTIFY_SHAPE'

type Base<T extends QuestionType, A extends string, P> = {
  id: string; type: T; topic: string; difficulty: 1 | 2; prompt: string
  answerType: A; payload: P; explanation: string; signature: string
}
export type ChoiceQuestion = Base<'READ_NUMBER' | 'WRITE_NUMBER' | 'FIND_MIN' | 'FIND_MAX', 'choice', {
  numbers: number[]; target: number
}> & { options: string[]; correctAnswer: string }
export type NumberQuestion = Base<'CALCULATE_EXPRESSION' | 'MISSING_NUMBER', 'number', {
  operands: number[]; operators: Operator[]; missingIndex?: number; result: number
}> & { correctAnswer: number }
export type SortQuestion = Base<'SORT_ASC' | 'SORT_DESC', 'sort', { numbers: number[] }> & { correctAnswer: number[] }
export type CompareQuestion = Base<'COMPARE_NUMBER' | 'COMPARE_EXPRESSION', 'comparison', {
  operands: number[]; operators: Operator[]; right: number
}> & { options: Comparison[]; correctAnswer: Comparison }
export type ImageQuestion = Base<'IMAGE_EXPRESSION', 'equation', {
  a: number; b: number; operator: Operator; item: string
}> & { correctAnswer: { a: number; b: number; operator: Operator; result: number } }
export type CountQuestion = Base<'COUNT_SHAPES', 'count', {
  target: Shape; shapes: Shape[]; templateId?: string
}> & { correctAnswer: number }
export type IdentifyQuestion = Base<'IDENTIFY_SHAPE', 'shape', {
  target: Shape; colors: string[]
}> & { options: Shape[]; correctAnswer: Shape }
export type Question = ChoiceQuestion | NumberQuestion | SortQuestion | CompareQuestion | ImageQuestion | CountQuestion | IdentifyQuestion
export type EquationAnswer = { a: string; b: string; operator: string; result: string }
export type Answer = string | number[] | EquationAnswer
export type ExamConfig = { counts: Record<QuestionType, number>; order: 'GROUPED' | 'SHUFFLED' }
export type ExamMode = 'PRACTICE' | 'TEST'
export type QuestionGrade = { questionId: string; type: QuestionType; answered: boolean; correct: boolean; points: number }
export type ExamResult = {
  score: number; correct: number; wrong: number; unanswered: number; accuracy: number
  durationSeconds: number; grades: QuestionGrade[]
  byType: { type: QuestionType; total: number; correct: number; wrong: number; unanswered: number }[]
}
export type Attempt = {
  version: 1; examId: 'math-grade-1-exam-1'; id: string; seed: string; mode: ExamMode
  status: 'IN_PROGRESS' | 'SUBMITTED' | 'EXPIRED'; questions: Question[]
  answers: Record<string, Answer>; answeredAt: Record<string, number>; checked: Record<string, boolean>
  startedAt: number; expiresAt: number | null; submittedAt: number | null
  currentIndex: number; result: ExamResult | null; revision: number
}
