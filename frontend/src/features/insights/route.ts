import type { RouteRecordRaw } from 'vue-router'

export default {
  path: '/insights',
  name: 'insights',
  component: () => import('./InsightsPage.vue'),
  meta: { title: '能力画像' },
} satisfies RouteRecordRaw
