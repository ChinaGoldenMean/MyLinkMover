/**
 * types/index.ts 类型与默认值测试
 * @author litiewang
 */
import { describe, it, expect } from 'vitest'
import { DEFAULT_SETTINGS } from '@/types'

describe('types: DEFAULT_SETTINGS', () => {
  it('应包含所有必需的设置字段', () => {
    expect(DEFAULT_SETTINGS).toHaveProperty('default_target_drive')
    expect(DEFAULT_SETTINGS).toHaveProperty('target_dir_template')
    expect(DEFAULT_SETTINGS).toHaveProperty('min_scan_size_mb')
    expect(DEFAULT_SETTINGS).toHaveProperty('auto_backup')
    expect(DEFAULT_SETTINGS).toHaveProperty('pause_on_failure')
    expect(DEFAULT_SETTINGS).toHaveProperty('auto_scan_interval')
    expect(DEFAULT_SETTINGS).toHaveProperty('auto_update_rules')
    expect(DEFAULT_SETTINGS).toHaveProperty('auto_start')
    expect(DEFAULT_SETTINGS).toHaveProperty('theme')
    expect(DEFAULT_SETTINGS).toHaveProperty('language')
  })

  it('默认目标盘应为空字符串', () => {
    expect(DEFAULT_SETTINGS.default_target_drive).toBe('')
  })

  it('目标目录模板应包含变量占位符', () => {
    expect(DEFAULT_SETTINGS.target_dir_template).toContain('{drive}')
    expect(DEFAULT_SETTINGS.target_dir_template).toContain('{software}')
  })

  it('最小扫描大小应为正数', () => {
    expect(DEFAULT_SETTINGS.min_scan_size_mb).toBeGreaterThan(0)
  })

  it('默认主题应为 system', () => {
    expect(DEFAULT_SETTINGS.theme).toBe('system')
  })

  it('默认语言应为 zh-CN', () => {
    expect(DEFAULT_SETTINGS.language).toBe('zh-CN')
  })

  it('默认自动扫描间隔应为 startup', () => {
    expect(DEFAULT_SETTINGS.auto_scan_interval).toBe('startup')
  })

  it('默认不应自动备份', () => {
    expect(DEFAULT_SETTINGS.auto_backup).toBe(false)
  })

  it('默认应在失败时暂停', () => {
    expect(DEFAULT_SETTINGS.pause_on_failure).toBe(true)
  })
})
