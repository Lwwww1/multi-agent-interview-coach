import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { signedIn } from './data/workspace'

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

router.beforeEach(async to => {
  const account = await signedIn().catch(() => false)
  if (to.meta.guestOnly && account) return { name: 'interviews' }
  if (!to.meta.guestOnly && !account) return { name: 'auth' }
})
