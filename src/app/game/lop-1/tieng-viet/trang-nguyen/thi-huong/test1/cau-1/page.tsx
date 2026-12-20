import { randomUUID } from 'node:crypto'
import type { Metadata } from 'next'
import QuestionOneQuiz from '../../_components/QuestionOneQuiz'
import { generateQuestionOne } from '../../_exam/question-one'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Test câu 1 · Thi Hương Tiếng Việt lớp 1',
  description: 'Kiểm tra 10 bộ câu hỏi ngẫu nhiên cho câu 1 tìm vật có vần.',
  robots: { index: false, follow: false },
}

export default function TestQuestionOnePage() {
  const questions = []
  const testAnswers: Record<string, { correctOptionId: string; correctLabel: string }> = {}
  const combinations = new Set<string>()
  let attempts = 0

  while (questions.length < 10 && attempts < 100) {
    attempts += 1
    const generated = generateQuestionOne(randomUUID())
    if (combinations.has(generated.combinationKey)) continue
    combinations.add(generated.combinationKey)

    const question = {
      id: generated.id,
      prompt: generated.prompt,
      targetRhyme: generated.targetRhyme,
      options: generated.options.map(({ category: _category, categoryLabel: _categoryLabel, rhyme: _rhyme, ...option }) => option),
    }
    questions.push(question)
    const correctOption = generated.options.find(option => option.id === generated.correctOptionId)
    testAnswers[question.id] = {
      correctOptionId: generated.correctOptionId,
      correctLabel: correctOption?.label ?? '',
    }
  }

  if (questions.length < 10) {
    throw new Error(`Question 1 test generator created only ${questions.length} unique variants`)
  }

  return <QuestionOneQuiz questions={questions} mode="test" testAnswers={testAnswers} />
}
