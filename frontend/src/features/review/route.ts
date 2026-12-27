import type { RouteRecordRaw } from 'vue-router'

export default {
  path: '/interviews/:sessionId/review',
  name: 'review',
  component: () => import('./ReviewPage.vue'),
  props: true,
  meta: { title: '复盘报告' },
} satisfies RouteRecordRaw
