<script setup lang="ts">
import { AlertTriangle } from '@lucide/vue'
import { computed, ref, watch } from 'vue'

import BasePopup from '@/components/common/BasePopup.vue'
import {
  RESULT_STATUS_LABELS,
  SUBJECTIVE_GRADING_POINT_BADGE_CLASSES,
  SUBJECTIVE_GRADING_REASON_MESSAGES,
  SUBJECTIVE_REFERENCE_ANSWER_TABS,
  type SubjectiveReferenceAnswerMode,
} from '@/constants/practice'
import { questionTypeLabels } from '@/generated/domain-values'
import type { PracticeResultQuestion } from '@/types'
import {
  formatQuestionText,
  getSubjectiveReferenceAnswer,
  isChoiceQuestionType,
} from '@/utils/practice/question'

const selectedQuestion = defineModel<PracticeResultQuestion | null>({ default: null })
const detailOpen = computed({
  get: () => selectedQuestion.value !== null,
  set: (open: boolean) => {
    if (!open) selectedQuestion.value = null
  },
})

const answerMode = ref<SubjectiveReferenceAnswerMode>('standard')

const isSubjective = computed(() =>
  Boolean(selectedQuestion.value && !isChoiceQuestionType(selectedQuestion.value.questionType)),
)

const activeTabMeta = computed(
  () =>
    SUBJECTIVE_REFERENCE_ANSWER_TABS.find((tab) => tab.value === answerMode.value) ??
    SUBJECTIVE_REFERENCE_ANSWER_TABS[0]!,
)

const displayedReferenceAnswer = computed(() =>
  getSubjectiveReferenceAnswer(selectedQuestion.value, answerMode.value),
)

watch(
  () => selectedQuestion.value?.id,
  () => {
    answerMode.value = 'standard'
  },
  { immediate: true },
)
</script>

