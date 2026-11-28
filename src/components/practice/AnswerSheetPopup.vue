<script setup lang="ts">
import { Trash2 } from '@lucide/vue'
import { computed, nextTick, ref } from 'vue'

import BasePopup from '@/components/common/BasePopup.vue'
import type { PracticeAnswerRecord, QuestionListItem } from '@/types'
import { isSelectiveGroup, type AnswerSheetGroup } from '@/utils/practice/paper'
import {
  getReferenceAnswer,
  isAnswerCorrect,
  isChoiceQuestionType,
} from '@/utils/practice/question'

/** 答题卡：完整题号按题型连续展示，仅题号区滚动。 */
const props = defineProps<{
  questions: QuestionListItem[]
  groups: AnswerSheetGroup[]
  currentIndex: number
  answerRecords: Record<string, PracticeAnswerRecord>
  answeredCount: number
  correctCount: number
  wrongCount: number
  /** 收藏/错题纯刷题模式不显示交卷按钮 */
  showSubmit: boolean
  /** 真实题集提供清除记录，收藏/错题练习不显示 */
  showClear: boolean
  /** 无本地作答或交卷中时禁用清除 */
  clearDisabled: boolean
}>()

const emit = defineEmits<{
  select: [index: number]
  submit: []
  clear: []
}>()

const model = defineModel<boolean>({ default: false })

const contentRef = ref<HTMLElement | null>(null)

const unansweredCount = computed(() => Math.max(0, props.questions.length - props.answeredCount))
const ungradedCount = computed(() =>
  Math.max(0, props.answeredCount - props.correctCount - props.wrongCount),
)
const visibleGroups = computed(() => props.groups.filter((group) => group.questions.length > 0))

function questionResultLabel(question: QuestionListItem) {
  const record = props.answerRecords[question.id]
  if (!record) return '未答'
  if (!isChoiceQuestionType(question.questionType) || !getReferenceAnswer(question)) return '已答'
  return isAnswerCorrect(record, question) ? '正确' : '错误'
}

function questionResultClasses(question: QuestionListItem, current: boolean) {
  const record = props.answerRecords[question.id]
  let content = 'bg-base-100 text-base-content/70'
  let border = 'border-base-300'
  if (record) {
    if (!isChoiceQuestionType(question.questionType) || !getReferenceAnswer(question)) {
      content = 'bg-secondary/10 text-secondary'
      border = 'border-secondary/30'
    } else if (isAnswerCorrect(record, question)) {
      content = 'bg-success/10 text-success font-semibold'
      border = 'border-transparent'
    } else {
      content = 'bg-error/10 text-error font-semibold'
      border = 'border-transparent'
    }
  }
  // 当前题直接替换圆圈自身边框，不在外侧再叠一圈。
  return `${content} ${current ? 'border-primary' : border}`
}

function groupAnsweredCount(group: AnswerSheetGroup) {
  return group.questions.filter((question) => Boolean(props.answerRecords[question.id])).length
}

function groupHeaderText(group: AnswerSheetGroup) {
  if (!isSelectiveGroup(group)) return `${group.label} · ${group.questions.length}题`
  const answered = groupAnsweredCount(group)
  const scorePart =
    typeof group.perScore === 'number' && group.perScore > 0
      ? ` · 满分${Math.round(group.answerCount! * group.perScore * 100) / 100}分`
      : ''
  return `${group.label} · 任选${group.answerCount}题（共${group.questions.length}题${scorePart}）· 已答${answered}/${group.answerCount}`
}

async function scrollToCurrentQuestion() {
  await nextTick()
  const content = contentRef.value
  const current = content?.querySelector<HTMLElement>('[aria-current="step"]')
  if (!content || !current) return
  // 只滚动题号区，不改变被遮罩的作答页位置。
  const currentRect = current.getBoundingClientRect()
  const contentRect = content.getBoundingClientRect()
  content.scrollTop = Math.max(
    0,
    currentRect.top - contentRect.top - (content.clientHeight - currentRect.height) / 2,
  )
}
</script>

<template>
  <BasePopup
    v-model="model"
    aria-label="答题进度"
    box-class="h-[min(65dvh,32rem)]"
    @opened="scrollToCurrentQuestion"
  >
    <template #header>
      <div
        class="flex min-h-12 shrink-0 items-center gap-2 border-b border-base-content/[0.06] px-4 py-2 text-xs tabular-nums text-base-content/55 dark:border-base-content/[0.08]"
      >
        <div class="flex flex-1 flex-wrap items-center gap-x-3 gap-y-1">
          <span class="flex items-center gap-1">
            <span class="size-1.5 rounded-full bg-success" aria-hidden="true"></span>
            对 {{ correctCount }}
          </span>
          <span class="flex items-center gap-1">
            <span class="size-1.5 rounded-full bg-error" aria-hidden="true"></span>
            错 {{ wrongCount }}
          </span>
          <span v-if="ungradedCount" class="flex items-center gap-1">
            <span class="size-1.5 rounded-full bg-secondary" aria-hidden="true"></span>
            已答 {{ ungradedCount }}
          </span>
          <span class="flex items-center gap-1">
            <span class="size-1.5 rounded-full border border-base-300" aria-hidden="true"></span>
            未答 {{ unansweredCount }}
          </span>
        </div>
        <button
          v-if="showClear"
          class="flex h-8 shrink-0 items-center gap-1 rounded-lg pl-2 text-xs font-medium text-base-content/70 transition-colors hover:text-error active:text-error disabled:pointer-events-none disabled:opacity-40"
          type="button"
          aria-label="清除本地作答记录"
          :disabled="clearDisabled"
          @click="emit('clear')"
        >
          <Trash2 :size="14" />
          清除记录
        </button>
      </div>
    </template>
    <template #body>
      <div
        ref="contentRef"
        class="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3"
        :class="!showSubmit ? 'pb-[calc(0.75rem+env(safe-area-inset-bottom))]' : ''"
      >
        <section v-for="group in visibleGroups" :key="group.key" :aria-label="group.label">
          <p class="mb-1.5 text-xs font-medium text-base-content/55">
            {{ groupHeaderText(group) }}
          </p>
          <div
            class="grid grid-cols-[repeat(auto-fill,minmax(1.75rem,1fr))] justify-items-center gap-x-1 gap-y-1.5"
          >
            <button
              v-for="(question, offset) in group.questions"
              :key="group.startIndex + offset"
              class="flex size-7 items-center justify-center rounded-full border text-xs font-medium tabular-nums transition-colors active:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              :class="questionResultClasses(question, currentIndex === group.startIndex + offset)"
              type="button"
              :aria-label="`第 ${group.startIndex + offset + 1} 题，${questionResultLabel(question)}`"
              :aria-current="currentIndex === group.startIndex + offset ? 'step' : undefined"
              @click="emit('select', group.startIndex + offset)"
            >
              {{ group.startIndex + offset + 1 }}
            </button>
          </div>
        </section>
      </div>
    </template>
    <template v-if="showSubmit" #footer>
      <button
        class="flex h-10 w-full items-center justify-center rounded-xl bg-primary text-sm font-medium text-primary-content transition-all duration-150 active:scale-[0.98] active:opacity-90 disabled:opacity-50"
        type="button"
        :disabled="questions.length === 0"
        @click="emit('submit')"
      >
        交卷
      </button>
    </template>
  </BasePopup>
</template>
