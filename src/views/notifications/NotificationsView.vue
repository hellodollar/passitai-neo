<script setup lang="ts">
import { Bell, CircleAlert } from '@lucide/vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import { fetchNotifications } from '@/api/notifications'
import EmptyState from '@/components/common/EmptyState.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import { useAuthStore } from '@/stores/auth'
import { useNotificationSettingsStore } from '@/stores/notification-settings'
import { useNotificationsStore } from '@/stores/notifications'
import type { NotificationItem } from '@/types'
import { navigateBackOrReplace } from '@/utils/browse/navigation'
import { formatShanghaiDateTime, getShanghaiDayGroup } from '@/utils/date'
import { createSessionGuard } from '@/utils/session-guard'

const router = useRouter()
const auth = useAuthStore()
const notifications = useNotificationsStore()
const items = ref<NotificationItem[]>([])
const total = ref(0)
const page = ref(1)
const loading = ref(false)
const marking = ref(false)
const error = ref('')
const preferences = useNotificationSettingsStore()
void preferences.load()

const groups = computed(() =>
  ['今天', '昨天', '更早']
    .map((label) => ({
      label,
      items: items.value.filter((item) => getShanghaiDayGroup(item.publishedAt) === label),
    }))
    .filter((group) => group.items.length),
)

const guard = createSessionGuard()
let version = 0
let disposed = false

function goBack() {
  navigateBackOrReplace(router, '/', ['/', '/me'])
}

async function load(append = false) {
  const current = ++version
  const isCurrent = guard.captureRead()
  const targetPage = append ? page.value + 1 : 1
  loading.value = true
  error.value = ''
  if (!append) {
    items.value = []
    total.value = 0
    page.value = 1
  }
  try {
    const result = await fetchNotifications({ page: targetPage })
    if (disposed || current !== version || !isCurrent()) return
    // 分页期间新发布的消息可能改变边界；同一条只展示一次。
    items.value = [
      ...new Map(
        [...(append ? items.value : []), ...result.items].map((item) => [item.id, item]),
      ).values(),
    ]
    total.value = result.total
    page.value = targetPage
    void markAllRead()
  } catch (e) {
    if (!disposed && current === version && isCurrent()) {
      error.value = e instanceof Error ? e.message : '消息获取失败'
    }
  } finally {
    if (!disposed && current === version) loading.value = false
  }
}

/** 无详情页：进入列表即视为全部已读；失败时保留未读点，下次加载重试。 */
async function markAllRead() {
  if (marking.value || !items.value.some((item) => !item.readAt)) return
  const current = version
  const isCurrent = guard.captureWrite()
  marking.value = true
  try {
    await notifications.markAllRead()
    if (disposed || current !== version || !isCurrent()) return
    items.value.forEach((item) => {
      item.readAt = item.readAt ?? new Date().toISOString()
    })
  } catch {
    // 已读状态未保存时未读点仍在；摘要由 store 在成功路径统一刷新。
  } finally {
    if (!disposed && current === version) marking.value = false
  }
}

watch(
  () => auth.session?.token,
  () => {
    guard.reset()
    marking.value = false
    void load()
  },
  { immediate: true },
)

onMounted(() => void notifications.refresh())

