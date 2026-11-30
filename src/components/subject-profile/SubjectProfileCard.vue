<script setup lang="ts">
import { ChevronRight, Play, Sparkles } from '@lucide/vue'
import { computed, ref, watch } from 'vue'

import { fetchPracticeRecords } from '@/api/practice'
import { fetchSubjectProfile } from '@/api/subject-profile'
import SubjectEvaluationPopup from '@/components/subject-profile/SubjectEvaluationPopup.vue'
import { useLocalPracticeRecords } from '@/composables/useLocalPracticeRecords'
import { SUBJECT_PRACTICE_STATS } from '@/constants/practice'
import { useAuthStore } from '@/stores/auth'
import type {
  GeneratedAiEnhancePaper,
  PracticeResource,
  PracticeSubmissionSummary,
  UserSubjectEvaluation,
  UserSubjectProfile,
} from '@/types'
import { formatShanghaiDate } from '@/utils/date'
import { formatProfileScore, summarizeRecentPracticeVolume } from '@/utils/practice/home-stats'

const props = withDefaults(
  defineProps<{
    subjectCode: string
    subjectName?: string
    refreshKey?: number
    resources?: PracticeResource[]
  }>(),
  {
    subjectName: '',
    refreshKey: 0,
    resources: () => [],
  },
)

const emit = defineEmits<{
  'open-paper': [paperId: string]
  'open-mistakes': []
  'ai-generated': [paper: GeneratedAiEnhancePaper]
  'profile-loaded': [profile: UserSubjectProfile | null]
}>()

const auth = useAuthStore()
const { records } = useLocalPracticeRecords()
const profile = ref<UserSubjectProfile | null>(null)
const loading = ref(false)
const error = ref(false)
const reloadTick = ref(0)
const recentVolume = ref<{
  todayAnswered: number
  weeklyAnswered: number
  monthlyAnswered: number
} | null>(null)
const evaluationPopupOpen = ref(false)
const popupInitialEvaluation = ref<UserSubjectEvaluation | null>(null)

const MAX_RECORDS_PAGES = 5
const RECORDS_PAGE_LIMIT = 50

