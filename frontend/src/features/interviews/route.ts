import type { RouteRecordRaw } from 'vue-router'
import InterviewListPage from './InterviewListPage.vue'

export default {
  path: '/',
  name: 'interviews',
  component: InterviewListPage,
  meta: { title: '我的面试' },
} satisfies RouteRecordRaw
