import type { Metadata } from 'next'
import GoPhimHome from './GoPhimHome'

export const metadata: Metadata = {
  title: 'Luyện gõ phím · Trạng Nguyên Tiếng Việt lớp 1',
  description: 'Luyện gõ chữ, dấu tiếng Việt và dấu cách qua các bài tập ngắn.',
}

export default function GoPhimPage() {
  return <GoPhimHome />
}
