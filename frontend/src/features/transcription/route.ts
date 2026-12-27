import type { RouteRecordRaw } from 'vue-router'

export default {
  path: '/interviews/:sessionId/transcription',
  name: 'transcription',
  component: () => import('./TranscriptionPage.vue'),
  props: true,
  meta: { title: '转写进度' },
} satisfies RouteRecordRaw
