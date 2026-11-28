<script setup lang="ts">
import { CircleAlert } from '@lucide/vue'
import { ref, watch } from 'vue'

import BasePopup from '@/components/common/BasePopup.vue'
import SettingsToggleItem from '@/components/common/SettingsToggleItem.vue'
import { useNotificationSettingsStore } from '@/stores/notification-settings'

const model = defineModel<boolean>({ default: false })
const preferences = useNotificationSettingsStore()
const saving = ref(false)
const saveError = ref<string | null>(null)
const rows = [
  {
    key: 'inAppBanner',
    title: '应用内横幅',
    description: '在首页顶部展示最新未读消息提醒',
  },
  {
    key: 'contentPreview',
    title: '显示内容预览',
    description: '在消息横幅和消息列表中显示正文摘要',
  },
] as const

async function save(key: 'inAppBanner' | 'contentPreview', value: boolean) {
  if (saving.value) return
  saving.value = true
  saveError.value = null
  try {
    await preferences.save({ [key]: value })
  } catch (e) {
    saveError.value = e instanceof Error ? e.message : '设置保存失败'
  } finally {
    saving.value = false
  }
}

watch(model, (active) => {
  saveError.value = null
  if (active) void preferences.load()
})
</script>
<template>
  <BasePopup v-model="model" title="通知">
    <div v-if="preferences.settings" class="grid gap-2">
      <SettingsToggleItem
        v-for="row in rows"
        :key="row.key"
        :model-value="preferences.settings[row.key]"
        :title="row.title"
        :description="row.description"
        :disabled="preferences.isLoading || saving"
        @update:model-value="save(row.key, $event)"
      />
    </div>
    <div
      v-else-if="preferences.isLoading"
      role="status"
      aria-live="polite"
      aria-label="正在加载通知设置…"
      class="grid gap-2"
    >
      <div
        v-for="index in 2"
        :key="index"
        class="flex items-center justify-between gap-4 rounded-xl bg-base-200/65 px-3.5 py-3 dark:bg-base-300/45"
      >
        <div class="min-w-0 flex-1 space-y-1.5">
          <span
            class="block h-3.5 w-24 animate-pulse rounded bg-base-200 dark:bg-base-300/70"
          ></span>
          <span
            class="block h-3 w-44 animate-pulse rounded bg-base-200/80 dark:bg-base-300/55"
          ></span>
        </div>
        <span
          class="h-5 w-9 shrink-0 animate-pulse rounded-full bg-base-200 dark:bg-base-300/70"
        ></span>
      </div>
    </div>
    <div
      v-if="preferences.error || saveError"
      role="alert"
      class="flex items-center justify-between gap-3 rounded-xl bg-error/10 px-4 py-2.5 text-xs font-medium text-error dark:bg-error/15"
      :class="preferences.settings ? 'mt-3' : ''"
    >
      <span class="flex min-w-0 flex-1 items-center gap-2">
        <CircleAlert :size="15" class="shrink-0" aria-hidden="true" />
        <span class="min-w-0 leading-snug">{{ saveError ?? preferences.error }}</span>
      </span>
      <button
        v-if="!preferences.settings"
        type="button"
        class="h-7 shrink-0 rounded-lg bg-base-100 px-3 text-xs font-medium text-error transition-all duration-150 active:scale-[0.96] active:opacity-80 dark:bg-base-200"
        @click="preferences.load()"
      >
        重试
      </button>
    </div>
  </BasePopup>
</template>
