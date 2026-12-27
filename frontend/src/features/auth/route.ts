import type { RouteRecordRaw } from 'vue-router'

export default {
  path: '/login',
  name: 'auth',
  component: () => import('./AuthPage.vue'),
  meta: { title: '登录', guestOnly: true },
} satisfies RouteRecordRaw
