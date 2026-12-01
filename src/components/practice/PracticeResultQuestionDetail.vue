<script setup lang="ts">
import { AlertTriangle, CircleCheck, CircleX } from '@lucide/vue'
import { computed, ref } from 'vue'

import {
  SUBJECTIVE_GRADING_POINT_BADGE_CLASSES,
  SUBJECTIVE_GRADING_REASON_MESSAGES,
  SUBJECTIVE_REFERENCE_ANSWER_TABS,
  type SubjectiveReferenceAnswerMode,
} from '@/constants/practice'
import type { PracticeResultQuestion, SubjectiveGradingPointStatus } from '@/types'
import {
  formatQuestionText,
  getSubjectiveReferenceAnswer,
  isChoiceQuestionType,
} from '@/utils/practice/question'

const props = defineProps<{ question: PracticeResultQuestion }>()
const answerMode = ref<SubjectiveReferenceAnswerMode>('standard')
const isChoice = computed(() => isChoiceQuestionType(props.question.questionType))
const isMultiple = computed(() => props.question.questionType === 'multiple')
const grading = computed(() => props.question.subjectiveGrading)
const userAnswer = computed(() => formatQuestionText(props.question.userAnswer))
const referenceAnswer = computed(() =>
  getSubjectiveReferenceAnswer(props.question, answerMode.value),
)

const pointLabels: Record<SubjectiveGradingPointStatus, string> = {
  full: '命中',
  partial: '部分命中',
  miss: '未命中',
}

function optionBadgeClasses(option: { chosen: boolean; correct: boolean }) {
  if (option.correct) return 'bg-success/10 text-success dark:bg-success/15'
  if (option.chosen && !option.correct && props.question.correctAnswer) {
    return 'bg-error/10 text-error dark:bg-error/15'
  }
  if (option.chosen) return 'bg-primary/10 text-primary dark:bg-primary/15'
  return 'bg-base-200/75 text-base-content/70 dark:bg-base-300/50'
}
</script>

