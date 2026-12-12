import { createRouter, type RouterHistory } from 'vue-router'

import { AUTH_INVALIDATED_EVENT } from '@/constants/app'
import { useAuthStore } from '@/stores/auth'
import { useExamPlanStore } from '@/stores/exam-plan'
import { showErrorToast } from '@/utils/toast'

declare module 'vue-router' {
  interface RouteMeta {
    auth: 'required' | 'guest' | 'public'
    layout: 'tab' | 'page' | 'bare'
    wide?: boolean
    scroll?: 'managed' | 'auto'
  }
}

export function createAppRouter(history: RouterHistory) {
  const router = createRouter({
    history,
    scrollBehavior(to, from, savedPosition) {
      if (to.meta.scroll === 'managed' || to.path === from.path) {
        return false
      }
      return savedPosition ?? { left: 0, top: 0 }
    },
    routes: [
      {
        path: '/',
        name: 'home',
        beforeEnter: () => {
          // 与首页异步模块并行加载，计划失败由首页提供重试。
          void useExamPlanStore().load()
        },
        component: () => import('@/views/home/HomeView.vue'),
        meta: { auth: 'required', layout: 'tab', scroll: 'managed' },
      },
      {
        path: '/practice/:paperId',
        name: 'practice',
        component: () => import('@/views/practice/PracticeView.vue'),
        props: (route) => ({ source: 'practice', paperId: route.params.paperId }),
        meta: { auth: 'required', layout: 'page' },
      },
      {
        path: '/practice/:paperId/result/:submissionId',
        name: 'practice-result',
        component: () => import('@/views/practice/PracticeResultView.vue'),
        props: true,
        meta: { auth: 'required', layout: 'page', wide: true },
      },
      {
        path: '/favorites',
        name: 'favorites',
        component: () => import('@/views/favorites/FavoritesView.vue'),
        meta: { auth: 'required', layout: 'tab', scroll: 'managed' },
      },
      {
        path: '/favorites/practice/:groupBy(subject|paper)/:groupId',
        name: 'favorites-practice',
        component: () => import('@/views/practice/PracticeView.vue'),
        props: (route) => ({
          source: 'favorites',
          groupBy: route.params.groupBy,
          groupId: route.params.groupId,
        }),
        meta: { auth: 'required', layout: 'page' },
      },
      {
        path: '/mistakes',
        name: 'mistakes',
        component: () => import('@/views/mistakes/MistakesView.vue'),
        meta: { auth: 'required', layout: 'tab', scroll: 'managed' },
      },
      {
        path: '/mistakes/practice/:groupBy(subject|paper)/:groupId',
        name: 'mistakes-practice',
        component: () => import('@/views/practice/PracticeView.vue'),
        props: (route) => ({
          source: 'mistakes',
          groupBy: route.params.groupBy,
          groupId: route.params.groupId,
        }),
        meta: { auth: 'required', layout: 'page' },
      },
      {
        path: '/notifications',
        name: 'notifications',
        component: () => import('@/views/notifications/NotificationsView.vue'),
        meta: { auth: 'required', layout: 'page' },
      },
      {
        path: '/me',
        name: 'me',
        component: () => import('@/views/me/MeView.vue'),
        meta: { auth: 'required', layout: 'tab' },
      },
      {
        path: '/login',
        name: 'login',
        component: () => import('@/views/auth/LoginView.vue'),
        meta: { auth: 'guest', layout: 'bare' },
      },
      {
        path: '/register',
        name: 'register',
        component: () => import('@/views/auth/RegisterView.vue'),
        meta: { auth: 'guest', layout: 'bare' },
      },
      {
        path: '/:pathMatch(.*)*',
        name: 'not-found',
        component: () => import('@/views/NotFoundView.vue'),
        meta: { auth: 'public', layout: 'bare' },
      },
    ],
  })

  router.beforeEach((to) => {
    const auth = useAuthStore()
    if (to.meta.auth === 'required' && !auth.isAuthenticated) {
      return { name: 'login', query: { redirect: to.fullPath } }
    }
    if (to.meta.auth === 'guest' && auth.isAuthenticated) {
      return { name: 'home' }
    }
  })

  // 预加载考试计划时，401 可能先于首页异步模块返回。
  router.beforeResolve((to) => {
    if (to.name === 'home' && !useAuthStore().isAuthenticated) {
      return { name: 'login', query: { redirect: to.fullPath } }
    }
  })

  window.addEventListener(AUTH_INVALIDATED_EVENT, () => {
    // 先清会话，登录页守卫才能放行。
    useAuthStore().clearSession()
    const current = router.currentRoute.value
    if (!current.name || current.meta.auth !== 'required') return
    showErrorToast('登录状态已失效，请重新登录')
    void router.replace({ name: 'login', query: { redirect: current.fullPath } })
  })

  return router
}
