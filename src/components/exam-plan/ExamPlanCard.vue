<script setup lang="ts">
import { ChevronRight } from '@lucide/vue'
import { differenceInCalendarDays, parseISO } from 'date-fns'
import { computed } from 'vue'

import { provinceOptions } from '@/generated/domain-values'
import type { ExamPlan, ExamPlanSubject } from '@/types'
import { formatShanghaiDate } from '@/utils/date'

const props = withDefaults(
  defineProps<{
    plan: ExamPlan
    activeSubject?: ExamPlanSubject | null
  }>(),
  {
    activeSubject: null,
  },
)

const emit = defineEmits<{
  'edit-exam-plan': []
}>()

const provinceName = computed(
  () => provinceOptions.find((province) => province.code === props.plan.provinceCode)?.name ?? '',
)

const majorMetaText = computed(() =>
  [provinceName.value, props.plan.major.educationLevel, props.plan.majorCode]
    .filter(Boolean)
    .join(' · '),
)

const activeNextExam = computed(() => props.activeSubject?.nextExam ?? props.plan.nextExam ?? null)

const nextExamDate = computed(() => {
  const dateValue = activeNextExam.value?.examDate
  if (!dateValue) return null
  const parsedDate = parseISO(dateValue)
  return Number.isNaN(parsedDate.getTime()) ? null : parsedDate
})

const daysUntilExam = computed(() => {
  if (!nextExamDate.value) return null
  return Math.max(0, differenceInCalendarDays(nextExamDate.value, parseISO(formatShanghaiDate())))
})

const countdownText = computed(() => {
  const days = daysUntilExam.value
  if (days === null) return null
  return days === 0 ? '今天开考' : days === 1 ? '明天开考' : `距考 ${days} 天`
})

const examDateText = computed(() =>
  nextExamDate.value ? (activeNextExam.value?.examDate ?? '') : '',
)
</script>

<template>
  <button
    type="button"
    aria-label="调整报考专业与考试计划"
    class="flex w-full items-center justify-between gap-3 rounded-2xl bg-base-100/90 px-4 py-3 text-left transition-all duration-150 active:scale-[0.99] active:bg-base-200/70 dark:bg-base-200/95 dark:active:bg-base-300/60"
    @click="emit('edit-exam-plan')"
  >
    <div class="min-w-0 flex-1">
      <div class="flex items-center gap-2">
        <h2 class="truncate text-base font-semibold leading-snug tracking-tight text-base-content">
          {{ plan.major.name }}
        </h2>
        <span
          class="shrink-0 rounded-md bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium leading-none text-primary dark:bg-primary/15"
        >
          计划
        </span>
      </div>
      <p
        v-if="majorMetaText"
        class="mt-1 truncate text-xs leading-snug tabular-nums text-base-content/55"
      >
        {{ majorMetaText }}
      </p>
    </div>

    <div class="flex shrink-0 items-center gap-1.5">
      <div class="text-right">
        <template v-if="countdownText">
          <p class="text-sm font-semibold leading-snug tabular-nums text-primary">
            {{ countdownText }}
          </p>
          <p
            v-if="examDateText"
            class="mt-0.5 text-[11px] leading-snug tabular-nums text-base-content/55"
          >
            {{ examDateText }}
          </p>
        </template>
        <p v-else class="text-xs font-medium leading-snug text-base-content/55">考试时间：无安排</p>
      </div>
      <ChevronRight :size="15" class="shrink-0 text-base-content/30" aria-hidden="true" />
    </div>
  </button>
</template>
