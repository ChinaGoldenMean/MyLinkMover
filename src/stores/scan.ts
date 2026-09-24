/**
 * Pinia store: 扫描结果
 * 管理扫描结果列表、加载状态、勾选项
 * @author litiewang
 */
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { ScanResult, DiskInfo } from '@/types'

export const useScanStore = defineStore('scan', () => {
  // ─── State ──────────────────────────────────────────

  /** 扫描结果列表 */
  const results = ref<ScanResult[]>([])

  /** 是否正在扫描 */
  const scanning = ref(false)

  /** 扫描进度 (已完成规则数 / 总规则数) */
  const scanProgress = ref<{ current: number; total: number }>({ current: 0, total: 0 })

  /** 勾选项 ID 集合 */
  const selectedIds = ref<Set<string>>(new Set())

  /** 磁盘信息列表 */
  const disks = ref<DiskInfo[]>([])

  /** 扫描错误信息 */
  const error = ref<string | null>(null)

  // ─── Getters ────────────────────────────────────────

  /** 可迁移项 (status === pending 且 safe_to_move) */
  const migratableItems = computed(() =>
    results.value.filter((r) => r.status === 'pending' && r.safe_to_move),
  )

  /** 已迁移项 (status === migrated) */
  const migratedItems = computed(() =>
    results.value.filter((r) => r.status === 'migrated'),
  )

  /** 被占用项 (status === occupied) */
  const occupiedItems = computed(() =>
    results.value.filter((r) => r.status === 'occupied'),
  )

  /** 不兼容项 (status === incompatible) */
  const incompatibleItems = computed(() =>
    results.value.filter((r) => r.status === 'incompatible'),
  )

  /** 勾选的扫描结果列表 */
  const selectedResults = computed(() =>
    results.value.filter((r) => selectedIds.value.has(r.id)),
  )

  /** 勾选项总大小 (bytes) */
  const selectedTotalBytes = computed(() =>
    selectedResults.value.reduce((sum, r) => sum + r.size_bytes, 0),
  )

  /** 勾选项数量 */
  const selectedCount = computed(() => selectedIds.value.size)

  /** 可迁移项总大小 (bytes) */
  const migratableTotalBytes = computed(() =>
    migratableItems.value.reduce((sum, r) => sum + r.size_bytes, 0),
  )

  /** 系统盘信息 */
  const systemDisk = computed(() => disks.value.find((d) => d.is_system) ?? null)

  /** 非系统盘列表 (可作为迁移目标) */
  const targetDisks = computed(() => disks.value.filter((d) => !d.is_system))

  // ─── Actions ────────────────────────────────────────

  /** 设置扫描结果 */
  function setResults(items: ScanResult[]): void {
    results.value = items
  }

  /** 设置磁盘信息 */
  function setDisks(items: DiskInfo[]): void {
    disks.value = items
  }

  /** 开始扫描 */
  function startScan(total: number): void {
    scanning.value = true
    scanProgress.value = { current: 0, total }
    error.value = null
    selectedIds.value.clear()
  }

  /** 更新扫描进度 */
  function updateScanProgress(current: number): void {
    scanProgress.value.current = current
  }

  /** 扫描完成 */
  function finishScan(): void {
    scanning.value = false
    scanProgress.value = { current: scanProgress.value.total, total: scanProgress.value.total }
  }

  /** 扫描出错 */
  function setError(msg: string): void {
    scanning.value = false
    error.value = msg
  }

  /** 勾选/取消勾选单个项 */
  function toggleSelect(id: string): void {
    if (selectedIds.value.has(id)) {
      selectedIds.value.delete(id)
    } else {
      selectedIds.value.add(id)
    }
    // 触发响应式
    selectedIds.value = new Set(selectedIds.value)
  }

  /** 全选可迁移项 */
  function selectAll(): void {
    selectedIds.value = new Set(migratableItems.value.map((r) => r.id))
  }

  /** 反选 */
  function invertSelection(): void {
    const newSet = new Set<string>()
    for (const item of migratableItems.value) {
      if (!selectedIds.value.has(item.id)) {
        newSet.add(item.id)
      }
    }
    selectedIds.value = newSet
  }

  /** 清空勾选 */
  function clearSelection(): void {
    selectedIds.value = new Set()
  }

  /** 更新单个扫描结果状态 */
  function updateItemStatus(id: string, status: ScanResult['status']): void {
    const item = results.value.find((r) => r.id === id)
    if (item) {
      item.status = status
    }
  }

  /** 重置 store */
  function reset(): void {
    results.value = []
    scanning.value = false
    scanProgress.value = { current: 0, total: 0 }
    selectedIds.value = new Set()
    disks.value = []
    error.value = null
  }

  return {
    // state
    results,
    scanning,
    scanProgress,
    selectedIds,
    disks,
    error,
    // getters
    migratableItems,
    migratedItems,
    occupiedItems,
    incompatibleItems,
    selectedResults,
    selectedTotalBytes,
    selectedCount,
    migratableTotalBytes,
    systemDisk,
    targetDisks,
    // actions
    setResults,
    setDisks,
    startScan,
    updateScanProgress,
    finishScan,
    setError,
    toggleSelect,
    selectAll,
    invertSelection,
    clearSelection,
    updateItemStatus,
    reset,
  }
})
