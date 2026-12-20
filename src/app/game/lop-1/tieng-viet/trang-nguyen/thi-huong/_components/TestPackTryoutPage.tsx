import { randomUUID } from 'node:crypto'
import { notFound } from 'next/navigation'
import { generateTestPackQuestion, type ThiHuongTestPack } from '../_exam/test-packs'
import TestPackTryout from './TestPackTryout'

const PACKS: readonly ThiHuongTestPack[] = ['test2', 'test3', 'test4', 'test5']

export default function TestPackTryoutPage({ pack }: { pack: string }) {
  if (!PACKS.includes(pack as ThiHuongTestPack)) notFound()
  const testPack = pack as ThiHuongTestPack
  const questions = Array.from({ length: 30 }, (_, index) => generateTestPackQuestion(testPack, index + 1, randomUUID()))
  const questionViews = questions.map(({ seed: _seed, ...question }) => question)
  return <TestPackTryout pack={testPack} questions={questionViews} />
}
