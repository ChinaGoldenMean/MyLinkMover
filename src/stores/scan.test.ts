/**
 * scan store 单元测试
 * @author litiewang
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useScanStore } from '@/stores/scan'
import type { ScanResult, DiskInfo } from '@/types'

// ─── 测试数据 ──────────────────────────────────────────

const mockResults: ScanResult[] = [
  {
    id: 'item-1',
    name: 'Docker Desktop',
    icon: '🐳',
    category: '开发工具',
    source_path: 'C:\\Users\\user\\Docker',
    size_bytes: 10 * 1024 * 1024 * 1024,
    size_formatted: '10.0 GB',
    status: 'pending',
    is_link: false,
    link_target: null,
    rule_id: 'docker',
    need_stop_processes: ['Docker Desktop'],
    safe_to_move: true,
  },
  {
    id: 'item-2',
    name: 'pip 缓存',
    icon: '🐍',
    category: '开发工具',
    source_path: 'C:\\Users\\user\\pip',
    size_bytes: 5 * 1024 * 1024 * 1024,
    size_formatted: '5.0 GB',
    status: 'pending',
    is_link: false,
    link_target: null,
    rule_id: 'pip',
    need_stop_processes: [],
    safe_to_move: true,
  },
  {
    id: 'item-3',
    name: '已迁移项',
    icon: '✅',
    category: '其他',
    source_path: 'C:\\Users\\user\\moved',
    size_bytes: 2 * 1024 * 1024 * 1024,
    size_formatted: '2.0 GB',
    status: 'migrated',
    is_link: true,
    link_target: 'D:\\LinkMover\\moved',
    rule_id: null,
    need_stop_processes: [],
    safe_to_move: true,
  },
  {
    id: 'item-4',
    name: '被占用项',
    icon: '🔒',
    category: '其他',
    source_path: 'C:\\Users\\user\\locked',
    size_bytes: 1 * 1024 * 1024 * 1024,
    size_formatted: '1.0 GB',
    status: 'occupied',
    is_link: false,
    link_target: null,
    rule_id: null,
    need_stop_processes: ['SomeProcess'],
    safe_to_move: false,
  },
  {
    id: 'item-5',
    name: '不兼容项',
    icon: '⚠️',
    category: '其他',
    source_path: 'C:\\Users\\user\\incompat',
    size_bytes: 500 * 1024 * 1024,
    size_formatted: '500 MB',
    status: 'incompatible',
    is_link: false,
    link_target: null,
    rule_id: null,
    need_stop_processes: [],
    safe_to_move: false,
  },
]

const mockDisks: DiskInfo[] = [
  {
    drive_letter: 'C:',
    label: '系统盘',
    total_bytes: 500 * 1024 * 1024 * 1024,
    used_bytes: 300 * 1024 * 1024 * 1024,
    free_bytes: 200 * 1024 * 1024 * 1024,
    is_system: true,
    disk_type: 'SSD',
  },
  {
    drive_letter: 'D:',
    label: '数据盘',
    total_bytes: 1000 * 1024 * 1024 * 1024,
    used_bytes: 400 * 1024 * 1024 * 1024,
    free_bytes: 600 * 1024 * 1024 * 1024,
    is_system: false,
    disk_type: 'HDD',
  },
  {
    drive_letter: 'E:',
    label: '扩展盘',
    total_bytes: 2000 * 1024 * 1024 * 1024,
    used_bytes: 100 * 1024 * 1024 * 1024,
    free_bytes: 1900 * 1024 * 1024 * 1024,
    is_system: false,
    disk_type: 'SSD',
  },
]

// ─── 测试用例 ──────────────────────────────────────────

describe('useScanStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  describe('State', () => {
    it('初始状态应为空', () => {
      const store = useScanStore()
      expect(store.results).toEqual([])
      expect(store.scanning).toBe(false)
      expect(store.scanProgress).toEqual({ current: 0, total: 0 })
      expect(store.selectedIds.size).toBe(0)
      expect(store.disks).toEqual([])
      expect(store.error).toBeNull()
    })
  })

  describe('Getters', () => {
    it('migratableItems 应只包含 pending 且 safe_to_move 的项', () => {
      const store = useScanStore()
      store.setResults(mockResults)
      expect(store.migratableItems).toHaveLength(2)
      expect(store.migratableItems.every((r) => r.status === 'pending' && r.safe_to_move)).toBe(true)
    })

    it('migratedItems 应只包含 migrated 状态的项', () => {
      const store = useScanStore()
      store.setResults(mockResults)
      expect(store.migratedItems).toHaveLength(1)
      expect(store.migratedItems[0].id).toBe('item-3')
    })

    it('occupiedItems 应只包含 occupied 状态的项', () => {
      const store = useScanStore()
      store.setResults(mockResults)
      expect(store.occupiedItems).toHaveLength(1)
      expect(store.occupiedItems[0].id).toBe('item-4')
    })

    it('incompatibleItems 应只包含 incompatible 状态的项', () => {
      const store = useScanStore()
      store.setResults(mockResults)
      expect(store.incompatibleItems).toHaveLength(1)
      expect(store.incompatibleItems[0].id).toBe('item-5')
    })

    it('selectedResults 应返回勾选的扫描结果', () => {
      const store = useScanStore()
      store.setResults(mockResults)
      store.toggleSelect('item-1')
      store.toggleSelect('item-2')
      expect(store.selectedResults).toHaveLength(2)
      expect(store.selectedResults.map((r) => r.id)).toEqual(['item-1', 'item-2'])
    })

    it('selectedTotalBytes 应计算勾选项总大小', () => {
      const store = useScanStore()
      store.setResults(mockResults)
      store.toggleSelect('item-1')
      store.toggleSelect('item-2')
      const expected = 10 * 1024 * 1024 * 1024 + 5 * 1024 * 1024 * 1024
      expect(store.selectedTotalBytes).toBe(expected)
    })

    it('selectedCount 应返回勾选项数量', () => {
      const store = useScanStore()
      store.setResults(mockResults)
      store.toggleSelect('item-1')
      store.toggleSelect('item-3')
      expect(store.selectedCount).toBe(2)
    })

    it('migratableTotalBytes 应计算可迁移项总大小', () => {
      const store = useScanStore()
      store.setResults(mockResults)
      const expected = 10 * 1024 * 1024 * 1024 + 5 * 1024 * 1024 * 1024
      expect(store.migratableTotalBytes).toBe(expected)
    })

    it('systemDisk 应返回系统盘信息', () => {
      const store = useScanStore()
      store.setDisks(mockDisks)
      expect(store.systemDisk).not.toBeNull()
      expect(store.systemDisk?.drive_letter).toBe('C:')
    })

    it('targetDisks 应返回非系统盘列表', () => {
      const store = useScanStore()
      store.setDisks(mockDisks)
      expect(store.targetDisks).toHaveLength(2)
      expect(store.targetDisks.every((d) => !d.is_system)).toBe(true)
    })
  })

  describe('Actions', () => {
    it('setResults 应设置扫描结果', () => {
      const store = useScanStore()
      store.setResults(mockResults)
      expect(store.results).toHaveLength(5)
    })

    it('setDisks 应设置磁盘信息', () => {
      const store = useScanStore()
      store.setDisks(mockDisks)
      expect(store.disks).toHaveLength(3)
    })

    it('startScan 应初始化扫描状态', () => {
      const store = useScanStore()
      store.startScan(10)
      expect(store.scanning).toBe(true)
      expect(store.scanProgress).toEqual({ current: 0, total: 10 })
      expect(store.error).toBeNull()
      expect(store.selectedIds.size).toBe(0)
    })

    it('updateScanProgress 应更新扫描进度', () => {
      const store = useScanStore()
      store.startScan(10)
      store.updateScanProgress(5)
      expect(store.scanProgress.current).toBe(5)
    })

    it('finishScan 应完成扫描状态', () => {
      const store = useScanStore()
      store.startScan(10)
      store.finishScan()
      expect(store.scanning).toBe(false)
      expect(store.scanProgress.current).toBe(10)
    })

    it('setError 应设置错误并停止扫描', () => {
      const store = useScanStore()
      store.startScan(10)
      store.setError('扫描失败')
      expect(store.scanning).toBe(false)
      expect(store.error).toBe('扫描失败')
    })

    it('toggleSelect 应切换勾选状态', () => {
      const store = useScanStore()
      store.setResults(mockResults)
      store.toggleSelect('item-1')
      expect(store.selectedIds.has('item-1')).toBe(true)
      store.toggleSelect('item-1')
      expect(store.selectedIds.has('item-1')).toBe(false)
    })

    it('selectAll 应全选可迁移项', () => {
      const store = useScanStore()
      store.setResults(mockResults)
      store.selectAll()
      expect(store.selectedIds.size).toBe(2)
      expect(store.selectedIds.has('item-1')).toBe(true)
      expect(store.selectedIds.has('item-2')).toBe(true)
    })

    it('invertSelection 应反选可迁移项', () => {
      const store = useScanStore()
      store.setResults(mockResults)
      store.toggleSelect('item-1')
      store.invertSelection()
      expect(store.selectedIds.has('item-1')).toBe(false)
      expect(store.selectedIds.has('item-2')).toBe(true)
    })

    it('clearSelection 应清空勾选', () => {
      const store = useScanStore()
      store.setResults(mockResults)
      store.selectAll()
      store.clearSelection()
      expect(store.selectedIds.size).toBe(0)
    })

    it('updateItemStatus 应更新单个项的状态', () => {
      const store = useScanStore()
      store.setResults(mockResults)
      store.updateItemStatus('item-1', 'migrated')
      const item = store.results.find((r) => r.id === 'item-1')
      expect(item?.status).toBe('migrated')
    })

    it('reset 应清空所有状态', () => {
      const store = useScanStore()
      store.setResults(mockResults)
      store.setDisks(mockDisks)
      store.startScan(10)
      store.toggleSelect('item-1')
      store.setError('some error')
      store.reset()
      expect(store.results).toEqual([])
      expect(store.scanning).toBe(false)
      expect(store.scanProgress).toEqual({ current: 0, total: 0 })
      expect(store.selectedIds.size).toBe(0)
      expect(store.disks).toEqual([])
      expect(store.error).toBeNull()
    })
  })
})
