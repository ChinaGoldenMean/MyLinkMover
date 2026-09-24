/**
 * settings store 单元测试
 * @author litiewang
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useSettingsStore } from '@/stores/settings'
import { DEFAULT_SETTINGS } from '@/types'

// ─── mock localStorage ────────────────────────────────

const localStorageMock = (() => {
  let store: Record<string, string> = {}
  return {
    getItem: vi.fn((key: string) => store[key] ?? null),
    setItem: vi.fn((key: string, value: string) => {
      store[key] = value
    }),
    removeItem: vi.fn((key: string) => {
      delete store[key]
    }),
    clear: vi.fn(() => {
      store = {}
    }),
  }
})()

Object.defineProperty(window, 'localStorage', {
  value: localStorageMock,
})

// ─── 测试用例 ──────────────────────────────────────────

describe('useSettingsStore', () => {
  beforeEach(() => {
    localStorageMock.clear()
    setActivePinia(createPinia())
  })

  describe('State', () => {
    it('初始状态应使用 DEFAULT_SETTINGS', () => {
      const store = useSettingsStore()
      expect(store.settings.default_target_drive).toBe(DEFAULT_SETTINGS.default_target_drive)
      expect(store.settings.min_scan_size_mb).toBe(DEFAULT_SETTINGS.min_scan_size_mb)
      expect(store.settings.theme).toBe(DEFAULT_SETTINGS.theme)
      expect(store.settings.language).toBe(DEFAULT_SETTINGS.language)
    })

    it('loaded 应为 true', () => {
      const store = useSettingsStore()
      expect(store.loaded).toBe(true)
    })
  })

  describe('Getters', () => {
    it('defaultTargetDrive 应返回默认目标盘', () => {
      const store = useSettingsStore()
      store.setDefaultTargetDrive('D:')
      expect(store.defaultTargetDrive()).toBe('D:')
    })

    it('minScanSizeMb 应返回最小扫描大小', () => {
      const store = useSettingsStore()
      store.setMinScanSizeMb(500)
      expect(store.minScanSizeMb()).toBe(500)
    })

    it('theme 应返回主题模式', () => {
      const store = useSettingsStore()
      store.setTheme('dark')
      expect(store.theme()).toBe('dark')
    })
  })

  describe('Actions', () => {
    it('updateSetting 应更新单个设置项并持久化', () => {
      const store = useSettingsStore()
      store.updateSetting('default_target_drive', 'E:')
      expect(store.settings.default_target_drive).toBe('E:')
      expect(localStorageMock.setItem).toHaveBeenCalled()
    })

    it('updateSettings 应批量更新设置', () => {
      const store = useSettingsStore()
      store.updateSettings({
        default_target_drive: 'D:',
        min_scan_size_mb: 200,
        auto_backup: true,
      })
      expect(store.settings.default_target_drive).toBe('D:')
      expect(store.settings.min_scan_size_mb).toBe(200)
      expect(store.settings.auto_backup).toBe(true)
    })

    it('setDefaultTargetDrive 应设置默认目标盘', () => {
      const store = useSettingsStore()
      store.setDefaultTargetDrive('D:')
      expect(store.settings.default_target_drive).toBe('D:')
    })

    it('setMinScanSizeMb 应设置最小扫描大小', () => {
      const store = useSettingsStore()
      store.setMinScanSizeMb(1000)
      expect(store.settings.min_scan_size_mb).toBe(1000)
    })

    it('setTheme 应设置主题模式', () => {
      const store = useSettingsStore()
      store.setTheme('light')
      expect(store.settings.theme).toBe('light')
    })

    it('setAutoScanInterval 应设置自动扫描间隔', () => {
      const store = useSettingsStore()
      store.setAutoScanInterval('daily')
      expect(store.settings.auto_scan_interval).toBe('daily')
    })

    it('setLanguage 应设置语言', () => {
      const store = useSettingsStore()
      store.setLanguage('en')
      expect(store.settings.language).toBe('en')
    })

    it('resetToDefault 应重置为默认设置', () => {
      const store = useSettingsStore()
      store.updateSettings({
        default_target_drive: 'D:',
        min_scan_size_mb: 500,
        theme: 'dark',
      })
      store.resetToDefault()
      expect(store.settings.default_target_drive).toBe(DEFAULT_SETTINGS.default_target_drive)
      expect(store.settings.min_scan_size_mb).toBe(DEFAULT_SETTINGS.min_scan_size_mb)
      expect(store.settings.theme).toBe(DEFAULT_SETTINGS.theme)
    })

    it('loadFromBackend 应从后端数据加载设置', () => {
      const store = useSettingsStore()
      store.loadFromBackend({
        ...DEFAULT_SETTINGS,
        default_target_drive: 'E:',
        min_scan_size_mb: 200,
      })
      expect(store.settings.default_target_drive).toBe('E:')
      expect(store.settings.min_scan_size_mb).toBe(200)
    })

    it('loadFromBackend 应合并而非替换全部设置', () => {
      const store = useSettingsStore()
      store.setTheme('dark')
      store.loadFromBackend({
        ...DEFAULT_SETTINGS,
        default_target_drive: 'D:',
      })
      // default_target_drive 被覆盖
      expect(store.settings.default_target_drive).toBe('D:')
      // theme 保持 loadFromBackend 传入的值（因为是展开合并）
      expect(store.settings.theme).toBe(DEFAULT_SETTINGS.theme)
    })
  })

  describe('Persistence', () => {
    it('设置变更时应自动保存到 localStorage', () => {
      const store = useSettingsStore()
      store.setTheme('dark')
      // watch 触发 saveSettings
      expect(localStorageMock.setItem).toHaveBeenCalled()
    })

    it('从 localStorage 加载已保存的设置', () => {
      // 先保存设置
      localStorageMock.setItem(
        'linkmover-settings',
        JSON.stringify({ ...DEFAULT_SETTINGS, default_target_drive: 'D:', theme: 'dark' }),
      )
      // 重新创建 pinia 实例
      setActivePinia(createPinia())
      const store = useSettingsStore()
      expect(store.settings.default_target_drive).toBe('D:')
      expect(store.settings.theme).toBe('dark')
    })
  })
})
