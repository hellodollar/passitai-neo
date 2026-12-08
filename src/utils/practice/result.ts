import type {
  PaperDetail,
  PaperQuestion,
  PracticeResultQuestionStatus,
  PracticeResultSection,
  PracticeSubmission,
  PracticeSubmissionResult,
  SubjectiveSelfGradeRating,
} from '@/types'

import {
  formatChoiceAnswerDisplay,
  getCorrectOptionValues,
  getPreviewOptions,
  getQuestionOptions,
  isAnswerCorrect,
  isChoiceQuestionType,
  parseQuestionTitle,
  resolveOptionValues,
} from './question'

const SELF_GRADE_MULTIPLIER: Record<SubjectiveSelfGradeRating, number> = {
  mastered: 1,
  partial: 0.5,
  missed: 0,
}

function questionStatus(
  item: PaperQuestion,
  userAnswer: string,
  subjectiveGraded: boolean,
  hasQuestionGrading: boolean,
): PracticeResultQuestionStatus {
  if (!userAnswer) return 'unanswered'
  if (!isChoiceQuestionType(item.type) || !item.correctAnswer) {
    return subjectiveGraded || hasQuestionGrading ? 'graded' : 'pending'
  }
  return isAnswerCorrect(
    { questionId: item.id, text: userAnswer, values: [userAnswer] },
    { ...item, questionType: item.type },
  )
    ? 'correct'
    : 'wrong'
}

/** 用本次交卷和题集快照构造页面报告，不请求或写入服务端。 */
export function buildSubmissionResult(
  paper: PaperDetail,
  submission: PracticeSubmission,
  subjectName: string,
): PracticeSubmissionResult {
  const subjectiveGraded = submission.subjectiveScore !== null
  let index = 0
  const sections: PracticeResultSection[] = paper.sections.map((section) => ({
    name: section.name,
    questionType: section.questionType,
    perScore: section.perScore,
    answerCount: section.answerCount,
    questionIds: section.items.map((item) => item.id),
  }))

  const questions = paper.sections.flatMap((group, sectionIndex) =>
    group.items.map((item) => {
      index += 1
      const answer = submission.userAnswers[item.id]
      const userAnswer = Array.isArray(answer) ? answer.join('、') : (answer ?? '')
      const subjectiveGrading = submission.subjectiveGrading?.[item.id]
      const question = { ...item, questionType: item.type }
      const isChoice = isChoiceQuestionType(item.type)
      const availableOptions = isChoice ? getQuestionOptions(question) : []
      const options =
        availableOptions.length === 0 && item.type === 'judge'
          ? getPreviewOptions(item.type)
          : availableOptions
      const chosen = options.length ? resolveOptionValues(userAnswer, question, options) : []
      const correct = options.length ? getCorrectOptionValues(question, options) : []
      const displayUserAnswer =
        item.type === 'judge'
          ? formatChoiceAnswerDisplay(userAnswer, question, options) || userAnswer
          : userAnswer
      const displayCorrectAnswer =
        item.type === 'judge'
          ? formatChoiceAnswerDisplay(item.correctAnswer, question, options) || item.correctAnswer
          : item.correctAnswer
      return {
        id: item.id,
        index,
        title: isChoice ? parseQuestionTitle(question).title : item.title,
        questionType: item.type,
        sectionIndex,
        userAnswer: displayUserAnswer,
        correctAnswer: displayCorrectAnswer,
        options: options.map(({ label, text, value }) => ({
          label,
          text,
          chosen: chosen.includes(value),
          correct: correct.includes(value),
        })),
        aiAnswer: item.aiAnswer ?? undefined,
        aiMemoAnswer: item.aiMemoAnswer ?? undefined,
        explanation: item.explanation ?? undefined,
        status: questionStatus(item, userAnswer, subjectiveGraded, Boolean(subjectiveGrading)),
        subjectiveGrading,
      }
    }),
  )

  const correctCount = questions.filter((question) => question.status === 'correct').length
  const wrongCount = questions.filter((question) => question.status === 'wrong').length
  const unansweredCount = questions.filter((question) => question.status === 'unanswered').length
  const totalCount = questions.length
  const gradedCount = correctCount + wrongCount

  return {
    submissionId: submission.id,
    subjectCode: submission.subjectCode || paper.subjectCode,
    paperId: paper.id,
    paperName: submission.paperName || paper.name,
    subjectName,
    objectiveScore: submission.objectiveScore,
    subjectiveScore: submission.subjectiveScore,
    score: submission.score,
    totalCount,
    answeredCount: totalCount - unansweredCount,
    correctCount,
    wrongCount,
    unansweredCount,
    accuracy: gradedCount > 0 ? Math.round((correctCount / gradedCount) * 100) : 0,
    elapsedSeconds: submission.durationSeconds ?? undefined,
    submittedAt: submission.createdAt || undefined,
    sections,
    questions,
  }
}

/** 自评有任一主观题未设置分值时，服务端按总题数均分。 */
export function estimateSubjectiveSelfGrade(
  result: Pick<
    PracticeSubmissionResult,
    'totalCount' | 'objectiveScore' | 'sections' | 'questions'
  >,
  ratings: Record<string, SubjectiveSelfGradeRating>,
): { subjectiveScore: number; totalScore: number | null } {
  const fallbackUnitScore = 100 / Math.max(1, result.totalCount)
  const sections =
    result.sections && result.sections.length > 0
      ? result.sections
      : [
          {
            name: '主观题',
            questionIds: result.questions.map((question) => question.id),
          },
        ]
  const questionById = new Map(result.questions.map((question) => [question.id, question]))
  const allSubjectiveScored = sections.every(
    (section) =>
      !section.questionIds.some((id) => {
        const question = questionById.get(id)
        return question && !isChoiceQuestionType(question.questionType)
      }) ||
      (typeof section.perScore === 'number' && section.perScore > 0),
  )

  let totalSubjective = 0
  for (const section of sections) {
    const unitScore = allSubjectiveScored
      ? (section.perScore ?? fallbackUnitScore)
      : fallbackUnitScore
    const scores: number[] = []
    for (const questionId of section.questionIds) {
      const question = questionById.get(questionId)
      const rating = ratings[questionId]
      if (
        !question ||
        !rating ||
        isChoiceQuestionType(question.questionType) ||
        !question.userAnswer
      ) {
        continue
      }
      scores.push(unitScore * SELF_GRADE_MULTIPLIER[rating])
    }
    scores.sort((a, b) => b - a)
    const capCount =
      allSubjectiveScored && typeof section.answerCount === 'number' && section.answerCount > 0
        ? Math.min(section.answerCount, section.questionIds.length)
        : section.questionIds.length
    for (const score of scores.slice(0, capCount)) {
      totalSubjective += score
    }
  }

  const subjectiveScore = Math.round(totalSubjective * 10) / 10
  const totalScore =
    result.objectiveScore !== null
      ? Math.round((result.objectiveScore + subjectiveScore) * 10) / 10
      : null
  return { subjectiveScore, totalScore }
}
