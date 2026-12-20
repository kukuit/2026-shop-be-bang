import { randomUUID } from 'node:crypto'
import { notFound } from 'next/navigation'
import QuestionSixToThirtyQuiz from './QuestionSixToThirty'
import { generateTestPackSet, TEST_PACK_DESCRIPTIONS, TEST_PACK_TITLES, type ThiHuongTestPack } from '../_exam/test-packs'

const PACKS: readonly ThiHuongTestPack[] = ['test2', 'test3', 'test4', 'test5']

export default function TestPackQuestionPage({ pack, slug }: { pack: string; slug: string }) {
  if (!PACKS.includes(pack as ThiHuongTestPack)) notFound()
  const questionNumber = /^cau-(\d{1,2})$/.exec(slug)?.[1]
  const number = Number(questionNumber)
  if (!questionNumber || number < 1 || number > 30) notFound()
  const testPack = pack as ThiHuongTestPack
  const questions = generateTestPackSet(testPack, number, randomUUID(), 10)
  const testAnswers = Object.fromEntries(questions.map(question => [question.id, question.expected]))
  const questionViews = questions.map(({ seed: _seed, expected: _expected, ...question }) => question)
  const baseHref = `/game/lop-1/tieng-viet/trang-nguyen/thi-huong/${testPack}`

  return <QuestionSixToThirtyQuiz
    questions={questionViews}
    testAnswers={testAnswers}
    testName={TEST_PACK_TITLES[testPack]}
    listHref={baseHref}
    description={`${TEST_PACK_DESCRIPTIONS[testPack]} Hiển thị 10 lượt xáo trộn để rà soát câu ${number}.`}
  />
}
