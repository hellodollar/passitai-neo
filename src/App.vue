<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, watch } from 'vue'
import { useRoute } from 'vue-router'

import AppToast from '@/components/common/AppToast.vue'
import { useAuthStore } from '@/stores/auth'
import { useNotificationsStore } from '@/stores/notifications'

const BottomTabBar = defineAsyncComponent(() => import('@/components/common/BottomTabBar.vue'))
const route = useRoute()
const auth = useAuthStore()
const notifications = useNotificationsStore()

const showShell = computed(() => route.meta.layout === 'tab' || route.meta.layout === 'page')
const showTabs = computed(() => route.meta.layout === 'tab')

watch(
  [() => auth.session?.token, showTabs],
  () => {
    if (auth.isAuthenticated && showTabs.value) {
      notifications.start()
    } else {
      notifications.stop()
    }
  },
  { immediate: true },
)
onBeforeUnmount(notifications.stop)
</script>

<template>
  <div
    v-if="showShell"
    class="min-h-dvh overflow-x-clip bg-base-100 text-base-content"
    :class="{ '[--page-width:72rem]': route.meta.wide }"
  >
    <div
      class="mx-auto min-h-dvh w-full max-w-[var(--page-width,32rem)] overflow-x-clip bg-base-100 md:border-x md:border-base-content/[0.06] dark:md:border-base-content/[0.08]"
    >
      <main class="min-w-0 overflow-x-clip">
        <RouterView />
      </main>
      <BottomTabBar
        v-if="showTabs"
        class="fixed bottom-0 left-1/2 z-30 w-full max-w-[32rem] -translate-x-1/2 border-t border-base-content/[0.06] bg-base-100/92 px-2.5 pb-[calc(0.35rem+env(safe-area-inset-bottom))] pt-1 backdrop-blur-xl dark:border-base-content/[0.08]"
      />
    </div>
  </div>
  <RouterView v-else />
  <AppToast />
</template>
