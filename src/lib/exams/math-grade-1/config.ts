import type { ExamConfig, QuestionType, Shape } from './types'

export const EXAM_PATH = '/exam/lop-1/toan/exam-1'
export const EXAM_ID = 'math-grade-1-exam-1' as const
export const EXAM_DURATION_MS = 30 * 60 * 1000
export const POINTS_PER_QUESTION = 10
export const EXAM_CONFIG: ExamConfig = {
  order: 'SHUFFLED',
  counts: {
    READ_NUMBER: 2, WRITE_NUMBER: 2, CALCULATE_EXPRESSION: 5, MISSING_NUMBER: 3,
    SORT_ASC: 2, SORT_DESC: 2, COMPARE_NUMBER: 3, COMPARE_EXPRESSION: 3,
    FIND_MIN: 1, FIND_MAX: 1, IMAGE_EXPRESSION: 2, COUNT_SHAPES: 2, IDENTIFY_SHAPE: 2,
  },
}
export const TYPE_LABELS: Record<QuestionType, string> = {
  READ_NUMBER: 'Đọc số', WRITE_NUMBER: 'Viết số', CALCULATE_EXPRESSION: 'Cộng, trừ liên tiếp',
  MISSING_NUMBER: 'Điền số còn thiếu', SORT_ASC: 'Sắp xếp từ bé đến lớn', SORT_DESC: 'Sắp xếp từ lớn đến bé',
  COMPARE_NUMBER: 'So sánh hai số', COMPARE_EXPRESSION: 'So sánh biểu thức', FIND_MIN: 'Tìm số bé nhất',
  FIND_MAX: 'Tìm số lớn nhất', IMAGE_EXPRESSION: 'Nhìn hình viết phép tính', COUNT_SHAPES: 'Đếm hình học',
  IDENTIFY_SHAPE: 'Nhận biết hình học',
}
export const NUMBER_WORDS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín', 'mười']
export const SHAPE_NAMES: Record<Shape, string> = { triangle: 'tam giác', square: 'vuông', circle: 'tròn', rectangle: 'chữ nhật' }
export const SHAPES = Object.keys(SHAPE_NAMES) as Shape[]
