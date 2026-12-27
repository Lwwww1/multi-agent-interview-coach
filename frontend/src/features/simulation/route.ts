import type { RouteRecordRaw } from 'vue-router'

export default {
  path: '/interviews/:sessionId/simulation',
  name: 'simulation',
  component: () => import('./SimulationPage.vue'),
  props: true,
  meta: { title: '模拟面试' },
} satisfies RouteRecordRaw
