import type { QuestionType, Skill } from './types'

export const EXAM_PATH = '/exam/lop-1/anh-van/exam-1-8'
export const EXAM_ID = 'english-grade-1-unit-1-8' as const
export const GENERATOR_VERSION = '1.0.0'
export const EXAM_BLUEPRINT = {
  id: 'grade-1-english-unit-1-8', grade: 1, subject: 'english', units: [1, 2, 3, 4, 5, 6, 7, 8],
  totalQuestions: 30, durationSeconds: 1800, pointsPerQuestion: 10, questionsPerPage: 5,
  questionDistribution: {
    LOOK_CHOOSE_WORD: 4, WORD_CHOOSE_IMAGE: 3, LISTEN_CHOOSE_IMAGE: 3, LISTEN_CHOOSE_WORD: 2,
    FILL_FIRST_LETTER: 3, FILL_MISSING_LETTER: 3, MATCH_LETTER_CASE: 2, TRUE_FALSE: 2,
    MATCH_WORD_IMAGE: 2, COMPLETE_SENTENCE: 3, SENTENCE_CHOOSE_IMAGE: 2, ARRANGE_LETTERS: 1,
  } satisfies Record<QuestionType, number>,
} as const
export const TYPE_LABELS: Record<QuestionType, string> = {
  LOOK_CHOOSE_WORD: 'Nhìn hình chọn từ', WORD_CHOOSE_IMAGE: 'Đọc từ chọn hình', LISTEN_CHOOSE_IMAGE: 'Nghe chọn hình',
  LISTEN_CHOOSE_WORD: 'Nghe chọn từ', FILL_FIRST_LETTER: 'Điền chữ đầu', FILL_MISSING_LETTER: 'Điền chữ còn thiếu',
  MATCH_LETTER_CASE: 'Ghép chữ hoa và thường', TRUE_FALSE: 'Đúng hay sai', MATCH_WORD_IMAGE: 'Nối từ với hình',
  COMPLETE_SENTENCE: 'Hoàn thành câu', SENTENCE_CHOOSE_IMAGE: 'Đọc câu chọn hình', ARRANGE_LETTERS: 'Sắp xếp chữ cái',
}
export const SKILL_LABELS: Record<Skill, string> = {
  vocabulary: 'Nhận biết từ vựng', listening: 'Kỹ năng nghe', spelling: 'Chữ cái và chính tả', sentences: 'Mẫu câu',
}
