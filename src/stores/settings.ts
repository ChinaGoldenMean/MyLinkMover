/**
 * Pinia store: 应用设置
 * 管理默认目标盘、最小扫描大小等设置项
 * 对应需求说明书 2.6 节
 * @author litiewang
 */
import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import type { AppSettings, ThemeMode, ScanInterval, Language } from '@/types'
import { DEFAULT_SETTINGS } from '@/types'

const STORAGE_KEY = 'linkmover-settings'

/** 从 localStorage 加载设置 */
function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) }
    }
  } catch {
    // JSON 解析失败时使用默认值
  }
  return { ...DEFAULT_SETTINGS }
}

/** 保存设置到 localStorage */
function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // 存储失败时静默忽略
  }
}

export const useSettingsStore = defineStore('settings', () => {
  // ─── State ──────────────────────────────────────────

  /** 应用设置 */
  const settings = ref<AppSettings>(loadSettings())

  /** 是否已加载 */
  const loaded = ref(true)

  // ─── Getters ────────────────────────────────────────

  /** 默认目标盘 */
  const defaultTargetDrive = () => settings.value.default_target_drive

  /** 最小扫描大小 (MB) */
  const minScanSizeMb = () => settings.value.min_scan_size_mb

  /** 主题模式 */
  const theme = () => settings.value.theme

  // ─── Actions ────────────────────────────────────────

  /** 更新单个设置项 */
  function updateSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]): void {
    settings.value[key] = value
    saveSettings(settings.value)
  }

  /** 批量更新设置 */
  function updateSettings(partial: Partial<AppSettings>): void {
    settings.value = { ...settings.value, ...partial }
    saveSettings(settings.value)
  }

  /** 设置默认目标盘 */
  function setDefaultTargetDrive(drive: string): void {
    updateSetting('default_target_drive', drive)
  }

  /** 设置最小扫描大小 */
  function setMinScanSizeMb(size: number): void {
    updateSetting('min_scan_size_mb', size)
  }

  /** 设置主题模式 */
  function setTheme(mode: ThemeMode): void {
    updateSetting('theme', mode)
  }

  /** 设置自动扫描间隔 */
  function setAutoScanInterval(interval: ScanInterval): void {
    updateSetting('auto_scan_interval', interval)
  }

  /** 设置语言 */
  function setLanguage(lang: Language): void {
    updateSetting('language', lang)
  }

  /** 重置为默认设置 */
  function resetToDefault(): void {
    settings.value = { ...DEFAULT_SETTINGS }
    saveSettings(settings.value)
  }

  /** 从后端加载设置 (Tauri store / 文件) */
  function loadFromBackend(data: AppSettings): void {
    settings.value = { ...DEFAULT_SETTINGS, ...data }
    saveSettings(settings.value)
  }

  // 自动持久化: 当 settings 变化时保存
  watch(
    settings,
    (val) => saveSettings(val),
    { deep: true },
  )

  return {
    // state
    settings,
    loaded,
    // getters
    defaultTargetDrive,
    minScanSizeMb,
    theme,
    // actions
    updateSetting,
    updateSettings,
    setDefaultTargetDrive,
    setMinScanSizeMb,
    setTheme,
    setAutoScanInterval,
    setLanguage,
    resetToDefault,
    loadFromBackend,
  }
})
