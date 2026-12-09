<script setup lang="ts">
import { AlertTriangle, ChevronRight, History } from '@lucide/vue'
import { computed, onBeforeUnmount, ref, watch } from 'vue'

import { fetchSubjectEvaluations } from '@/api/subject-profile'
import { useAuthStore } from '@/stores/auth'
import type { UserSubjectEvaluation } from '@/types'
import { formatShanghaiDateTime } from '@/utils/date'
import { formatProfileScore } from '@/utils/home-stats'
import { createSessionGuard } from '@/utils/session-guard'

const props = withDefaults(
  defineProps<{
    subjectCode: string
    activeId?: string
  }>(),
  {
    activeId: '',
  },
)

const emit = defineEmits<{
  select: [item: UserSubjectEvaluation]
}>()

const HISTORY_LIMIT = 10

const auth = useAuthStore()
const items = ref<UserSubjectEvaluation[]>([])
const total = ref(0)
const page = ref(0)
const loading = ref(false)
const error = ref(false)
const guard = createSessionGuard(() => auth.session?.token)

const hasMore = computed(() => items.value.length < total.value)

function scoreDelta(index: number) {
  const current = items.value[index]
  const previous = items.value[index + 1]
  if (!current || !previous) return null
  const delta = Math.round((current.estimatedScore - previous.estimatedScore) * 10) / 10
  return delta === 0 ? null : delta
}

async function loadPage(targetPage = 1) {
  if (!props.subjectCode || !auth.session?.token) {
    guard.reset()
    items.value = []
    total.value = 0
    page.value = 0
    loading.value = false
    error.value = false
    return
  }
  if (loading.value && targetPage > 1) return

  const code = props.subjectCode
  const { signal, isCurrent } = guard.start()
  loading.value = true
  error.value = false
  try {
    const res = await fetchSubjectEvaluations(
      code,
      { page: targetPage, limit: HISTORY_LIMIT },
      signal,
    )
    if (!isCurrent() || code !== props.subjectCode) return
    if (targetPage === 1) {
      items.value = res.items
    } else {
      const seen = new Set(items.value.map((item) => item.id))
      items.value = [...items.value, ...res.items.filter((item) => !seen.has(item.id))]
    }
    total.value = res.total
    page.value = targetPage
  } catch {
    if (isCurrent()) error.value = true
  } finally {
    if (isCurrent()) loading.value = false
  }
}

watch(
  [() => props.subjectCode, () => auth.session?.token],
  () => {
    items.value = []
    total.value = 0
    page.value = 0
    void loadPage(1)
  },
  { immediate: true },
)

onBeforeUnmount(guard.reset)
</script>

<template>
  <div
    v-if="loading && items.length === 0"
    class="divide-y divide-base-content/[0.06] overflow-hidden rounded-2xl bg-base-100 dark:divide-base-content/[0.08] dark:bg-base-200"
    role="status"
    aria-label="正在加载评估记录…"
  >
    <div v-for="i in 4" :key="i" class="flex items-center justify-between gap-3 px-4 py-3.5">
      <div class="min-w-0 flex-1 space-y-2">
        <div class="flex items-center gap-2">
          <div class="skeleton h-4 w-16 rounded-md"></div>
          <div class="skeleton h-4 w-10 rounded-full"></div>
        </div>
        <div class="skeleton h-3 w-24 rounded-md"></div>
      </div>
      <div class="skeleton size-4 shrink-0 rounded"></div>
    </div>
  </div>

  <div
    v-else-if="error && items.length === 0"
    class="flex min-h-56 flex-col items-center justify-center gap-2.5 px-6 text-center"
    role="alert"
  >
    <span
      class="flex size-12 items-center justify-center rounded-2xl bg-error/10 text-error dark:bg-error/15"
      aria-hidden="true"
    >
      <AlertTriangle :size="24" />
    </span>
    <p class="mt-0.5 text-sm font-medium text-base-content">评估记录加载失败</p>
    <button
      type="button"
      class="mt-1 h-8 rounded-lg bg-error/10 px-3.5 text-xs font-medium text-error transition-all duration-150 active:scale-[0.97] active:bg-error/15 dark:bg-error/15"
      @click="loadPage(1)"
    >
      重试
    </button>
  </div>

  <div
    v-else-if="items.length === 0"
    class="flex min-h-56 flex-col items-center justify-center px-6 text-center"
  >
    <span
      class="flex size-12 items-center justify-center rounded-2xl bg-base-100 text-base-content/55 dark:bg-base-200"
      aria-hidden="true"
    >
      <History :size="24" />
    </span>
    <p class="mt-3 text-sm font-medium text-base-content">暂无评估记录</p>
    <p class="mt-1 text-xs leading-relaxed text-base-content/55">每次评估结果都会自动保存在这里</p>
  </div>

  <div v-else class="space-y-3">
    <div
      class="divide-y divide-base-content/[0.06] overflow-hidden rounded-2xl bg-base-100 dark:divide-base-content/[0.08] dark:bg-base-200"
    >
      <button
        v-for="(item, index) in items"
        :key="item.id"
        type="button"
        class="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors active:bg-base-200/60 dark:active:bg-base-300/50"
        :class="activeId === item.id ? 'bg-primary/[0.06] dark:bg-primary/10' : ''"
        @click="emit('select', item)"
      >
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-base font-semibold tabular-nums text-base-content">
              {{ formatProfileScore(item.estimatedScore) }} 分
            </span>
            <span
              v-if="scoreDelta(index) !== null"
              class="rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums"
              :class="
                scoreDelta(index)! > 0
                  ? 'bg-success/10 text-success'
                  : 'bg-base-200/80 text-base-content/55 dark:bg-base-300/50'
              "
            >
              {{ scoreDelta(index)! > 0 ? `+${scoreDelta(index)}` : scoreDelta(index) }}
            </span>
          </div>
          <p class="mt-1 text-xs tabular-nums text-base-content/55">
            {{ formatShanghaiDateTime(item.createdAt) }}
          </p>
        </div>
        <ChevronRight :size="15" class="shrink-0 text-base-content/30" aria-hidden="true" />
      </button>
    </div>

    <div v-if="hasMore" class="text-center">
      <button
        type="button"
        class="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-base-100 px-4 text-xs font-medium text-base-content/70 transition-all duration-150 active:scale-[0.97] active:bg-base-200 disabled:opacity-50 dark:bg-base-200"
        :disabled="loading"
        @click="loadPage(page + 1)"
      >
        <span v-if="loading" class="loading loading-spinner loading-xs" aria-hidden="true"></span>
        {{ loading ? '加载中…' : '加载更多' }}
      </button>
    </div>
  </div>
</template>
