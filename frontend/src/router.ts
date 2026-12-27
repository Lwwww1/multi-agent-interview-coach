import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { activeMockAccount } from './features/auth/mockAuth'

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

router.beforeEach(to => {
  const account = activeMockAccount()
  if (to.meta.guestOnly && account) return { name: 'interviews' }
  if (!to.meta.guestOnly && !account) return { name: 'auth' }
})
