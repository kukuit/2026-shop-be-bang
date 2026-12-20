import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import GoPhimLesson from './GoPhimLesson'
import { getTypingLesson, TYPING_LESSONS } from '../_lib/lessons'

type PageProps = { params: { id: string } }

export const dynamicParams = false

export function generateStaticParams() {
  return TYPING_LESSONS.map(lesson => ({ id: String(lesson.id) }))
}

export function generateMetadata({ params }: PageProps): Metadata {
  const lesson = getTypingLesson(Number(params.id))
  return { title: lesson ? `${lesson.title} · Luyện gõ phím` : 'Luyện gõ phím' }
}

export default function GoPhimLessonPage({ params }: PageProps) {
  const id = Number(params.id)
  const lesson = Number.isInteger(id) ? getTypingLesson(id) : undefined
  if (!lesson) notFound()
  return <GoPhimLesson lesson={lesson} />
}
