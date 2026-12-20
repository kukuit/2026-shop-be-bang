import QuestionOneQuiz from './QuestionOneQuiz'
import { QuestionTwoCard } from './QuestionTwo'
import { QuestionThreeCard } from './QuestionThree'
import { QuestionFourCard } from './QuestionFour'
import { QuestionFiveCard } from './QuestionFive'
import { QuestionSixToThirtyCard } from './QuestionSixToThirty'
import { generateThiHuongExam } from '../_exam/generate-exam'

export default function ThiHuongExamSession({ attemptId, startedInitially }: { attemptId: string; startedInitially: boolean }) {
  const exam = generateThiHuongExam(attemptId)

  return <QuestionOneQuiz
    key={attemptId}
    questions={[exam.questionOne]}
    mode="practice"
    examId={attemptId}
    startedInitially={startedInitially}
    questionSeeds={{ [exam.questionOne.id]: exam.examSeeds[1] }}
    additionalQuestions={exam.questionsSixToThirty.map(({ question, questionSeed }) => <QuestionSixToThirtyCard
      key={question.id}
      question={question}
      questionSeed={questionSeed}
    />)}
  >
    <QuestionTwoCard key={exam.questionTwo.id} question={exam.questionTwo} questionSeed={exam.examSeeds[2]} />
    <QuestionThreeCard key={exam.questionThree.id} question={exam.questionThree} questionSeed={exam.examSeeds[3]} />
    <QuestionFourCard key={exam.questionFour.id} question={exam.questionFour} questionSeed={exam.examSeeds[4]} />
    <QuestionFiveCard key={exam.questionFive.id} question={exam.questionFive} questionSeed={exam.examSeeds[5]} />
  </QuestionOneQuiz>
}
