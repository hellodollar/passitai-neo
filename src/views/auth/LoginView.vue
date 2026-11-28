<script setup lang="ts">
import { LockKeyhole, Mail } from '@lucide/vue'
import { reactive, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import AuthFrame from '@/components/auth/AuthFrame.vue'
import FormField from '@/components/common/FormField.vue'
import { EMAIL_PATTERN } from '@/constants/auth'
import { useAuthStore } from '@/stores/auth'
import { resolveLoginRedirect } from '@/utils/browse/navigation'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const form = reactive({
  email: '',
  password: '',
})

const errors = reactive({
  email: '',
  password: '',
})

function validateEmail() {
  const value = form.email.trim()
  if (!value) errors.email = '请输入邮箱'
  else if (!EMAIL_PATTERN.test(value)) errors.email = '邮箱格式不正确'
  else errors.email = ''
  return !errors.email
}

function validatePassword() {
  if (!form.password) errors.password = '请输入密码'
  else errors.password = ''
  return !errors.password
}

const validators = {
  email: validateEmail,
  password: validatePassword,
} as const

// 首次提交前只做失焦校验；提交失败后进入实时校验，改对了错误立即消失
let submitted = false

watch(
  () => ({ ...form }),
  () => {
    if (!submitted) return
    for (const key of Object.keys(errors) as Array<keyof typeof errors>) {
      if (errors[key]) validators[key]()
    }
  },
)

async function submit() {
  if (auth.isLoading) return
  submitted = true
  const valid = Object.values(validators)
    .map((validate) => validate())
    .every(Boolean)
  if (!valid) return

  // 接口失败时错误提示由请求层统一弹出，成功才跳转
  const success = await auth.login({
    email: form.email.trim(),
    password: form.password,
  })
  if (success) await router.replace(resolveLoginRedirect(router, route.query.redirect))
}
</script>

<template>
  <AuthFrame title="登录">
    <form class="grid gap-0" novalidate @submit.prevent="submit">
      <FormField
        v-model="form.email"
        label="邮箱"
        :icon="Mail"
        :error="errors.email"
        inputmode="email"
        autocomplete="email"
        placeholder="you@example.com"
        @blur="validateEmail"
      />

      <FormField
        v-model="form.password"
        label="密码"
        :icon="LockKeyhole"
        :error="errors.password"
        type="password"
        autocomplete="current-password"
        placeholder="••••••••"
        @blur="validatePassword"
      />

      <button
        class="mt-1 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-primary text-sm font-medium text-primary-content transition-all duration-150 active:scale-[0.98] active:opacity-90 disabled:opacity-50"
        :disabled="auth.isLoading"
      >
        <span v-if="auth.isLoading" class="loading loading-spinner loading-xs"></span>
        {{ auth.isLoading ? '登录中…' : '登录' }}
      </button>
    </form>

    <p class="mt-4 text-center text-xs text-base-content/55">
      还没有账号？
      <RouterLink
        class="font-medium text-primary hover:underline"
        :to="{ name: 'register', query: { redirect: route.query.redirect } }"
        >创建账号</RouterLink
      >
    </p>
  </AuthFrame>
</template>
