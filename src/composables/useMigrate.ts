/**
 * 迁移 composable — 封装批量迁移的异步逻辑
 * 调用 backend.migrate_directory_batch，监听进度事件
 * 管理迁移状态和进度
 * @author litiewang
 */
import { ref, computed } from 'vue'
import { backend, isMockMode } from '@/mock'
import { useMigrateStore } from '@/stores/migrate'
import { useScanStore } from '@/stores/scan'
import type {
  ProgressEvent,
  MigrationResult,
  BatchMigrationItem,
  MigratedItem,
  VerifyResult,
} from '@/types'

/**
 * 迁移 composable
 * 提供批量迁移、进度监听、还原等功能
 */
export function useMigrate() {
  const migrateStore = useMigrateStore()
  const scanStore = useScanStore()

  /** 是否正在迁移 */
  const migrating = computed(() => migrateStore.migrating)

  /** 全局进度百分比 */
  const totalProgress = computed(() => migrateStore.totalProgress)

  /** 当前活跃任务 */
  const activeTask = computed(() => migrateStore.activeTask)

  /** 已完成任务数 */
  const completedCount = computed(() => migrateStore.completedCount)

  /** 总任务数 */
  const totalCount = computed(() => migrateStore.tasks.length)

  /** 日志列表 */
  const logs = computed(() => migrateStore.logs)

  /** 错误信息 */
  const error = ref<string | null>(null)

  /** 当前进度事件 (最新一条) */
  const currentProgress = ref<ProgressEvent | null>(null)

  /**
   * 执行批量迁移
   * @param items 要迁移的项目列表
   * @param targetDrive 目标盘符 (如 "D:")
   */
  async function migrateBatch(
    items: BatchMigrationItem[],
    targetDrive: string,
  ): Promise<MigrationResult[]> {
    if (items.length === 0) {
      return []
    }

    error.value = null
    migrateStore.clearTasks()
    migrateStore.clearLogs()
    migrateStore.startMigration()

    // 初始化任务列表
    for (const item of items) {
      // 从 source_path 提取末尾目录名作为目标文件夹名（纯英文）
      const folderName = item.source_path.split(/[\\/]/).pop() || item.name
      migrateStore.addTask({
        id: `task-${item.id}`,
        scan_result_id: item.id,
        source_path: item.source_path,
        target_path: `${targetDrive}\\LinkMover\\${folderName}`,
        size_bytes: item.size_bytes,
        status: 'queued',
        progress: 0,
        copied_bytes: 0,
        speed_bytes_per_sec: 0,
        started_at: new Date().toISOString(),
        completed_at: null,
        logs: [],
      })
    }

    try {
      const results = await backend.migrate_directory_batch(
        items,
        targetDrive,
        (event: ProgressEvent) => {
          currentProgress.value = event
          migrateStore.handleProgressEvent(event)
        },
      )

      // 更新扫描结果中已迁移项的状态
      for (const item of items) {
        scanStore.updateItemStatus(item.id, 'migrated')
      }

      return results
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      error.value = msg
      migrateStore.addLog({
        timestamp: new Date().toISOString(),
        level: 'error',
        message: msg,
      })
      throw e
    } finally {
      // 正常完成：只标记迁移结束，不误杀 queued 任务
      migrateStore.completeMigration()
    }
  }

  /**
   * 停止迁移
   */
  function stopMigration(): void {
    migrateStore.stopMigration()
  }

  /**
   * 加载已迁移项列表
   */
  async function loadMigratedList(): Promise<MigratedItem[]> {
    try {
      const items = await backend.get_migrated_list()
      migrateStore.setMigratedItems(items)
      return items
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      error.value = msg
      return []
    }
  }

  /**
   * 还原链接
   * @param item 已迁移项
   */
  async function restoreLink(
    item: MigratedItem,
  ): Promise<MigrationResult | null> {
    error.value = null

    try {
      const result = await backend.restore_link(
        item.source_path,
        item.target_path,
        item.name,
        (event: ProgressEvent) => {
          currentProgress.value = event
        },
      )

      if (result.success) {
        migrateStore.removeMigratedItem(item.id)
        // 更新扫描结果状态
        scanStore.updateItemStatus(item.id, 'pending')
      }

      return result
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      error.value = msg
      return null
    }
  }

  /**
   * 验证链接
   */
  async function verifyLink(path: string): Promise<VerifyResult | null> {
    try {
      return await backend.verify_link(path)
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      error.value = msg
      return null
    }
  }

  /**
   * 检查进程占用
   */
  async function checkProcesses(paths: string[]): Promise<boolean> {
    try {
      const processes = await backend.check_processes(paths)
      return processes.length === 0
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      error.value = msg
      return false
    }
  }

  /**
   * 重置迁移状态
   */
  function reset(): void {
    migrateStore.reset()
    currentProgress.value = null
    error.value = null
  }

  return {
    // state
    migrating,
    totalProgress,
    activeTask,
    completedCount,
    totalCount,
    logs,
    error,
    currentProgress,
    // methods
    migrateBatch,
    stopMigration,
    loadMigratedList,
    restoreLink,
    verifyLink,
    checkProcesses,
    reset,
    // mock 状态
    isMockMode,
  }
}
