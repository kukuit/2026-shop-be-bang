import type { Metadata } from 'next'
import ExamLanding from '@/components/exams/english-grade-1/ExamLanding'

export const metadata: Metadata = { title: 'Kiểm tra tiếng Anh lớp 1 – Unit 1–8', description: '30 câu hỏi ngẫu nhiên, 12 dạng bài, 30 phút. Lưu bài làm và lịch sử trên trình duyệt.' }
export default function EnglishExamPage() { return <ExamLanding /> }
