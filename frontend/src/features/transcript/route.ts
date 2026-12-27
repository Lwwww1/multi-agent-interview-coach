import type { RouteRecordRaw } from 'vue-router'

export default {
  path: '/interviews/:sessionId/transcript',
  name: 'transcript',
  component: () => import('./TranscriptPage.vue'),
  props: true,
  meta: { title: '真实面试逐字稿' },
} satisfies RouteRecordRaw