<template>
  <template v-if="isChoice">
    <dl
      class="grid grid-cols-2 divide-x divide-base-content/[0.06] rounded-xl bg-base-200/65 dark:divide-base-content/[0.08] dark:bg-base-300/45"
    >
      <div class="min-w-0 px-3.5 py-2.5">
        <dt class="text-xs font-medium text-base-content/55">我的答案</dt>
        <dd
          class="mt-1 text-sm font-semibold wrap-anywhere"
          :class="
            !userAnswer
              ? 'text-base-content/30'
              : question.status === 'wrong'
                ? 'text-error'
                : 'text-base-content'
          "
        >
          {{ userAnswer || '—' }}
        </dd>
      </div>
      <div class="min-w-0 px-3.5 py-2.5">
        <dt class="text-xs font-medium text-base-content/55">正确答案</dt>
        <dd
          class="mt-1 text-sm font-semibold wrap-anywhere"
          :class="question.correctAnswer ? 'text-success' : 'text-base-content/30'"
        >
          {{ question.correctAnswer || '暂无答案' }}
        </dd>
      </div>
    </dl>

    <ul
      v-if="question.options?.length"
      class="mt-3 divide-y divide-base-content/[0.06] dark:divide-base-content/[0.08]"
    >
      <li
        v-for="option in question.options"
        :key="option.label"
        class="flex items-start gap-2.5 py-2.5 text-sm leading-snug"
      >
        <span
          class="grid size-6 shrink-0 place-items-center text-xs font-semibold"
          :class="[isMultiple ? 'rounded-md' : 'rounded-full', optionBadgeClasses(option)]"
          >{{ option.label }}</span
        >
        <span class="min-w-0 flex-1 whitespace-pre-wrap wrap-anywhere text-base-content">{{
          option.text
        }}</span>
        <CircleCheck
          v-if="option.correct"
          :size="16"
          class="mt-0.5 shrink-0 text-success"
          aria-hidden="true"
        />
        <CircleX
          v-else-if="option.chosen && question.correctAnswer"
          :size="16"
          class="mt-0.5 shrink-0 text-error"
          aria-hidden="true"
        />
        <span v-if="option.correct" class="sr-only">正确答案</span>
        <span v-if="option.chosen" class="sr-only">我的选择</span>
      </li>
    </ul>

    <section
      class="mt-4 border-t border-base-content/[0.06] pt-3.5 dark:border-base-content/[0.08]"
    >
      <h4 class="text-sm font-semibold text-base-content">题目解析</h4>
      <p
        v-if="formatQuestionText(question.explanation)"
        class="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed wrap-anywhere text-base-content/70"
      >
        {{ formatQuestionText(question.explanation) }}
      </p>
      <p v-else class="mt-1.5 text-xs leading-snug text-base-content/55">暂无解析</p>
    </section>
  </template>

  <template v-else>
    <div class="grid gap-2.5 lg:grid-cols-2">
      <section class="min-w-0 rounded-xl bg-base-200/65 p-3.5 dark:bg-base-300/45">
        <h4 class="flex min-h-7 items-center text-xs font-medium text-base-content/55">我的答案</h4>
        <p
          class="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed wrap-anywhere"
          :class="userAnswer ? 'text-base-content' : 'text-base-content/30'"
        >
          {{ userAnswer || '未作答' }}
        </p>
      </section>
      <section class="min-w-0 rounded-xl bg-primary/[0.06] p-3.5 dark:bg-primary/[0.12]">
        <div
          v-if="question.aiMemoAnswer"
          role="group"
          aria-label="答案版本"
          class="inline-flex rounded-lg bg-base-100/75 p-0.5 dark:bg-base-200/75"
        >
          <button
            v-for="tab in SUBJECTIVE_REFERENCE_ANSWER_TABS"
            :key="tab.value"
            type="button"
            class="h-7 rounded-md px-2.5 text-xs transition-all duration-150 active:scale-[0.97]"
            :class="
              answerMode === tab.value
                ? 'bg-base-100 font-semibold text-primary dark:bg-base-200'
                : 'font-medium text-base-content/55'
            "
            :aria-pressed="answerMode === tab.value"
            @click="answerMode = tab.value"
          >
            {{ tab.label }}
          </button>
        </div>
        <h4 v-else class="flex min-h-7 items-center text-xs font-semibold text-primary">
          参考答案
        </h4>
        <p
          class="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed wrap-anywhere"
          :class="referenceAnswer ? 'text-base-content' : 'text-base-content/30'"
        >
          {{ referenceAnswer || '暂无参考答案' }}
        </p>
      </section>
    </div>

    <section
      v-if="grading"
      class="mt-4 border-t border-base-content/[0.06] pt-3.5 dark:border-base-content/[0.08]"
    >
      <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div class="flex items-center gap-2">
          <h4 class="text-sm font-semibold text-base-content">自动判分</h4>
          <span
            v-if="grading.rubricSource === 'fallback'"
            class="rounded-full bg-info/10 px-2 py-0.5 text-[11px] font-medium text-info dark:bg-info/15"
          >
            本地初评
          </span>
        </div>
        <p class="flex flex-wrap items-baseline gap-x-3 text-xs tabular-nums text-base-content/55">
          <span v-if="grading.totalPoints"
            >命中 {{ grading.hitCount }}/{{ grading.totalPoints }} 项</span
          >
          <strong class="text-sm font-semibold text-primary"
            >{{ grading.score }}/{{ grading.maxScore }} 分</strong
          >
        </p>
      </div>
      <p
        v-if="grading.reason && grading.reason !== 'empty'"
        class="mt-2.5 flex items-center gap-2 rounded-xl bg-warning/10 px-3 py-2 text-xs leading-snug text-warning dark:bg-warning/15"
      >
        <AlertTriangle :size="15" class="shrink-0" aria-hidden="true" />
        <span>{{ SUBJECTIVE_GRADING_REASON_MESSAGES[grading.reason] }}</span>
      </p>
      <ul
        v-if="grading.points.length"
        class="mt-1.5 divide-y divide-base-content/[0.06] dark:divide-base-content/[0.08]"
      >
        <li
          v-for="point in grading.points"
          :key="point.id"
          class="flex items-start justify-between gap-3 py-2.5 text-sm leading-snug"
        >
          <span class="min-w-0 wrap-anywhere text-base-content">{{ point.label }}</span>
          <span
            class="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium"
            :class="SUBJECTIVE_GRADING_POINT_BADGE_CLASSES[point.status]"
          >
            {{ pointLabels[point.status] }}
          </span>
        </li>
      </ul>
    </section>
  </template>
</template>
