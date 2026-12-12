<script setup lang="ts">
import { Bell, CircleAlert, EyeOff, GraduationCap, SlidersHorizontal } from '@lucide/vue'
import { computed, defineAsyncComponent, nextTick, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import EmptyState from '@/components/common/EmptyState.vue'
import LogoPassitai from '@/components/common/LogoPassitai.vue'
import PageContainer from '@/components/common/PageContainer.vue'
import PagePlaceholder from '@/components/common/PagePlaceholder.vue'
import ExamPlanCard from '@/components/exam-plan/ExamPlanCard.vue'
import HomePracticeResources from '@/components/home/HomePracticeResources.vue'
import NotificationStrip from '@/components/home/NotificationStrip.vue'
import SubjectProfileCard from '@/components/subject-profile/SubjectProfileCard.vue'
import { useBrowseScroll } from '@/composables/useBrowseScroll'
import { useLocalPracticeRecords } from '@/composables/useLocalPracticeRecords'
import type { PracticeResourceType } from '@/generated/practice-resource-values'
import { useAuthStore } from '@/stores/auth'
import { useExamPlanStore } from '@/stores/exam-plan'
import { useNotificationsStore } from '@/stores/notifications'
import { useSyncManifestStore } from '@/stores/sync-manifest'
import type { ExamPlan, Paper, PracticeResource, UserSubjectProfile } from '@/types'
import { parseHomeSelection, readBrowseState, writeBrowseState } from '@/utils/browse/state'

const router = useRouter()
const ExamPlanPopup = defineAsyncComponent(() => import('@/components/exam-plan/ExamPlanPopup.vue'))
const ExamPlanSubjectsPopup = defineAsyncComponent(
  () => import('@/components/exam-plan/ExamPlanSubjectsPopup.vue'),
)
const route = useRoute()
const notifications = useNotificationsStore()
const auth = useAuthStore()
const syncManifestStore = useSyncManifestStore()
const browseScroll = useBrowseScroll(
  () => auth.session?.user.id ?? '',
  () => 'home',
)
const initialBrowse = readBrowseState(auth.session?.user.id ?? '', 'home')
const initialSelection = parseHomeSelection(route.query, initialBrowse)
const { records: localPracticeRecords } = useLocalPracticeRecords()

const subjectManagerOpen = ref(false)
const examPlanPopupOpen = ref(false)
const subjectManagerMounted = ref(false)
const examPlanPopupMounted = ref(false)
watch(subjectManagerOpen, (open) => {
  if (open) subjectManagerMounted.value = true
})
watch(examPlanPopupOpen, (open) => {
  if (open) examPlanPopupMounted.value = true
})
const activeSubjectProfile = shallowRef<UserSubjectProfile | null>(null)
const activeResources = shallowRef<PracticeResource[]>([])
const profileRefreshKey = ref(0)
const resourcesRefreshKey = ref(0)
// 考试计划从共享状态读取，首次加载时显示占位。
const examPlanStore = useExamPlanStore()
if (
  auth.isAuthenticated &&
  !examPlanStore.isLoaded &&
  !examPlanStore.isLoading &&
  !examPlanStore.error
) {
  void examPlanStore.load()
}
const examPlan = computed<ExamPlan | null>(() => examPlanStore.plan)
const examPlanLoading = computed(
  () => !examPlanStore.isLoaded && (examPlanStore.isLoading || !examPlanStore.error),
)

const subjectOrder = ref<string[]>(initialBrowse.subjectOrder)
const hiddenSubjectCodes = ref<Set<string>>(new Set(initialBrowse.hiddenSubjectCodes))
const activeSubjectCode = ref(initialSelection.subjectCode)
const activeResourceType = ref<PracticeResourceType>(initialSelection.resourceType)
let chipsInitialized = false

// 科目 chips 单行横滑，左右渐隐提示是否还有未滑出的科目
const chipsRow = ref<HTMLElement | null>(null)
const chipsCanScrollLeft = ref(false)
const chipsCanScrollRight = ref(false)

function updateChipsScrollHint() {
  const el = chipsRow.value
  if (!el) {
    chipsCanScrollLeft.value = false
    chipsCanScrollRight.value = false
    return
  }
  chipsCanScrollLeft.value = el.scrollLeft > 1
  chipsCanScrollRight.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
}

const examPlanSubjects = computed(() => examPlan.value?.subjects ?? [])

const orderedSubjects = computed(() => {
  const orderMap = new Map(subjectOrder.value.map((code, index) => [code, index]))
  return [...examPlanSubjects.value].sort((a, b) => {
    const aIndex = orderMap.get(a.code) ?? Number.MAX_SAFE_INTEGER
    const bIndex = orderMap.get(b.code) ?? Number.MAX_SAFE_INTEGER
    return aIndex - bIndex
  })
})

const visibleSubjects = computed(() =>
  orderedSubjects.value.filter((subject) => !hiddenSubjectCodes.value.has(subject.code)),
)

const activeSubject = computed(
  () =>
    visibleSubjects.value.find((subject) => subject.code === activeSubjectCode.value) ??
    visibleSubjects.value[0],
)

function selectSubject(code: string) {
  if (activeSubject.value?.code === code) return
  activeSubjectCode.value = code
  syncSelectionQuery()
}

function selectResourceType(type: PracticeResourceType) {
  if (activeResourceType.value === type) return
  activeResourceType.value = type
  syncSelectionQuery()
}

function selectionQuery() {
  return {
    subjectCode: activeSubject.value?.code ?? '',
    resourceType: activeResourceType.value,
  }
}

function syncSelectionQuery() {
  if (route.name !== 'home') return
  const query = selectionQuery()
  if (Object.entries(query).some(([key, value]) => route.query[key] !== value)) {
    void router.replace({ query: { ...route.query, ...query } })
  }
}

function syncSubjectOrder() {
  if (!examPlan.value) return
  const codes = examPlanSubjects.value.map((subject) => subject.code)
  subjectOrder.value = [
    ...subjectOrder.value.filter((code) => codes.includes(code)),
    ...codes.filter((code) => !subjectOrder.value.includes(code)),
  ]

  hiddenSubjectCodes.value = new Set(
    [...hiddenSubjectCodes.value].filter((code) => codes.includes(code)),
  )

  const visibleCodes = subjectOrder.value.filter((code) => !hiddenSubjectCodes.value.has(code))
  if (!activeSubjectCode.value || !visibleCodes.includes(activeSubjectCode.value)) {
    activeSubjectCode.value = visibleCodes[0] ?? ''
  }
}

function moveSubject(code: string, direction: -1 | 1) {
  const codes = [...subjectOrder.value]
  const index = codes.indexOf(code)
  const nextIndex = index + direction
  if (index < 0 || nextIndex < 0 || nextIndex >= codes.length) return

  const [current] = codes.splice(index, 1)
  if (!current) return
  codes.splice(nextIndex, 0, current)
  subjectOrder.value = codes
}

function toggleSubjectVisibility(code: string) {
  const nextCodes = new Set(hiddenSubjectCodes.value)
  if (nextCodes.has(code)) {
    nextCodes.delete(code)
  } else {
    nextCodes.add(code)
  }
  hiddenSubjectCodes.value = nextCodes
  syncSubjectOrder()
  syncSelectionQuery()
}

function openPaperById(paperId: string) {
  if (!auth.isAuthenticated || !paperId) return
  const returnTo = router.resolve({
    name: 'home',
    query: { ...route.query, ...selectionQuery() },
  }).fullPath
  void router.push({
    name: 'practice',
    params: { paperId },
    query: {
      subjectName: activeSubject.value?.name || undefined,
      returnTo,
    },
  })
}

function openPaper(paper: Paper) {
  if (!auth.isAuthenticated || paper.subjectCode !== activeSubject.value?.code) return
  openPaperById(paper.id)
}

watch([() => route.query.subjectCode, () => route.query.resourceType], () => {
  if (route.name !== 'home') return
  const selection = parseHomeSelection(
    route.query,
    readBrowseState(auth.session?.user.id ?? '', 'home'),
  )
  activeSubjectCode.value = selection.subjectCode
  activeResourceType.value = selection.resourceType
  syncSubjectOrder()
})

watch([activeSubjectCode, activeResourceType, subjectOrder, hiddenSubjectCodes], () => {
  if (route.name !== 'home') return
  writeBrowseState(auth.session?.user.id ?? '', 'home', {
    subjectCode: activeSubject.value?.code ?? '',
    resourceType: activeResourceType.value,
    subjectOrder: subjectOrder.value,
    hiddenSubjectCodes: [...hiddenSubjectCodes.value],
  })
})

watch(
  () => auth.session?.token,
  () => {
    const userId = auth.session?.user.id
    const state = readBrowseState(userId ?? '', 'home')
    const selection = parseHomeSelection({}, state)
    browseScroll.reset()
    activeSubjectProfile.value = null
    activeResources.value = []
    subjectManagerOpen.value = false
    examPlanPopupOpen.value = false
    subjectOrder.value = state.subjectOrder
    hiddenSubjectCodes.value = new Set(state.hiddenSubjectCodes)
    activeSubjectCode.value = selection.subjectCode
    activeResourceType.value = selection.resourceType
    if (userId && auth.isAuthenticated) void examPlanStore.load()
  },
)

async function syncPlanManifest() {
  if (!auth.isAuthenticated) return
  const writtenCodes = examPlanSubjects.value
    .filter((subject) => subject.examType === 'written')
    .map((subject) => subject.code)
  if (!writtenCodes.length) return
  const result = await syncManifestStore.syncHome(writtenCodes)
  if (!result || result.notModified) return
  if (result.diff.catalogChanged) void examPlanStore.load(true)
  const currentCode = activeSubject.value?.code
  if (currentCode && result.diff.changedProfileSubjects.includes(currentCode)) {
    profileRefreshKey.value++
  }
  if (currentCode && result.diff.changedResourceSubjects.includes(currentCode)) {
    resourcesRefreshKey.value++
  }
}

watch(
  () => examPlanSubjects.value.map((subject) => subject.code).join('|'),
  () => {
    syncSubjectOrder()
    if (examPlanStore.isLoaded) void syncPlanManifest()
  },
  { immediate: true },
)

watch(
  [
    () => visibleSubjects.value.map((subject) => subject.code).join('|'),
    () => activeSubject.value?.code,
  ],
  async () => {
    await nextTick()
    const row = chipsRow.value
    const selected = row?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (row && selected) {
      const targetLeft = Math.max(
        0,
        selected.offsetLeft - row.offsetLeft - (row.clientWidth - selected.clientWidth) / 2,
      )
      row.scrollTo({ left: targetLeft, behavior: chipsInitialized ? 'smooth' : 'instant' })
      chipsInitialized = true
    }
    updateChipsScrollHint()
  },
  { immediate: true },
)
</script>

<template>
  <div
    class="min-h-dvh overflow-x-hidden bg-base-200/80 bg-[radial-gradient(120%_20rem_at_50%_0%,color-mix(in_oklab,var(--color-primary)_11%,transparent)_0%,color-mix(in_oklab,var(--color-ai)_5%,transparent)_45%,transparent_100%)] dark:bg-base-100 dark:bg-[radial-gradient(120%_20rem_at_50%_0%,color-mix(in_oklab,var(--color-primary)_16%,transparent)_0%,color-mix(in_oklab,var(--color-ai)_8%,transparent)_45%,transparent_100%)]"
  >
    <PageContainer>
      <section class="flex w-full min-w-0 max-w-full flex-col gap-3">
        <h1 class="sr-only">练习首页</h1>
        <header class="relative z-10 flex min-h-9 shrink-0 items-center">
          <LogoPassitai role="img" aria-label="Passitai" class="h-6 w-auto text-base-content" />
          <button
            class="relative ml-auto flex size-9 items-center justify-center rounded-full bg-base-100/90 text-base-content transition-colors active:bg-base-200/60 dark:bg-base-200/90 dark:active:bg-base-300/50"
            type="button"
            :aria-label="
              notifications.unreadCount
                ? `消息中心，${notifications.unreadCount} 条未读`
                : '消息中心'
            "
            @click="router.push({ name: 'notifications' })"
          >
            <Bell :size="18" />
            <span
              v-if="notifications.unreadCount > 0"
              class="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full border-2 border-base-100 bg-error px-1 text-[11px] font-semibold leading-none tabular-nums text-error-content dark:border-base-200"
              >{{ notifications.unreadCount > 99 ? '99+' : notifications.unreadCount }}</span
            >
          </button>
        </header>

        <NotificationStrip class="relative z-10" />

        <div
          v-if="examPlanLoading"
          role="status"
          aria-live="polite"
          aria-label="正在加载首页内容…"
          class="space-y-3"
        >
          <!-- 与真实首页同构的骨架占位，避免加载完成时整页跳动 -->
          <div class="rounded-2xl bg-base-100 px-4 py-3 dark:bg-base-200">
            <div class="flex items-center justify-between gap-3">
              <div class="space-y-2">
                <span
                  class="block h-4 w-32 animate-pulse rounded bg-base-200 dark:bg-base-300/70"
                ></span>
                <span
                  class="block h-3 w-40 animate-pulse rounded bg-base-200/75 dark:bg-base-300/50"
                ></span>
              </div>
              <span
                class="h-4 w-20 animate-pulse rounded bg-base-200/80 dark:bg-base-300/60"
              ></span>
            </div>
          </div>

          <div class="flex items-center gap-2">
            <span
              v-for="index in 3"
              :key="index"
              class="h-8 w-20 animate-pulse rounded-full bg-base-100/90 dark:bg-base-200/90"
            ></span>
            <span
              class="ml-auto h-8 w-14 animate-pulse rounded-full bg-base-100/90 dark:bg-base-200/90"
            ></span>
          </div>

          <div class="overflow-hidden rounded-2xl bg-base-100 dark:bg-base-200">
            <div class="bg-primary/[0.04] px-4 py-3.5 dark:bg-primary/[0.08]">
              <div class="flex items-center justify-between">
                <span class="h-3.5 w-14 animate-pulse rounded bg-primary/10"></span>
                <span
                  class="h-6 w-14 animate-pulse rounded-full bg-base-100/80 dark:bg-base-300/45"
                ></span>
              </div>
              <div class="mt-2.5 flex items-end justify-between">
                <span class="h-11 w-24 animate-pulse rounded-xl bg-primary/10"></span>
                <span class="h-9 w-24 animate-pulse rounded-xl bg-primary/15"></span>
              </div>
            </div>
            <div
              class="grid grid-cols-4 divide-x divide-base-content/[0.06] border-t border-base-content/[0.06] py-3 dark:divide-base-content/[0.08] dark:border-base-content/[0.08]"
            >
              <div v-for="index in 4" :key="index" class="flex flex-col items-center gap-1.5">
                <span class="h-4 w-8 animate-pulse rounded bg-base-200 dark:bg-base-300/60"></span>
                <span
                  class="h-3 w-11 animate-pulse rounded bg-base-200/75 dark:bg-base-300/45"
                ></span>
              </div>
            </div>
          </div>

          <div class="rounded-2xl bg-base-100 px-4 py-3 dark:bg-base-200">
            <div
              class="h-12 w-full animate-pulse rounded-xl bg-base-200/70 dark:bg-base-300/45"
            ></div>
            <div
              class="mt-3 space-y-3 border-t border-base-content/[0.06] pt-3 dark:border-base-content/[0.08]"
            >
              <div v-for="index in 3" :key="index" class="flex items-center gap-3">
                <span
                  class="size-9 shrink-0 animate-pulse rounded-xl bg-base-200/80 dark:bg-base-300/60"
                ></span>
                <div class="min-w-0 flex-1 space-y-1.5">
                  <span
                    class="block h-3.5 w-36 animate-pulse rounded bg-base-200/80 dark:bg-base-300/60"
                  ></span>
                  <span
                    class="block h-3 w-20 animate-pulse rounded bg-base-200/65 dark:bg-base-300/45"
                  ></span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <PagePlaceholder v-else-if="examPlanStore.error">
          <div class="w-full rounded-2xl bg-base-100 dark:bg-base-200">
            <EmptyState
              :icon="CircleAlert"
              tone="error"
              :title="examPlanStore.error"
              description="请稍后重试"
              action-label="重试"
              embedded
              @action="examPlanStore.load()"
            />
          </div>
        </PagePlaceholder>

        <PagePlaceholder v-else-if="!examPlan">
          <div class="w-full rounded-2xl bg-base-100 dark:bg-base-200">
            <EmptyState
              :icon="GraduationCap"
              title="暂无考试计划"
              description="选择报考专业与科目"
              action-label="设置考试计划"
              embedded
              @action="examPlanPopupOpen = true"
            />
          </div>
        </PagePlaceholder>

        <template v-else>
          <ExamPlanCard
            v-if="examPlan"
            :plan="examPlan"
            :active-subject="activeSubject"
            @edit-exam-plan="examPlanPopupOpen = true"
          />

          <div class="space-y-3">
            <!-- 单行科目切换 + 右侧固定管理入口，把首屏留给核心评分与刷题 -->
            <div v-if="examPlanSubjects.length > 0" class="flex items-center gap-2">
              <div v-if="visibleSubjects.length > 0" class="relative -ml-4 min-w-0 flex-1">
                <div
                  ref="chipsRow"
                  class="no-scrollbar flex gap-2 overflow-x-auto py-0.5 pl-4 pr-3"
                  @scroll.passive="updateChipsScrollHint"
                >
                  <button
                    v-for="subject in visibleSubjects"
                    :key="subject.code"
                    class="flex h-8 max-w-[11rem] shrink-0 items-center truncate rounded-full px-3.5 text-xs transition-all duration-150 active:scale-[0.97]"
                    :class="
                      activeSubject?.code === subject.code
                        ? 'bg-primary font-semibold text-primary-content'
                        : 'bg-base-100/90 font-medium text-base-content/70 active:bg-base-200/60 dark:bg-base-200/90 dark:active:bg-base-300/50'
                    "
                    type="button"
                    :aria-pressed="activeSubject?.code === subject.code"
                    @click="selectSubject(subject.code)"
                  >
                    <span class="truncate">{{ subject.name }}</span>
                  </button>
                </div>
                <span
                  v-if="chipsCanScrollLeft"
                  class="pointer-events-none absolute inset-y-0 left-0 w-7 bg-gradient-to-r from-base-200/95 via-base-200/70 to-transparent dark:from-base-100 dark:via-base-100/75"
                  aria-hidden="true"
                ></span>
                <span
                  v-if="chipsCanScrollRight"
                  class="pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-base-200/95 via-base-200/70 to-transparent dark:from-base-100 dark:via-base-100/75"
                  aria-hidden="true"
                ></span>
              </div>
              <span v-else class="flex-1 text-xs font-medium text-base-content/55">
                已隐藏全部科目
              </span>

              <button
                class="flex h-8 shrink-0 items-center gap-1 rounded-full bg-base-100/90 px-2.5 text-xs font-medium text-base-content/70 transition-all duration-150 active:scale-[0.96] active:bg-base-200/60 dark:bg-base-200/90 dark:active:bg-base-300/50"
                type="button"
                aria-label="科目管理"
                @click="subjectManagerOpen = true"
              >
                <SlidersHorizontal :size="13" class="text-base-content/55" aria-hidden="true" />
                管理
              </button>
            </div>

            <div
              v-if="!examPlanSubjects.length"
              class="overflow-hidden rounded-2xl bg-base-100 dark:bg-base-200"
            >
              <EmptyState
                :icon="GraduationCap"
                title="还没有选择科目"
                action-label="选择科目"
                embedded
                @action="examPlanPopupOpen = true"
              />
            </div>

            <div
              v-else-if="!activeSubject"
              class="overflow-hidden rounded-2xl bg-base-100 dark:bg-base-200"
            >
              <EmptyState
                :icon="EyeOff"
                title="科目已隐藏"
                description="在科目管理中恢复展示"
                action-label="管理科目"
                embedded
                @action="subjectManagerOpen = true"
              />
            </div>

            <template v-else>
              <SubjectProfileCard
                v-if="activeSubject.examType !== 'practical'"
                :subject-code="activeSubject.code"
                :subject-name="activeSubject.name"
                :refresh-key="profileRefreshKey"
                :resources="activeResources"
                :records="localPracticeRecords"
                @open-paper="openPaperById"
                @open-mistakes="router.push({ name: 'mistakes' })"
                @ai-generated="resourcesRefreshKey++"
                @profile-loaded="activeSubjectProfile = $event"
              />

              <HomePracticeResources
                :subject-code="activeSubject.code"
                :exam-type="activeSubject.examType"
                :resource-type="activeResourceType"
                :refresh-key="resourcesRefreshKey"
                :records="localPracticeRecords"
                :training-progress="
                  activeSubject.examType === 'practical' ||
                  activeSubjectProfile?.subjectCode !== activeSubject.code
                    ? null
                    : activeSubjectProfile.trainingProgress
                "
                @update:resource-type="selectResourceType"
                @open-paper="openPaper"
                @open-paper-id="openPaperById"
                @resources-loaded="activeResources = $event"
                @resources-changed="profileRefreshKey++"
                @loaded="browseScroll.restore()"
              />
            </template>
          </div>
        </template>

        <ExamPlanSubjectsPopup
          v-if="subjectManagerMounted"
          v-model="subjectManagerOpen"
          :subjects="orderedSubjects"
          :active-subject-code="activeSubject?.code"
          :hidden-subject-codes="hiddenSubjectCodes"
          @select="selectSubject"
          @toggle-visibility="toggleSubjectVisibility"
          @move="moveSubject"
        />

        <ExamPlanPopup v-if="examPlanPopupMounted" v-model="examPlanPopupOpen" />
      </section>
    </PageContainer>
  </div>
</template>
