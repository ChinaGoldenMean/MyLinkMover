<!--
  App.vue — 根组件: 左侧导航栏 + 右侧内容区
  @author litiewang
-->
<script setup lang="ts">
import { RouterLink, RouterView, useRoute } from 'vue-router'
import { computed } from 'vue'
import { useTheme } from '@/composables/useTheme'

const route = useRoute()
const { themeMode, effectiveTheme, setTheme, toggleTheme } = useTheme()

/** 当前页面标题 */
const pageTitle = computed(() => (route.meta.title as string) ?? 'LinkMover')

/** 导航项配置 */
const navItems = [
  { to: '/', label: '首页', icon: '📊' },
  { to: '/migrated', label: '已迁移', icon: '📁' },
  { to: '/settings', label: '设置', icon: '⚙' },
]
</script>

<template>
  <div class="flex h-screen w-screen overflow-hidden bg-lm-bg text-lm-text dark:bg-lm-dark-bg dark:text-lm-dark-text">
    <!-- ─── 左侧导航栏 ─── -->
    <aside class="flex w-56 flex-shrink-0 flex-col border-r border-lm-border bg-lm-card dark:border-lm-dark-border dark:bg-lm-dark-card">
      <!-- Logo 区域 -->
      <div class="flex h-14 items-center gap-2 px-5">
        <span class="text-xl">🔗</span>
        <span class="text-lg font-bold tracking-tight">LinkMover</span>
      </div>

      <!-- 导航菜单 -->
      <nav class="flex flex-1 flex-col gap-1 px-3 py-2">
        <RouterLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          class="lm-nav-item"
          :class="{ 'lm-nav-item-active': route.path === item.to }"
        >
          <span class="text-base">{{ item.icon }}</span>
          <span>{{ item.label }}</span>
        </RouterLink>
      </nav>

      <!-- 底部主题切换 -->
      <div class="border-t border-lm-border px-3 py-3 dark:border-lm-dark-border">
        <button
          class="lm-nav-item w-full"
          @click="toggleTheme"
          :title="`当前: ${effectiveTheme === 'dark' ? '深色' : '浅色'}模式`"
        >
          <span class="text-base">{{ effectiveTheme === 'dark' ? '🌙' : '☀️' }}</span>
          <span>{{ effectiveTheme === 'dark' ? '深色模式' : '浅色模式' }}</span>
        </button>
      </div>
    </aside>

    <!-- ─── 右侧内容区 ─── -->
    <main class="flex flex-1 flex-col overflow-hidden">
      <!-- 顶部标题栏 -->
      <header class="flex h-14 flex-shrink-0 items-center justify-between border-b border-lm-border bg-lm-card px-6 dark:border-lm-dark-border dark:bg-lm-dark-card">
        <h1 class="text-base font-semibold">{{ pageTitle }}</h1>
        <div class="flex items-center gap-2">
          <!-- 主题三态切换 -->
          <div class="flex items-center gap-1 rounded-lg border border-lm-border p-0.5 dark:border-lm-dark-border">
            <button
              v-for="mode in (['light', 'dark', 'system'] as const)"
              :key="mode"
              class="rounded-md px-2 py-1 text-xs transition-colors"
              :class="themeMode === mode
                ? 'bg-lm-primary text-white dark:bg-lm-dark-primary'
                : 'text-lm-text-secondary hover:bg-lm-hover dark:text-lm-dark-text-secondary dark:hover:bg-lm-dark-hover'"
              @click="setTheme(mode)"
            >
              {{ mode === 'light' ? '浅色' : mode === 'dark' ? '深色' : '系统' }}
            </button>
          </div>
        </div>
      </header>

      <!-- 路由视图 (keep-alive 缓存首页，避免切回时重新扫描) -->
      <div class="flex-1 overflow-y-auto p-6">
        <RouterView v-slot="{ Component }">
          <keep-alive include="DashboardView,MigratedView">
            <component :is="Component" />
          </keep-alive>
        </RouterView>
      </div>
    </main>
  </div>
</template>