const summaryStats = computed(() => {
  const values = {
    todayAnswered: recentVolume.value?.todayAnswered ?? null,
    unresolvedMistakes: profile.value?.unresolvedMistakes ?? null,
    weeklyAnswered: recentVolume.value?.weeklyAnswered ?? null,
    improvementCount: profile.value?.latestEvaluation?.gapCount ?? null,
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

/** 首屏一键开练：优先续练当前科目最近未答完的题集，其次最近作答题集，否则打开首个可用题集。 */
const quickStartTarget = computed(() => {
  const paperList: Array<{ id: string; questionCount: number }> = []
  const paperMap = new Map<string, number>()
  for (const resource of props.resources) {
    for (const paper of resource.list) {
      if (paper.subjectCode !== props.subjectCode || paperMap.has(paper.id)) continue
      paperMap.set(paper.id, paper.questionCount)
      paperList.push({ id: paper.id, questionCount: paper.questionCount })
    }
  }
  if (!paperList.length) return null

  let latestIncompletePaperId: string | null = null
  let latestIncompleteSavedAt = -1
  let latestAnyPaperId: string | null = null
  let latestAnySavedAt = -1

  for (const record of records.value) {
    if (record.source !== 'practice') continue
    const total = paperMap.get(record.paperId)
    if (total === undefined) continue
    const answered = Object.keys(record.answers).length
    if (answered === 0) continue

    if (
      answered < total &&
      (!latestIncompletePaperId || record.savedAt > latestIncompleteSavedAt)
    ) {
      latestIncompletePaperId = record.paperId
      latestIncompleteSavedAt = record.savedAt
    }
    if (!latestAnyPaperId || record.savedAt > latestAnySavedAt) {
      latestAnyPaperId = record.paperId
      latestAnySavedAt = record.savedAt
    }
  }

  const resumePaperId = latestIncompletePaperId ?? latestAnyPaperId
  if (resumePaperId) {
    return { paperId: resumePaperId, label: '继续练习' }
  }
  return { paperId: paperList[0]!.id, label: '开始刷题' }
})

async function loadRecentVolume(subjectCode: string, signal: AbortSignal) {
  const collected: PracticeSubmissionSummary[] = []
  const todayDayMs = Date.parse(formatShanghaiDate())
  for (let page = 1; page <= MAX_RECORDS_PAGES; page++) {
    const res = await fetchPracticeRecords({ subjectCode, page, limit: RECORDS_PAGE_LIMIT }, signal)
    if (signal.aborted) return null
    collected.push(...res.items)
    if (res.items.length < RECORDS_PAGE_LIMIT || collected.length >= res.total) break
    const oldest = res.items[res.items.length - 1]
    if (!oldest) break
    const oldestDate = new Date(oldest.createdAt)
    if (Number.isNaN(oldestDate.getTime())) break
    const dayDiff = Math.round(
      (todayDayMs - Date.parse(formatShanghaiDate(oldestDate))) / 86_400_000,
    )
    if (dayDiff >= 30) break
  }
  return summarizeRecentPracticeVolume(collected)
}

function openDetails() {
  popupInitialEvaluation.value = null
  evaluationPopupOpen.value = true
}

function handleEvaluated(evaluation: UserSubjectEvaluation) {
  popupInitialEvaluation.value = evaluation
  reloadTick.value++
}

function handleAiGenerated(paper: GeneratedAiEnhancePaper) {
  reloadTick.value++
  emit('ai-generated', paper)
}

watch(
  [() => props.subjectCode, () => auth.session?.token, () => props.refreshKey, reloadTick],
  async ([code, token], _, onCleanup) => {
    error.value = false
    if (!token || !code) {
      profile.value = null
      recentVolume.value = null
      loading.value = false
      emit('profile-loaded', null)
      return
    }
    const controller = new AbortController()
    onCleanup(() => controller.abort())
    // 切换科目时清空旧画像；同科目静默刷新时保留卡片避免闪烁
    if (profile.value?.subjectCode !== code) {
      profile.value = null
      recentVolume.value = null
      loading.value = true
      emit('profile-loaded', null)
    }

    const [profileResult, volumeResult] = await Promise.allSettled([
      fetchSubjectProfile(code, controller.signal),
      loadRecentVolume(code, controller.signal),
    ])
    if (controller.signal.aborted) return

    if (profileResult.status === 'fulfilled') {
      profile.value = profileResult.value
      emit('profile-loaded', profileResult.value)
    } else {
      error.value = true
      if (!profile.value) emit('profile-loaded', null)
    }

    if (volumeResult.status === 'fulfilled') {
      recentVolume.value = volumeResult.value
    } else {
      recentVolume.value = null
    }

    loading.value = false
  },
  { immediate: true },
)

watch(
  () => auth.session?.token,
  () => {
    evaluationPopupOpen.value = false
    popupInitialEvaluation.value = null
  },
)
</script>

<template>
  <section
    aria-label="PassIt 评分与练习概览"
    class="overflow-hidden rounded-2xl bg-base-100 dark:bg-base-200"
  >
    <div v-if="loading && !profile" role="status" aria-label="正在加载…">
      <div class="bg-primary/[0.04] px-4 pb-3.5 pt-3.5 dark:bg-primary/[0.08]">
        <div class="flex items-center justify-between gap-3">
          <span class="h-4 w-14 animate-pulse rounded bg-primary/10"></span>
          <span
            class="h-6 w-14 animate-pulse rounded-full bg-base-100/80 dark:bg-base-300/45"
          ></span>
        </div>
        <div class="mt-2.5 flex items-end justify-between gap-3">
          <span class="h-11 w-28 animate-pulse rounded-xl bg-primary/10"></span>
          <span class="h-9 w-24 animate-pulse rounded-xl bg-primary/15"></span>
        </div>
      </div>
      <div
        class="grid grid-cols-4 divide-x divide-base-content/[0.06] border-t border-base-content/[0.06] py-3 dark:divide-base-content/[0.08] dark:border-base-content/[0.08]"
      >
        <div v-for="index in 4" :key="index" class="flex flex-col items-center gap-1.5 px-1">
          <span class="h-4 w-8 animate-pulse rounded bg-base-200 dark:bg-base-300/60"></span>
          <span class="h-3 w-11 animate-pulse rounded bg-base-200/75 dark:bg-base-300/45"></span>
        </div>
      </div>
    </div>

    <div
      v-else-if="error && !profile"
      role="alert"
      class="flex items-center justify-between gap-3 px-4 py-3.5"
    >
      <p class="text-xs font-medium text-error">学习概览加载失败</p>
      <button
        type="button"
        class="rounded-lg bg-error/10 px-3 py-1 text-xs font-medium text-error transition-colors active:bg-error/15"
        @click="reloadTick++"
      >
        重试
      </button>
    </div>

    <template v-else-if="profile">
      <!-- 主视觉评分舞台：清透鸢尾渐变底 + 整区可点分数 + 一键开练主按钮 -->
      <div
        class="bg-[linear-gradient(135deg,color-mix(in_oklab,var(--color-primary)_8%,transparent)_0%,color-mix(in_oklab,var(--color-ai)_5%,transparent)_52%,transparent_100%)] px-4 pb-3.5 pt-3.5 dark:bg-[linear-gradient(135deg,color-mix(in_oklab,var(--color-primary)_14%,transparent)_0%,color-mix(in_oklab,var(--color-ai)_9%,transparent)_52%,transparent_100%)]"
      >
        <div class="flex items-center justify-between gap-3">
          <span class="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
            <Sparkles :size="14" aria-hidden="true" />
            PassIt
          </span>
          <button
            type="button"
            class="inline-flex items-center gap-0.5 rounded-full bg-base-100/80 px-2.5 py-1 text-xs font-medium text-primary transition-all duration-150 active:scale-[0.96] active:bg-base-200/70 dark:bg-base-300/45"
            :aria-label="profile.latestEvaluation ? '查看评估详情' : '去评估'"
            @click="openDetails"
          >
            {{ profile.latestEvaluation ? '详情' : '去评估' }}
            <ChevronRight :size="13" aria-hidden="true" />
          </button>
        </div>

        <div class="mt-2.5 flex items-end justify-between gap-3">
          <button
            type="button"
            class="flex min-h-11 min-w-0 flex-1 items-baseline gap-1.5 text-left transition-opacity active:opacity-75"
            :aria-label="profile.latestEvaluation ? '查看 PassIt 评分详情' : '打开评估面板'"
            @click="openDetails"
          >
            <template v-if="profile.latestEvaluation">
              <span
                class="bg-linear-to-br from-primary to-ai bg-clip-text text-[2.75rem] font-bold leading-none tracking-tighter text-transparent tabular-nums"
              >
                {{ formatProfileScore(profile.latestEvaluation.estimatedScore) }}
              </span>
              <span class="text-xs font-medium text-base-content/55">分</span>
            </template>
            <span v-else class="flex min-w-0 flex-col justify-center self-center">
              <span class="text-lg font-semibold leading-tight tracking-tight text-base-content/70">
                未评估
              </span>
              <span class="mt-1 truncate text-[11px] font-medium leading-none text-base-content/55">
                {{ profile.answeredQuestions > 0 ? '已有作答，可立即评估' : '刷题后生成能力评估' }}
              </span>
            </span>
          </button>

          <button
            v-if="quickStartTarget"
            type="button"
            class="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-semibold text-primary-content transition-all duration-150 active:scale-[0.97] active:opacity-90"
            @click="emit('open-paper', quickStartTarget.paperId)"
          >
            <Play :size="12" class="fill-current" aria-hidden="true" />
            {{ quickStartTarget.label }}
          </button>
        </div>
      </div>

      <!-- 4 列通栏指标带：去嵌套灰块，弱分割线留白呈现 -->
      <div
        class="grid grid-cols-4 divide-x divide-base-content/[0.06] border-t border-base-content/[0.06] text-center dark:divide-base-content/[0.08] dark:border-base-content/[0.08]"
      >
        <template v-for="stat in summaryStats" :key="stat.key">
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

    <SubjectEvaluationPopup
      v-model="evaluationPopupOpen"
      :subject-code="subjectCode"
      :subject-name="subjectName || profile?.subjectName"
      :profile="profile"
      :today-answered="recentVolume?.todayAnswered ?? null"
      :weekly-answered="recentVolume?.weeklyAnswered ?? null"
      :initial-evaluation="popupInitialEvaluation"
      initial-tab="detail"
      @open-paper="emit('open-paper', $event)"
      @open-mistakes="emit('open-mistakes')"
      @ai-generated="handleAiGenerated"
      @evaluated="handleEvaluated"
    />
  </section>
</template>
