/**
 * Mock 层入口 — 自动检测 Tauri 环境，切换真实 invoke / mock invoke
 * 在非 Tauri 环境 (纯浏览器 / Node.js dev server) 下自动启用 mock
 * @author litiewang
 */
import type {
  ScanResult,
  DiskInfo,
  MigrationResult,
  MigratedItem,
  ProcessInfo,
  ProgressEvent,
  BatchMigrationItem,
  VerifyResult,
} from '@/types'
import {
  mockScanDirectories,
  mockGetDiskInfo,
  mockMigrateDirectory,
  mockMigrateDirectoryBatch,
  mockCheckProcesses,
  mockStopProcesses,
  mockGetMigratedList,
  mockVerifyLink,
  mockRestoreLink,
} from './backend'

// ─── 环境检测 ──────────────────────────────────────────

/**
 * 检测是否在 Tauri 环境中运行
 * Tauri 2.0 注入 window.__TAURI_INTERNALS__ (核心通信层)
 * Tauri 1.x 注入 window.__TAURI__
 * 检查两者以兼容不同版本
 *
 * 额外检测：Tauri 2.0 WebView 的 User-Agent 包含 "Tauri"
 */
function isTauriEnvironment(): boolean {
  if (typeof window === 'undefined') return false

  const hasInternals = typeof (window as any).__TAURI_INTERNALS__ !== 'undefined'
  const hasTauriGlobal = typeof (window as any).__TAURI__ !== 'undefined'

  // Tauri 2.0 WebView 的 navigator.userAgent 包含 "Tauri"
  const hasTauriUA =
    typeof navigator !== 'undefined' &&
    typeof navigator.userAgent === 'string' &&
    navigator.userAgent.includes('Tauri')

  const result = hasInternals || hasTauriGlobal || hasTauriUA

  console.info('[LinkMover] Tauri 环境检测:', {
    hasInternals,
    hasTauriGlobal,
    hasTauriUA,
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'N/A',
    result,
  })

  return result
}

/** 当前是否使用 mock 后端 */
export const isMockMode = !isTauriEnvironment()

// ─── 真实 invoke (Tauri 环境) ──────────────────────────

/**
 * 动态导入 Tauri invoke (仅在 Tauri 环境下调用)
 * 避免在非 Tauri 环境下因 @tauri-apps/api 不可用而报错
 */
async function realInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core')
  return invoke<T>(cmd, args)
}

/**
 * 动态导入 Tauri event listen (仅在 Tauri 环境下调用)
 * 监听后端 emit 的事件，返回 unlisten 函数
 */
async function realListen(
  eventName: string,
  handler: (payload: any) => void,
): Promise<() => void> {
  const { listen } = await import('@tauri-apps/api/event')
  return listen(eventName, (event) => handler(event.payload))
}

// ─── 统一 invoke 接口 ──────────────────────────────────

/**
 * 统一后端调用接口
 * 自动在真实 Tauri invoke 和 mock 实现之间切换
 */
