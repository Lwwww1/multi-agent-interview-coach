import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'

const featureRoutes = import.meta.glob<RouteRecordRaw>('./features/*/route.ts', {
  eager: true,
  import: 'default',
})

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    ...Object.values(featureRoutes),
    { path: '/:pathMatch(.*)*', redirect: { name: 'interviews' } },
  ],
})
