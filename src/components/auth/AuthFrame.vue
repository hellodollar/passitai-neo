<script setup lang="ts">
import LogoPassitai from '@/components/common/LogoPassitai.vue'
import { APP_NAME } from '@/constants/app'

withDefaults(defineProps<{ title: string; showLogo?: boolean }>(), { showLogo: true })

const currentYear = new Date().getFullYear()
</script>

<template>
  <main
    class="flex min-h-dvh flex-col bg-base-200/80 bg-[radial-gradient(120%_22rem_at_50%_0%,color-mix(in_oklab,var(--color-primary)_11%,transparent)_0%,color-mix(in_oklab,var(--color-ai)_5%,transparent)_45%,transparent_100%)] px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-[calc(1rem+env(safe-area-inset-top))] dark:bg-base-100 dark:bg-[radial-gradient(120%_22rem_at_50%_0%,color-mix(in_oklab,var(--color-primary)_16%,transparent)_0%,color-mix(in_oklab,var(--color-ai)_8%,transparent)_45%,transparent_100%)]"
  >
    <section class="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-4">
      <LogoPassitai
        v-if="showLogo"
        role="img"
        :aria-label="APP_NAME"
        class="mx-auto mb-3 h-9 w-auto text-base-content"
      />
      <h1 class="mb-6 text-center text-xl font-semibold tracking-tight text-base-content">
        {{ title }}
      </h1>
      <div class="rounded-2xl bg-base-100 p-5 dark:bg-base-200">
        <slot></slot>
      </div>
    </section>
    <footer class="shrink-0 pt-4 text-center text-[11px] font-medium text-base-content/30">
      © {{ currentYear }} {{ APP_NAME }}
    </footer>
  </main>
</template>
