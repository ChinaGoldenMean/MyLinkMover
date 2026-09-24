/**
 * migrate store 单元测试
 * @author litiewang
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useMigrateStore } from '@/stores/migrate'
import type { MigrationTask, ProgressEvent, MigratedItem, LogEntry } from '@/types'

// ─── 测试数据 ──────────────────────────────────────────

function makeTask(overrides: Partial<MigrationTask> = {}): MigrationTask {
  return {
    id: 'task-1',
    scan_result_id: 'item-1',
    source_path: 'C:\\Users\\user\\Docker',
    target_path: 'D:\\LinkMover\\Docker',
    size_bytes: 10 * 1024 * 1024 * 1024,
    status: 'queued',
    progress: 0,
    copied_bytes: 0,
    speed_bytes_per_sec: 0,
    started_at: new Date().toISOString(),
    completed_at: null,
    logs: [],
    ...overrides,
  }
}

const mockMigratedItems: MigratedItem[] = [
  {
    id: 'migrated-1',
    name: 'Docker Desktop',
    source_path: 'C:\\Users\\user\\Docker',
    target_path: 'D:\\LinkMover\\Docker',
    size_bytes: 10 * 1024 * 1024 * 1024,
    link_type: 'junction',
    migrated_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'migrated-2',
    name: 'pip 缓存',
    source_path: 'C:\\Users\\user\\pip',
    target_path: 'D:\\LinkMover\\pip',
    size_bytes: 5 * 1024 * 1024 * 1024,
    link_type: 'symlink',
    migrated_at: '2026-01-02T00:00:00.000Z',
  },
]

// ─── 测试用例 ──────────────────────────────────────────

describe('useMigrateStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  describe('State', () => {
    it('初始状态应为空', () => {
      const store = useMigrateStore()
      expect(store.tasks).toEqual([])
      expect(store.migrating).toBe(false)
      expect(store.logs).toEqual([])
      expect(store.migratedItems).toEqual([])
    })
  })

  describe('Getters', () => {
    it('activeTask 应返回正在执行的任务', () => {
      const store = useMigrateStore()
      store.setTasks([
        makeTask({ id: 'task-1', status: 'copying' }),
        makeTask({ id: 'task-2', status: 'queued' }),
      ])
      expect(store.activeTask).toBeDefined()
      expect(store.activeTask?.id).toBe('task-1')
    })

    it('queuedTasks 应返回排队中的任务', () => {
      const store = useMigrateStore()
      store.setTasks([
        makeTask({ id: 'task-1', status: 'queued' }),
        makeTask({ id: 'task-2', status: 'copying' }),
        makeTask({ id: 'task-3', status: 'queued' }),
      ])
      expect(store.queuedTasks).toHaveLength(2)
    })

    it('doneTasks 应返回已完成的任务', () => {
      const store = useMigrateStore()
      store.setTasks([
        makeTask({ id: 'task-1', status: 'done' }),
        makeTask({ id: 'task-2', status: 'failed' }),
        makeTask({ id: 'task-3', status: 'done' }),
      ])
      expect(store.doneTasks).toHaveLength(2)
    })

    it('failedTasks 应返回失败的任务', () => {
      const store = useMigrateStore()
      store.setTasks([
        makeTask({ id: 'task-1', status: 'done' }),
        makeTask({ id: 'task-2', status: 'failed' }),
      ])
      expect(store.failedTasks).toHaveLength(1)
      expect(store.failedTasks[0].id).toBe('task-2')
    })

    it('totalProgress 应计算总进度百分比', () => {
      const store = useMigrateStore()
      store.setTasks([
        makeTask({ id: 'task-1', progress: 50 }),
        makeTask({ id: 'task-2', progress: 100 }),
      ])
      expect(store.totalProgress).toBe(75)
    })

    it('totalProgress 无任务时应为 0', () => {
      const store = useMigrateStore()
      expect(store.totalProgress).toBe(0)
    })

    it('completedCount 应返回已完成+失败的任务数', () => {
      const store = useMigrateStore()
      store.setTasks([
        makeTask({ id: 'task-1', status: 'done' }),
        makeTask({ id: 'task-2', status: 'failed' }),
        makeTask({ id: 'task-3', status: 'copying' }),
      ])
      expect(store.completedCount).toBe(2)
    })

    it('totalSpeed 应计算正在拷贝任务的总速度', () => {
      const store = useMigrateStore()
      store.setTasks([
        makeTask({ id: 'task-1', status: 'copying', speed_bytes_per_sec: 1024 * 1024 }),
        makeTask({ id: 'task-2', status: 'copying', speed_bytes_per_sec: 2 * 1024 * 1024 }),
        makeTask({ id: 'task-3', status: 'queued', speed_bytes_per_sec: 0 }),
      ])
      expect(store.totalSpeed).toBe(3 * 1024 * 1024)
    })

    it('hasActiveTask 应反映是否有正在执行的任务', () => {
      const store = useMigrateStore()
      expect(store.hasActiveTask).toBe(false)
      store.setTasks([makeTask({ status: 'copying' })])
      expect(store.hasActiveTask).toBe(true)
    })
  })

  describe('Actions', () => {
    it('setTasks 应设置任务列表', () => {
      const store = useMigrateStore()
      const tasks = [makeTask({ id: 'task-1' }), makeTask({ id: 'task-2' })]
      store.setTasks(tasks)
      expect(store.tasks).toHaveLength(2)
    })

    it('addTask 应添加任务到列表', () => {
      const store = useMigrateStore()
      store.addTask(makeTask({ id: 'task-1' }))
      store.addTask(makeTask({ id: 'task-2' }))
      expect(store.tasks).toHaveLength(2)
    })

    it('startMigration 应设置 migrating 为 true', () => {
      const store = useMigrateStore()
      store.startMigration()
      expect(store.migrating).toBe(true)
    })

    it('stopMigration 应设置 migrating 为 false 并将排队任务标记为失败', () => {
      const store = useMigrateStore()
      store.setTasks([
        makeTask({ id: 'task-1', status: 'queued' }),
        makeTask({ id: 'task-2', status: 'copying' }),
      ])
      store.startMigration()
      store.stopMigration()
      expect(store.migrating).toBe(false)
      const queuedTask = store.tasks.find((t) => t.id === 'task-1')
      expect(queuedTask?.status).toBe('failed')
      expect(queuedTask?.completed_at).not.toBeNull()
    })

    it('handleProgressEvent 应更新任务状态和进度', () => {
      const store = useMigrateStore()
      store.setTasks([makeTask({ id: 'task-1', status: 'queued', progress: 0 })])
      const event: ProgressEvent = {
        task_id: 'task-1',
        name: 'Docker Desktop',
        status: 'copying',
        progress: 50,
        copied_bytes: 5 * 1024 * 1024 * 1024,
        total_bytes: 10 * 1024 * 1024 * 1024,
        speed_bytes_per_sec: 100 * 1024 * 1024,
        current_file: 'data.vhd',
        log: null,
      }
      store.handleProgressEvent(event)
      const task = store.tasks.find((t) => t.id === 'task-1')
      expect(task?.status).toBe('copying')
      expect(task?.progress).toBe(50)
      expect(task?.copied_bytes).toBe(5 * 1024 * 1024 * 1024)
      expect(task?.speed_bytes_per_sec).toBe(100 * 1024 * 1024)
    })

    it('handleProgressEvent 在任务完成时应设置 completed_at', () => {
      const store = useMigrateStore()
      store.setTasks([makeTask({ id: 'task-1', status: 'copying', completed_at: null })])
      const event: ProgressEvent = {
        task_id: 'task-1',
        name: 'Docker Desktop',
        status: 'done',
        progress: 100,
        copied_bytes: 10 * 1024 * 1024 * 1024,
        total_bytes: 10 * 1024 * 1024 * 1024,
        speed_bytes_per_sec: 0,
        current_file: null,
        log: null,
      }
      store.handleProgressEvent(event)
      const task = store.tasks.find((t) => t.id === 'task-1')
      expect(task?.completed_at).not.toBeNull()
    })

    it('handleProgressEvent 应追加日志到全局日志和任务日志', () => {
      const store = useMigrateStore()
      store.setTasks([makeTask({ id: 'task-1' })])
      const logEntry: LogEntry = {
        timestamp: new Date().toISOString(),
        level: 'info',
        message: '开始拷贝',
      }
      const event: ProgressEvent = {
        task_id: 'task-1',
        name: 'Docker Desktop',
        status: 'copying',
        progress: 10,
        copied_bytes: 1 * 1024 * 1024 * 1024,
        total_bytes: 10 * 1024 * 1024 * 1024,
        speed_bytes_per_sec: 50 * 1024 * 1024,
        current_file: 'file.txt',
        log: logEntry,
      }
      store.handleProgressEvent(event)
      expect(store.logs).toHaveLength(1)
      expect(store.logs[0].message).toBe('开始拷贝')
      const task = store.tasks.find((t) => t.id === 'task-1')
      expect(task?.logs).toHaveLength(1)
    })

    it('addLog 应添加日志条目', () => {
      const store = useMigrateStore()
      store.addLog({ timestamp: new Date().toISOString(), level: 'warn', message: '警告' })
      expect(store.logs).toHaveLength(1)
      expect(store.logs[0].level).toBe('warn')
    })

    it('updateTaskStatus 应更新任务状态', () => {
      const store = useMigrateStore()
      store.setTasks([makeTask({ id: 'task-1', status: 'queued' })])
      store.updateTaskStatus('task-1', 'copying')
      expect(store.tasks[0].status).toBe('copying')
    })

    it('updateTaskStatus 在完成时应设置 progress 为 100', () => {
      const store = useMigrateStore()
      store.setTasks([makeTask({ id: 'task-1', status: 'copying', progress: 50 })])
      store.updateTaskStatus('task-1', 'done')
      expect(store.tasks[0].progress).toBe(100)
      expect(store.tasks[0].completed_at).not.toBeNull()
    })

    it('setMigratedItems 应设置已迁移项列表', () => {
      const store = useMigrateStore()
      store.setMigratedItems(mockMigratedItems)
      expect(store.migratedItems).toHaveLength(2)
    })

    it('addMigratedItem 应在列表头部添加已迁移项', () => {
      const store = useMigrateStore()
      store.setMigratedItems(mockMigratedItems)
      const newItem: MigratedItem = {
        id: 'migrated-3',
        name: '新迁移项',
        source_path: 'C:\\test',
        target_path: 'D:\\test',
        size_bytes: 1024,
        link_type: 'junction',
        migrated_at: new Date().toISOString(),
      }
      store.addMigratedItem(newItem)
      expect(store.migratedItems).toHaveLength(3)
      expect(store.migratedItems[0].id).toBe('migrated-3')
    })

    it('removeMigratedItem 应移除指定已迁移项', () => {
      const store = useMigrateStore()
      store.setMigratedItems(mockMigratedItems)
      store.removeMigratedItem('migrated-1')
      expect(store.migratedItems).toHaveLength(1)
      expect(store.migratedItems.find((i) => i.id === 'migrated-1')).toBeUndefined()
    })

    it('clearLogs 应清空日志', () => {
      const store = useMigrateStore()
      store.addLog({ timestamp: new Date().toISOString(), level: 'info', message: 'log1' })
      store.addLog({ timestamp: new Date().toISOString(), level: 'info', message: 'log2' })
      store.clearLogs()
      expect(store.logs).toHaveLength(0)
    })

    it('clearTasks 应清空任务列表', () => {
      const store = useMigrateStore()
      store.setTasks([makeTask({ id: 'task-1' }), makeTask({ id: 'task-2' })])
      store.clearTasks()
      expect(store.tasks).toHaveLength(0)
    })

    it('reset 应清空任务、日志和迁移状态', () => {
      const store = useMigrateStore()
      store.setTasks([makeTask({ id: 'task-1' })])
      store.startMigration()
      store.addLog({ timestamp: new Date().toISOString(), level: 'info', message: 'log' })
      store.reset()
      expect(store.tasks).toHaveLength(0)
      expect(store.migrating).toBe(false)
      expect(store.logs).toHaveLength(0)
    })
  })
})
