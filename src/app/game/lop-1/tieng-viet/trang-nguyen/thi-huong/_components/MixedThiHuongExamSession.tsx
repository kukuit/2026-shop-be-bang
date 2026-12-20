import QuestionOneQuiz from './QuestionOneQuiz'
import { QuestionSixToThirtyCard } from './QuestionSixToThirty'
import { generateMixedThiHuongExam } from '../_exam/generate-exam'

export default function MixedThiHuongExamSession({ attemptId, startedInitially }: { attemptId: string; startedInitially: boolean }) {
  const exam = generateMixedThiHuongExam(attemptId)
  const questions = exam.questions.map(({ questionSeed: _questionSeed, question: { seed: _seed, expected: _expected, ...question } }) => ({
    question,
    questionSeed: _questionSeed,
  }))

  return <QuestionOneQuiz
    key={attemptId}
    questions={[]}
    mode="practice"
    examId={attemptId}
    startedInitially={startedInitially}
    introTitle="Thi Hương · Đề trộn Test 1–5"
    introDescription="30 câu chọn ngẫu nhiên từ Test 1–5, xáo trộn riêng trong 6 nhóm 5 câu · 30 phút · 10 điểm mỗi câu đúng."
    additionalQuestions={questions.map(({ question, questionSeed }) => <QuestionSixToThirtyCard
      key={question.id}
      question={question}
      questionSeed={questionSeed}
    />)}
  />
}
