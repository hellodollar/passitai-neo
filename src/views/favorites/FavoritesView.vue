<script setup lang="ts">
import { BookMarked, BookOpen, ChevronRight, CircleAlert, FileText } from '@lucide/vue'
import { useRouter } from 'vue-router'

import { fetchFavoriteGroups } from '@/api/favorites'
import EmptyState from '@/components/common/EmptyState.vue'
import PageContainer from '@/components/common/PageContainer.vue'
import PagePlaceholder from '@/components/common/PagePlaceholder.vue'
import SortMenu from '@/components/common/SortMenu.vue'
import { useCollectionGroups } from '@/composables/useCollectionGroups'
import { COLLECTION_SORT_OPTIONS } from '@/constants/collection'
import type { CollectionGroupBy } from '@/types'
import { formatCollectedTimeText } from '@/utils/browse/state'

const pageConfig = {
  label: '收藏夹',
  emptyTitle: '暂无收藏',
  emptyDescription: '练习时收藏的题目会出现在这里',
  icon: BookMarked,
}

const router = useRouter()
const {
  items,
  loading,
  loaded,
  loadError,
  groupMode,
  sortField,
  sortOrder,
  displayedGroupMode,
  loadGroups: loadFavorites,
  selectGroupMode,
  selectSortOption,
  openPractice,
} = useCollectionGroups({
  source: 'favorites',
  fetchGroups: fetchFavoriteGroups,
})
</script>

<template>
  <div
    class="min-h-dvh overflow-x-hidden bg-base-200/80 bg-[radial-gradient(120%_18rem_at_50%_0%,color-mix(in_oklab,var(--color-primary)_8%,transparent)_0%,transparent_100%)] dark:bg-base-100 dark:bg-[radial-gradient(120%_18rem_at_50%_0%,color-mix(in_oklab,var(--color-primary)_12%,transparent)_0%,transparent_100%)]"
  >
    <PageContainer>
      <section class="flex flex-col" :aria-busy="loading">
        <h1 class="sr-only">{{ pageConfig.label }}</h1>

        <!-- 分组切换 + 排序 -->
        <div
          v-if="loaded && items.length > 0"
          class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1"
        >
          <div
            class="inline-flex justify-self-start rounded-xl bg-base-100/90 p-1 dark:bg-base-200/90"
            role="group"
            aria-label="分组方式"
          >
            <button
              v-for="mode in [
                { value: 'subject', label: '按科目' },
                { value: 'paper', label: '按题集' },
              ]"
              :key="mode.value"
              class="flex h-7 items-center rounded-lg px-3 text-xs transition-all duration-150 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary aria-disabled:opacity-60"
              :class="
                groupMode === mode.value
                  ? 'bg-primary/12 font-semibold text-primary dark:bg-primary/18'
                  : 'font-medium text-base-content/70 hover:text-base-content'
              "
              type="button"
              :aria-disabled="loading"
              :aria-pressed="groupMode === mode.value"
              @click="selectGroupMode(mode.value as CollectionGroupBy)"
            >
              {{ mode.label }}
            </button>
          </div>

          <SortMenu
            :model-value="`${sortField}-${sortOrder}`"
            :options="COLLECTION_SORT_OPTIONS"
            :loading="loading"
            @update:model-value="selectSortOption"
          />
        </div>

        <p v-if="loading && items.length > 0" class="sr-only" role="status">正在加载列表</p>

        <!-- 与真实列表同构的骨架占位 -->
        <div
          v-if="loading && items.length === 0"
          role="status"
          aria-live="polite"
          aria-label="正在加载收藏列表…"
          class="space-y-3"
        >
          <div class="flex items-center justify-between gap-2">
            <span
              class="h-9 w-36 animate-pulse rounded-xl bg-base-100/90 dark:bg-base-200/90"
            ></span>
            <span
              class="h-9 w-24 animate-pulse rounded-xl bg-base-100/90 dark:bg-base-200/90"
            ></span>
          </div>
          <div class="space-y-2.5">
            <div
              v-for="index in 4"
              :key="index"
              class="flex items-center gap-3 rounded-2xl bg-base-100 px-4 py-3 dark:bg-base-200"
            >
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
              <span
                class="h-6 w-12 animate-pulse rounded-lg bg-base-200/70 dark:bg-base-300/50"
              ></span>
            </div>
          </div>
        </div>

        <PagePlaceholder v-else-if="loadError && items.length === 0">
          <div class="w-full rounded-2xl bg-base-100 dark:bg-base-200">
            <EmptyState
              :icon="CircleAlert"
              tone="error"
              title="收藏加载失败"
              description="请稍后重试"
              action-label="重试"
              embedded
              @action="loadFavorites"
            />
          </div>
        </PagePlaceholder>

        <PagePlaceholder v-else-if="items.length === 0">
          <div class="w-full rounded-2xl bg-base-100 dark:bg-base-200">
            <EmptyState
              :icon="pageConfig.icon"
              :title="pageConfig.emptyTitle"
              :description="pageConfig.emptyDescription"
              action-label="去练习"
              embedded
              @action="router.push({ name: 'home' })"
            />
          </div>
        </PagePlaceholder>

        <div v-else class="mt-3 space-y-2.5">
          <div
            v-if="loadError"
            class="flex items-center justify-between gap-3 rounded-xl bg-error/10 px-4 py-2.5 text-xs font-medium text-error dark:bg-error/15"
            role="status"
          >
            <span class="flex min-w-0 flex-1 items-center gap-2">
              <CircleAlert :size="15" class="shrink-0" aria-hidden="true" />
              <span class="min-w-0 leading-snug">更新失败，已保留原列表</span>
            </span>
            <button
              class="h-7 shrink-0 rounded-lg bg-base-100 px-3 text-xs font-medium text-error transition-all duration-150 active:scale-[0.96] active:opacity-80 dark:bg-base-200"
              type="button"
              @click="loadFavorites"
            >
              重试
            </button>
          </div>
          <button
            v-for="item in items"
            :key="displayedGroupMode === 'paper' ? item.paperId : item.subjectCode"
            class="flex w-full min-w-0 items-center gap-3 rounded-2xl bg-base-100 px-4 py-3 text-left transition-all duration-150 active:scale-[0.99] active:bg-base-200/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary dark:bg-base-200 dark:active:bg-base-300/50"
            type="button"
            :aria-label="`${displayedGroupMode === 'paper' ? item.paperName : item.subjectName}，${item.questionCount}题，开始练习`"
            @click="openPractice(item)"
          >
            <span
              class="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary dark:bg-primary/15"
              aria-hidden="true"
            >
              <component :is="displayedGroupMode === 'paper' ? FileText : BookOpen" :size="16" />
            </span>

            <span class="min-w-0 flex-1">
              <span class="block truncate text-sm font-medium leading-snug text-base-content">
                {{ displayedGroupMode === 'paper' ? item.paperName : item.subjectName }}
              </span>
              <span class="mt-0.5 block truncate text-xs leading-snug text-base-content/55">
                <template v-if="displayedGroupMode === 'paper'">{{ item.subjectName }} · </template>
                {{ formatCollectedTimeText(item.lastCollectedAt) || '已收录' }}
              </span>
            </span>

            <span
              class="shrink-0 rounded-lg bg-primary/10 px-2 py-0.5 text-xs font-medium tabular-nums text-primary dark:bg-primary/15"
            >
              {{ item.questionCount }} 题
            </span>

            <ChevronRight :size="15" class="shrink-0 text-base-content/30" aria-hidden="true" />
          </button>
        </div>
      </section>
    </PageContainer>
  </div>
</template>