<template>
  <BasePopup v-model="detailOpen" title="题目详情">
    <template v-if="selectedQuestion">
      <div class="flex items-center justify-between gap-3">
        <span class="text-xs leading-snug text-base-content/55">
          第 {{ selectedQuestion.index }} 题 ·
          {{ questionTypeLabels[selectedQuestion.questionType] }}
        </span>
        <span
          class="rounded-full px-2.5 py-0.5 text-[11px] font-medium"
          :class="{
            'bg-success/10 text-success': selectedQuestion.status === 'correct',
            'bg-error/10 text-error': selectedQuestion.status === 'wrong',
            'bg-base-200/75 text-base-content/55 dark:bg-base-300/50':
              selectedQuestion.status === 'unanswered',
            'bg-secondary/10 text-secondary': selectedQuestion.status === 'pending',
            'bg-primary/10 text-primary': selectedQuestion.status === 'graded',
          }"
        >
          {{ RESULT_STATUS_LABELS[selectedQuestion.status] }}
        </span>
      </div>

      <h3
        class="mt-3 whitespace-pre-line break-words text-sm font-medium leading-relaxed text-base-content"
      >
        {{ formatQuestionText(selectedQuestion.title) }}
      </h3>

      <dl
        v-if="!isSubjective"
        class="mt-4 divide-y divide-base-content/[0.06] overflow-hidden rounded-xl bg-base-200/65 dark:divide-base-content/[0.08] dark:bg-base-300/45"
      >
        <div class="grid grid-cols-[5rem_minmax(0,1fr)] items-baseline gap-3 px-3.5 py-2.5">
          <dt class="text-xs font-medium text-base-content/55">我的答案</dt>
          <dd
            class="min-w-0 whitespace-pre-wrap break-words text-sm font-medium"
            :class="
              !selectedQuestion.userAnswer
                ? 'text-base-content/30'
                : selectedQuestion.status === 'wrong'
                  ? 'text-error'
                  : 'text-base-content'
            "
          >
            {{ selectedQuestion.userAnswer || '未作答' }}
          </dd>
        </div>
        <div class="grid grid-cols-[5rem_minmax(0,1fr)] items-baseline gap-3 px-3.5 py-2.5">
          <dt class="text-xs font-medium text-base-content/55">正确答案</dt>
          <dd
            class="min-w-0 whitespace-pre-wrap break-words text-sm font-medium"
            :class="selectedQuestion.correctAnswer ? 'text-success' : 'text-base-content/30'"
          >
            {{ selectedQuestion.correctAnswer || '待批阅' }}
          </dd>
        </div>
      </dl>

      <div v-else class="mt-4 space-y-2.5 rounded-xl bg-base-200/65 p-3.5 dark:bg-base-300/45">
        <div>
          <span class="block text-xs font-medium text-base-content/55">我的答案</span>
          <textarea
            v-if="selectedQuestion.userAnswer"
            :value="formatQuestionText(selectedQuestion.userAnswer)"
            readonly
            rows="3"
            aria-label="我的答案"
            class="mt-1.5 w-full resize-none rounded-lg border border-base-content/[0.08] bg-base-100/90 px-2.5 py-2 text-xs leading-relaxed text-base-content/70 focus:outline-none dark:border-base-content/[0.1] dark:bg-base-200/85"
          ></textarea>
          <p
            v-else
            class="mt-1.5 rounded-lg bg-base-100/70 px-2.5 py-1.5 text-xs text-base-content/30 dark:bg-base-200/70"
          >
            未作答
          </p>
        </div>

        <div>
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-medium text-base-content/55">
              {{ activeTabMeta.label }}
            </span>
            <div
              class="flex shrink-0 rounded-lg bg-base-100/85 p-0.5 text-[11px] dark:bg-base-200/85"
              role="group"
              aria-label="答案版本切换"
            >
              <button
                v-for="tab in SUBJECTIVE_REFERENCE_ANSWER_TABS"
                :key="tab.value"
                type="button"
                class="rounded-md px-2 py-0.5 transition-all duration-150"
                :class="
                  answerMode === tab.value
                    ? tab.value === 'standard'
                      ? 'bg-base-200 font-semibold text-base-content dark:bg-base-300'
                      : 'bg-primary/12 font-semibold text-primary'
                    : 'font-medium text-base-content/55'
                "
                :aria-pressed="answerMode === tab.value"
                @click="answerMode = tab.value"
              >
                {{ tab.label }}
              </button>
            </div>
          </div>
          <textarea
            v-if="displayedReferenceAnswer"
            :value="displayedReferenceAnswer"
            readonly
            :rows="activeTabMeta.rows"
            :aria-label="activeTabMeta.label"
            class="mt-1.5 w-full resize-none rounded-lg border border-success/20 bg-base-100/90 px-2.5 py-2 text-xs leading-relaxed text-success focus:outline-none dark:bg-base-200/85"
          ></textarea>
          <p
            v-else
            class="mt-1.5 rounded-lg bg-base-100/70 px-2.5 py-1.5 text-xs text-base-content/30 dark:bg-base-200/70"
          >
            {{ activeTabMeta.emptyText }}
          </p>
        </div>
      </div>

      <div
        v-if="selectedQuestion.subjectiveGrading"
        class="mt-4 rounded-xl bg-base-200/65 p-3.5 dark:bg-base-300/45"
      >
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <h4 class="text-xs font-semibold text-base-content">采分点判分</h4>
            <span
              v-if="selectedQuestion.subjectiveGrading.totalPoints > 0"
              class="text-[11px] tabular-nums text-base-content/55"
            >
              命中 {{ selectedQuestion.subjectiveGrading.hitCount }}/{{
                selectedQuestion.subjectiveGrading.totalPoints
              }}
            </span>
          </div>
          <span class="text-xs font-semibold tabular-nums text-primary">
            {{ selectedQuestion.subjectiveGrading.score }} /
            {{ selectedQuestion.subjectiveGrading.maxScore }} 分
          </span>
        </div>

        <p
          v-if="selectedQuestion.subjectiveGrading.reason"
          class="mt-2.5 flex items-center gap-1.5 rounded-lg bg-warning/10 px-2.5 py-1.5 text-xs leading-snug text-warning dark:bg-warning/15"
        >
          <AlertTriangle :size="14" class="shrink-0" aria-hidden="true" />
          <span>{{
            SUBJECTIVE_GRADING_REASON_MESSAGES[selectedQuestion.subjectiveGrading.reason]
          }}</span>
        </p>

        <div
          v-if="selectedQuestion.subjectiveGrading.points.length > 0"
          class="mt-2.5 flex flex-wrap items-center gap-1.5"
        >
          <span class="text-[11px] font-medium tabular-nums text-base-content/55">
            要点 {{ selectedQuestion.subjectiveGrading.hitCount }}/{{
              selectedQuestion.subjectiveGrading.totalPoints
            }}
          </span>
          <span
            v-for="point in selectedQuestion.subjectiveGrading.points"
            :key="point.id"
            class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium"
            :class="SUBJECTIVE_GRADING_POINT_BADGE_CLASSES[point.status]"
          >
            {{ point.label }}
          </span>
        </div>
      </div>

      <div
        v-if="!isSubjective"
        class="mt-4 border-t border-base-content/[0.06] pt-3.5 dark:border-base-content/[0.08]"
      >
        <h4 class="text-sm font-semibold text-base-content">题目解析</h4>
        <p
          v-if="selectedQuestion.explanation"
          class="mt-1.5 whitespace-pre-line break-words text-sm leading-relaxed text-base-content/70"
        >
          {{ formatQuestionText(selectedQuestion.explanation) }}
        </p>
        <p v-else class="mt-1.5 text-xs leading-snug text-base-content/55">暂无解析</p>
      </div>
    </template>
  </BasePopup>
</template>