export const backend = {
  /**
   * 扫描目录，返回可迁移项列表
   * Tauri command: scan_directories
   */
  async scan_directories(): Promise<ScanResult[]> {
    if (isMockMode) {
      await new Promise((r) => setTimeout(r, 800))
      return mockScanDirectories()
    }
    return realInvoke<ScanResult[]>('scan_directories')
  },

  /**
   * 获取磁盘信息
   * Tauri command: get_disk_info
   */
  async get_disk_info(): Promise<DiskInfo[]> {
    if (isMockMode) {
      await new Promise((r) => setTimeout(r, 300))
      return mockGetDiskInfo()
    }
    return realInvoke<DiskInfo[]>('get_disk_info')
  },

  /**
   * 迁移单个目录
   * Tauri command: migrate_directory
   * Rust 参数: source_path, target_drive, name
   * 注意: Rust 端自己构建 target_path = {target_drive}\LinkMover\{name}
   */
  async migrate_directory(
    sourcePath: string,
    targetDrive: string,
    name: string,
    onProgress?: (event: ProgressEvent) => void,
  ): Promise<MigrationResult> {
    if (isMockMode) {
      // mock 模式下 targetPath 由调用方构建
      const targetPath = `${targetDrive}\\LinkMover\\${name}`
      return mockMigrateDirectory(sourcePath, targetPath, onProgress)
    }
    // Tauri 环境: 通过 event 监听进度
    let unlisten: (() => void) | null = null
    if (onProgress) {
      unlisten = await realListen('progress', (payload) => onProgress(payload as ProgressEvent))
    }
    try {
      return await realInvoke<MigrationResult>('migrate_directory', {
        sourcePath,
        targetDrive,
        name,
      })
    } finally {
      if (unlisten) unlisten()
    }
  },

  /**
   * 批量迁移目录
   * Tauri command: migrate_directory_batch
   * Rust 参数: request (BatchMigrationRequest { items }), target_drive
   * Rust 通过 app.emit("progress", event) 发送进度事件
   */
  async migrate_directory_batch(
    items: BatchMigrationItem[],
    targetDrive: string,
    onProgress?: (event: ProgressEvent) => void,
  ): Promise<MigrationResult[]> {
    if (isMockMode) {
      return mockMigrateDirectoryBatch(items, targetDrive, onProgress)
    }
    // Tauri 环境: 监听 "progress" 事件，转发给 onProgress 回调
    let unlisten: (() => void) | null = null
    if (onProgress) {
      unlisten = await realListen('progress', (payload) => onProgress(payload as ProgressEvent))
    }
    try {
      return await realInvoke<MigrationResult[]>('migrate_directory_batch', {
        request: { items },
        targetDrive,
      })
    } finally {
      if (unlisten) unlisten()
    }
  },

  /**
   * 检查进程占用
   * Tauri command: check_processes
   * Rust 参数: process_names (Vec<String>)
   */
  async check_processes(paths: string[]): Promise<ProcessInfo[]> {
    if (isMockMode) {
      return mockCheckProcesses(paths)
    }
    return realInvoke<ProcessInfo[]>('check_processes', { processNames: paths })
  },

  /**
   * 停止进程
   * Tauri command: stop_processes
   * Rust 返回 Result<Vec<String>, String> (已停止的进程名列表)
   * 前端期望 boolean (全部停止成功为 true)
   */
  async stop_processes(processes: ProcessInfo[]): Promise<boolean> {
    if (isMockMode) {
      return mockStopProcesses(processes)
    }
    try {
      const stopped = await realInvoke<string[]>('stop_processes', { processes })
      return stopped.length === processes.length
    } catch {
      return false
    }
  },

  /**
   * 获取已迁移项列表
   * Tauri command: get_migrated_list
   */
  async get_migrated_list(): Promise<MigratedItem[]> {
    if (isMockMode) {
      await new Promise((r) => setTimeout(r, 300))
      return mockGetMigratedList()
    }
    return realInvoke<MigratedItem[]>('get_migrated_list')
  },

  /**
   * 验证链接有效性
   * Tauri command: verify_link
   * Rust 返回 Result<bool, String> (是否为有效链接)
   * 前端期望 VerifyResult 对象
   */
  async verify_link(path: string): Promise<VerifyResult> {
    if (isMockMode) {
      return mockVerifyLink(path)
    }
    const isValid = await realInvoke<boolean>('verify_link', { path })
    return {
      is_valid: isValid,
      target_path: isValid ? path : '',
      link_type: isValid ? 'junction' : null,
      message: isValid ? '链接有效' : '链接无效或路径不存在',
    }
  },

  /**
   * 还原链接 (将数据移回原位置)
   * Tauri command: restore_link
   * Rust 参数: link_path, target_path, name
   * Rust 返回 Result<(), String> (成功为空元组)
   * Rust 通过 app.emit("restore-progress", event) 发送进度
   * 前端期望 MigrationResult 对象
   */
  async restore_link(
    linkPath: string,
    targetPath: string,
    name: string,
    onProgress?: (event: ProgressEvent) => void,
  ): Promise<MigrationResult> {
    if (isMockMode) {
      return mockRestoreLink(linkPath, targetPath, onProgress)
    }
    // Tauri 环境: 监听 "restore-progress" 事件
    let unlisten: (() => void) | null = null
    if (onProgress) {
      unlisten = await realListen('restore-progress', (payload) => onProgress(payload as ProgressEvent))
    }
    try {
      await realInvoke<null>('restore_link', {
        linkPath,
        targetPath,
        name,
      })
      return {
        success: true,
        source_path: linkPath,
        target_path: targetPath,
        message: '还原成功',
        logs: [],
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      return {
        success: false,
        source_path: linkPath,
        target_path: targetPath,
        message: msg,
        logs: [],
      }
    } finally {
      if (unlisten) unlisten()
    }
  },
}

// ─── useBackend composable ────────────────────────────

/**
 * 后端访问 composable
 * 提供统一的 backend 对象和 mock 状态
 */
export function useBackend() {
  return {
    /** 后端接口对象 */
    backend,
    /** 是否处于 mock 模式 */
    isMockMode,
  }
}
