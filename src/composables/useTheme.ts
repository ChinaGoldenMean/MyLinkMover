/**
 * 主题切换 composable — 支持浅色/深色/跟随系统三种模式
 * @author litiewang
 */
import { ref, watch, onMounted, onUnmounted } from 'vue'
import type { ThemeMode } from '@/types'

const STORAGE_KEY = 'linkmover-theme'

/** 当前主题模式 */
const themeMode = ref<ThemeMode>('system')

/** 实际生效的主题 (light / dark) */
const effectiveTheme = ref<'light' | 'dark'>('light')

/** 系统偏好媒体查询 */
let mediaQuery: MediaQueryList | null = null

/** 系统主题变化监听器 */
function handleSystemChange(e: MediaQueryListEvent): void {
  if (themeMode.value === 'system') {
    effectiveTheme.value = e.matches ? 'dark' : 'light'
    applyTheme(effectiveTheme.value)
  }
}

/** 将主题 class 应用到 <html> */
function applyTheme(theme: 'light' | 'dark'): void {
  const root = document.documentElement
  if (theme === 'dark') {
    root.classList.add('dark')
  } else {
    root.classList.remove('dark')
  }
}

/** 计算实际生效主题 */
function computeEffective(): 'light' | 'dark' {
  if (themeMode.value === 'system') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  }
  return themeMode.value
}

/** 从 localStorage 加载已保存的主题 */
function loadSavedTheme(): void {
  const saved = localStorage.getItem(STORAGE_KEY) as ThemeMode | null
  if (saved && ['light', 'dark', 'system'].includes(saved)) {
    themeMode.value = saved
  }
}

/** 设置主题模式 */
function setTheme(mode: ThemeMode): void {
  themeMode.value = mode
  localStorage.setItem(STORAGE_KEY, mode)
  effectiveTheme.value = computeEffective()
  applyTheme(effectiveTheme.value)
}

/** 切换浅色/深色 (在 light 和 dark 之间快速切换, 不含 system) */
function toggleTheme(): void {
  setTheme(effectiveTheme.value === 'light' ? 'dark' : 'light')
}

/**
 * 主题切换 composable
 *
 * @example
 * ```ts
 * const { themeMode, effectiveTheme, setTheme, toggleTheme } = useTheme()
 * setTheme('dark')
 * ```
 */
export function useTheme() {
  onMounted(() => {
    loadSavedTheme()
    effectiveTheme.value = computeEffective()
    applyTheme(effectiveTheme.value)

    mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    mediaQuery.addEventListener('change', handleSystemChange)
  })

  onUnmounted(() => {
    if (mediaQuery) {
      mediaQuery.removeEventListener('change', handleSystemChange)
      mediaQuery = null
    }
  })

  // 当 themeMode 变化时重新计算 (用于外部直接修改 themeMode.value 的场景)
  watch(themeMode, (mode) => {
    effectiveTheme.value = computeEffective()
    applyTheme(effectiveTheme.value)
    localStorage.setItem(STORAGE_KEY, mode)
  })

  return {
    /** 当前主题模式: light / dark / system */
    themeMode,
    /** 实际生效主题: light / dark */
    effectiveTheme,
    /** 设置主题模式 */
    setTheme,
    /** 在浅色/深色之间快速切换 */
    toggleTheme,
  }
}
