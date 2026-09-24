/**
 * Pinia store: 迁移任务
 * 管理迁移任务列表、进度、日志
 * @author litiewang
 */
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type {
  MigrationTask,
  ProgressEvent,
  LogEntry,
  MigrationStatus,
  MigratedItem,
} from '@/types'

export const useMigrateStore = defineStore('migrate', () => {
  // ─── State ──────────────────────────────────────────

  /** 迁移任务列表 */
  const tasks = ref<MigrationTask[]>([])

  /** 是否正在迁移 */
  const migrating = ref(false)

  /** 全局日志 (所有任务的日志汇总) */
  const logs = ref<LogEntry[]>([])

  /** 已迁移项列表 (从本地存储或后端加载) */
  const migratedItems = ref<MigratedItem[]>([])

  // ─── Getters ────────────────────────────────────────

  /** 当前正在执行的任务 */
  const activeTask = computed(() =>
    tasks.value.find((t) => t.status === 'copying' || t.status === 'verifying' || t.status === 'linking'),
  )

  /** 排队中的任务 */
  const queuedTasks = computed(() => tasks.value.filter((t) => t.status === 'queued'))

  /** 已完成的任务 */
  const doneTasks = computed(() => tasks.value.filter((t) => t.status === 'done'))

  /** 失败的任务 */
  const failedTasks = computed(() => tasks.value.filter((t) => t.status === 'failed'))

  /** 总进度百分比 (0-100) */
  const totalProgress = computed(() => {
    if (tasks.value.length === 0) return 0
    const sum = tasks.value.reduce((acc, t) => acc + t.progress, 0)
    return sum / tasks.value.length
  })

  /** 完成任务数 / 总任务数 */
  const completedCount = computed(() => doneTasks.value.length + failedTasks.value.length)

  /** 总拷贝速度 (bytes/s) */
  const totalSpeed = computed(() => {
    return tasks.value
      .filter((t) => t.status === 'copying')
      .reduce((sum, t) => sum + t.speed_bytes_per_sec, 0)
  })

  /** 是否有任务正在进行 */
  const hasActiveTask = computed(() => activeTask.value !== undefined)

  // ─── Actions ────────────────────────────────────────

  /** 设置迁移任务列表 */
  function setTasks(items: MigrationTask[]): void {
    tasks.value = items
  }

  /** 添加迁移任务 */
  function addTask(task: MigrationTask): void {
    tasks.value.push(task)
  }

  /** 开始迁移 */
  function startMigration(): void {
    migrating.value = true
  }

  /** 停止迁移（用户主动停止） */
  function stopMigration(): void {
    migrating.value = false
    // 将所有排队中的任务标记为失败
    for (const task of tasks.value) {
      if (task.status === 'queued') {
        task.status = 'failed'
        task.completed_at = new Date().toISOString()
      }
    }
  }

  /** 完成迁移（正常结束，不标记 queued 任务为失败） */
  function completeMigration(): void {
    migrating.value = false
  }

  /** 处理进度事件 (来自 Tauri event) */
  function handleProgressEvent(event: ProgressEvent): void {
    const task = tasks.value.find((t) => t.id === event.task_id)
    if (task) {
      task.status = event.status
      task.progress = event.progress
      task.copied_bytes = event.copied_bytes
      task.speed_bytes_per_sec = event.speed_bytes_per_sec
      if (event.status === 'done' || event.status === 'failed' || event.status === 'rolled-back') {
        task.completed_at = new Date().toISOString()
      }
    }
    // 追加日志
    if (event.log) {
      logs.value.push(event.log)
      if (task) {
        task.logs.push(event.log)
      }
    }
  }

  /** 添加日志条目 */
  function addLog(entry: LogEntry): void {
    logs.value.push(entry)
  }

  /** 更新任务状态 */
  function updateTaskStatus(taskId: string, status: MigrationStatus): void {
    const task = tasks.value.find((t) => t.id === taskId)
    if (task) {
      task.status = status
      if (status === 'done' || status === 'failed' || status === 'rolled-back') {
        task.completed_at = new Date().toISOString()
        task.progress = status === 'done' ? 100 : task.progress
      }
    }
  }

  /** 设置已迁移项列表 */
  function setMigratedItems(items: MigratedItem[]): void {
    migratedItems.value = [...items]
  }

  /** 添加已迁移项 */
  function addMigratedItem(item: MigratedItem): void {
    migratedItems.value.unshift(item)
  }

  /** 移除已迁移项 (还原后) */
  function removeMigratedItem(id: string): void {
    migratedItems.value = migratedItems.value.filter((i) => i.id !== id)
  }

  /** 清空日志 */
  function clearLogs(): void {
    logs.value = []
  }

  /** 清空任务列表 */
  function clearTasks(): void {
    tasks.value = []
  }

  /** 重置 store */
  function reset(): void {
    tasks.value = []
    migrating.value = false
    logs.value = []
  }

  return {
    // state
    tasks,
    migrating,
    logs,
    migratedItems,
    // getters
    activeTask,
    queuedTasks,
    doneTasks,
    failedTasks,
    totalProgress,
    completedCount,
    totalSpeed,
    hasActiveTask,
    // actions
    setTasks,
    addTask,
    startMigration,
    stopMigration,
    completeMigration,
    handleProgressEvent,
    addLog,
    updateTaskStatus,
    setMigratedItems,
    addMigratedItem,
    removeMigratedItem,
    clearLogs,
    clearTasks,
    reset,
  }
})
