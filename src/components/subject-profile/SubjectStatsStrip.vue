<script setup lang="ts">
import { ChevronRight } from '@lucide/vue'
import { computed } from 'vue'

import { SUBJECT_PRACTICE_STATS } from '@/constants/practice'

const props = defineProps<{
  todayAnswered: number | null
  weeklyAnswered: number | null
  unresolvedMistakes: number | null
  improvementCount: number | null
}>()

const emit = defineEmits<{
  'open-mistakes': []
}>()

const stats = computed(() => {
  const values = {
    todayAnswered: props.todayAnswered,
    unresolvedMistakes: props.unresolvedMistakes,
    weeklyAnswered: props.weeklyAnswered,
    improvementCount: props.improvementCount,
  }
  return SUBJECT_PRACTICE_STATS.map((stat) => {
    const raw = values[stat.key]
    return {
      ...stat,
      raw,
      isEmpty: raw === null,
      value: raw === null ? '—' : String(raw),
    }
  })
})
</script>

<template>
  <!-- 4 列通栏指标带：首页画像卡与评估诊断弹窗复用 -->
  <div
    class="grid grid-cols-4 divide-x divide-base-content/[0.06] border-t border-base-content/[0.06] text-center dark:divide-base-content/[0.08] dark:border-base-content/[0.08]"
  >
    <template v-for="stat in stats" :key="stat.key">
      <button
        v-if="stat.key === 'unresolvedMistakes' && stat.raw && stat.raw > 0"
        type="button"
        class="flex min-w-0 flex-col items-center justify-center px-1 py-3 transition-colors active:bg-base-200/60 dark:active:bg-base-300/45"
        aria-label="查看待纠错题目"
        @click="emit('open-mistakes')"
      >
        <span class="text-base font-semibold leading-none tabular-nums text-primary">
          {{ stat.value }}
        </span>
        <span
          class="mt-1.5 inline-flex max-w-full items-center gap-0.5 text-[11px] font-medium leading-none text-base-content/55"
        >
          <span class="truncate">{{ stat.label }}</span>
          <ChevronRight :size="11" class="shrink-0 text-primary/70" aria-hidden="true" />
        </span>
      </button>
      <div v-else class="flex min-w-0 flex-col items-center justify-center px-1 py-3">
        <span
          class="leading-none"
          :class="
            stat.isEmpty
              ? 'text-sm font-medium text-base-content/30'
              : 'text-base font-semibold tabular-nums text-base-content'
          "
          :aria-label="stat.isEmpty ? '暂无数据' : undefined"
        >
          {{ stat.value }}
        </span>
        <span
          class="mt-1.5 max-w-full truncate text-[11px] font-medium leading-none text-base-content/55"
        >
          {{ stat.label }}
        </span>
      </div>
    </template>
  </div>
</template>
