import { fetchFavoritePractice } from '@/api/favorites'
import { fetchMistakePractice } from '@/api/mistakes'
import { fetchPaper } from '@/api/practice'
import type { CollectionGroupBy, PracticePaperLite, PracticeSource } from '@/types'

export type PracticeTarget =
  | { source: 'practice'; paperId: string }
  | { source: Exclude<PracticeSource, 'practice'>; groupBy: CollectionGroupBy; groupId: string }

/** 三种入口统一返回同构的作答内容，无需额外查科目或解包。 */
export async function fetchPracticeContent(target: PracticeTarget): Promise<{
  paper: PracticePaperLite
  favoriteQuestionIds: string[]
  canSubmit: boolean
}> {
  if (target.source !== 'practice') {
    const query =
      target.groupBy === 'paper' ? { paperId: target.groupId } : { subjectCode: target.groupId }
    const paper =
      target.source === 'favorites'
        ? await fetchFavoritePractice(query)
        : await fetchMistakePractice(query)
    return { paper, favoriteQuestionIds: [], canSubmit: false }
  }

  const paper = await fetchPaper(target.paperId)
  return {
    paper: {
      ...paper,
      sections: paper.sections.map((section) => ({
        ...section,
        items: section.items.map((question) => ({
          ...question,
          paperId: paper.id,
        })),
      })),
    },
    favoriteQuestionIds: [],
    canSubmit: true,
  }
}