onBeforeUnmount(() => {
  disposed = true
  version++
  guard.reset()
})
</script>
<template>
  <section class="flex min-h-dvh w-full min-w-0 flex-col bg-base-200/80 dark:bg-base-100">
    <PageHeader title="消息中心" back-label="返回" @back="goBack" />
    <div
      class="flex w-full min-w-0 flex-1 flex-col px-4 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-[calc(3.75rem+env(safe-area-inset-top))]"
    >
      <!-- 已有列表时的刷新/翻页异常提示 -->
      <div
        v-if="error && items.length > 0"
        role="alert"
        class="mb-3 flex items-center justify-between gap-3 rounded-xl bg-error/10 px-4 py-2.5 text-xs font-medium text-error dark:bg-error/15"
      >
        <span class="flex min-w-0 flex-1 items-center gap-2">
          <CircleAlert :size="15" class="shrink-0" aria-hidden="true" />
          <span class="min-w-0 leading-snug">{{ error }}</span>
        </span>
        <button
          class="h-7 shrink-0 rounded-lg bg-base-100 px-3 text-xs font-medium text-error transition-all duration-150 active:scale-[0.96] active:opacity-80 disabled:opacity-50 dark:bg-base-200"
          type="button"
          :disabled="loading"
          @click="load()"
        >
          重试
        </button>
      </div>

      <!-- 首次加载骨架占位 -->
      <div
        v-if="loading && !items.length"
        class="space-y-3"
        role="status"
        aria-live="polite"
        aria-label="正在加载消息…"
      >
        <span class="block h-3.5 w-10 animate-pulse rounded bg-base-300/60 dark:bg-base-200"></span>
        <div class="space-y-2.5">
          <div
            v-for="index in 4"
            :key="index"
            class="flex items-start gap-3 rounded-2xl bg-base-100 px-4 py-3 dark:bg-base-200"
          >
            <span
              class="size-9 shrink-0 animate-pulse rounded-xl bg-base-200/80 dark:bg-base-300/60"
            ></span>
            <div class="min-w-0 flex-1 space-y-2">
              <span
                class="block h-3.5 w-44 animate-pulse rounded bg-base-200/80 dark:bg-base-300/60"
              ></span>
              <span
                class="block h-3 w-full animate-pulse rounded bg-base-200/65 dark:bg-base-300/45"
              ></span>
              <span
                class="block h-2.5 w-24 animate-pulse rounded bg-base-200/65 dark:bg-base-300/45"
              ></span>
            </div>
          </div>
        </div>
      </div>

      <!-- 首次加载失败态 -->
      <div
        v-else-if="error && !items.length"
        class="flex flex-1 items-center justify-center pb-[calc(3rem+env(safe-area-inset-bottom))]"
      >
        <div class="w-full rounded-2xl bg-base-100 dark:bg-base-200">
          <EmptyState
            :icon="CircleAlert"
            tone="error"
            title="消息加载失败"
            :description="error"
            action-label="重试"
            embedded
            @action="load()"
          />
        </div>
      </div>

      <!-- 空态 -->
      <div
        v-else-if="!items.length"
        class="flex flex-1 items-center justify-center pb-[calc(3rem+env(safe-area-inset-bottom))]"
      >
        <div class="w-full rounded-2xl bg-base-100 dark:bg-base-200">
          <EmptyState
            :icon="Bell"
            tone="neutral"
            title="暂无消息"
            description="学习提醒与系统公告会显示在这里"
            embedded
          />
        </div>
      </div>

      <template v-else>
        <div v-for="group in groups" :key="group.label" class="mb-3">
          <p class="mb-2 mt-1 px-0.5 text-xs font-medium text-base-content/55">{{ group.label }}</p>
          <div class="space-y-2.5">
            <div
              v-for="item in group.items"
              :key="item.id"
              class="flex w-full min-w-0 items-start gap-3 rounded-2xl bg-base-100 px-4 py-3 dark:bg-base-200"
            >
              <span
                class="relative flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary dark:bg-primary/15"
              >
                <Bell :size="16" aria-hidden="true" />
                <span
                  v-if="!item.readAt"
                  class="absolute -right-0.5 -top-0.5 size-2.5 rounded-full border-2 border-base-100 bg-error dark:border-base-200"
                  aria-label="未读"
                ></span>
              </span>
              <span class="min-w-0 flex-1">
                <span
                  class="block truncate text-sm leading-snug"
                  :class="
                    item.readAt
                      ? 'font-medium text-base-content/70'
                      : 'font-semibold text-base-content'
                  "
                >
                  {{ item.title }}
                </span>
                <span
                  v-if="preferences.settings?.contentPreview"
                  class="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-base-content/55"
                >
                  {{ item.contentPreview }}
                </span>
                <span class="mt-1 block text-[11px] font-medium tabular-nums text-base-content/55">
                  {{ formatShanghaiDateTime(item.publishedAt) }}
                </span>
              </span>
            </div>
          </div>
        </div>

        <button
          v-if="page * 20 < total"
          class="mt-1 flex h-10 w-full items-center justify-center gap-1.5 rounded-2xl bg-base-100 text-xs font-medium text-base-content/70 transition-all duration-150 active:scale-[0.98] active:bg-base-200/60 disabled:opacity-50 dark:bg-base-200 dark:active:bg-base-300/50"
          type="button"
          :disabled="loading"
          @click="load(true)"
        >
          <span v-if="loading" class="loading loading-spinner loading-xs" aria-hidden="true"></span>
          {{ loading ? '加载中…' : '加载更多' }}
        </button>
      </template>
    </div>
  </section>
</template>
