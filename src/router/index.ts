/**
 * Vue Router 配置 — 3 个路由: /, /migrated, /settings
 * @author litiewang
 */
import { createRouter, createWebHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'dashboard',
    component: () => import('@/views/DashboardView.vue'),
    meta: { title: '首页', icon: '📊' },
  },
  {
    path: '/migrated',
    name: 'migrated',
    component: () => import('@/views/MigratedView.vue'),
    meta: { title: '已迁移', icon: '📁' },
  },
  {
    path: '/settings',
    name: 'settings',
    component: () => import('@/views/SettingsView.vue'),
    meta: { title: '设置', icon: '⚙' },
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

export default router
