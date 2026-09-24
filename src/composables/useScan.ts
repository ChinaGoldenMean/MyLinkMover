/**
 * 扫描 composable — 封装扫描目录的异步逻辑
 * 调用 backend.scan_directories，管理 loading 状态和结果列表
 * @author litiewang
 */
import { ref, computed } from 'vue'
import { backend, isMockMode } from '@/mock'
import { useScanStore } from '@/stores/scan'
import type { ScanResult, DiskInfo } from '@/types'

/**
 * 扫描 composable
 * 提供扫描目录、获取磁盘信息、重新扫描等功能
 */
export function useScan() {
  const scanStore = useScanStore()

  /** 是否正在加载 (扫描 + 磁盘信息) */
  const loading = ref(false)

  /** 错误信息 */
  const error = ref<string | null>(null)

  /** 扫描结果列表 (来自 store 的响应式引用) */
  const results = computed(() => scanStore.results)

  /** 磁盘信息列表 */
  const disks = computed(() => scanStore.disks)

  /** 是否正在扫描 */
  const scanning = computed(() => scanStore.scanning)

  /**
   * 执行扫描
   * 同时获取磁盘信息和扫描结果
   */
  async function scan(): Promise<void> {
    loading.value = true
    error.value = null
    scanStore.startScan(0)

    try {
      // 并行获取磁盘信息和扫描结果
      const [diskInfo, scanResults] = await Promise.all([
        backend.get_disk_info(),
        backend.scan_directories(),
      ])

      scanStore.setDisks(diskInfo)
      scanStore.setResults(scanResults)
      scanStore.updateScanProgress(scanResults.length)
      scanStore.finishScan()
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      error.value = msg
      scanStore.setError(msg)
    } finally {
      loading.value = false
    }
  }

  /**
   * 重新扫描 (等同于 scan)
   */
  async function rescan(): Promise<void> {
    scanStore.reset()
    await scan()
  }

  /**
   * 仅刷新磁盘信息
   */
  async function refreshDisks(): Promise<void> {
    try {
      const diskInfo = await backend.get_disk_info()
      scanStore.setDisks(diskInfo)
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      error.value = msg
    }
  }

  return {
    // state
    loading,
    error,
    // computed (from store)
    results,
    disks,
    scanning,
    // methods
    scan,
    rescan,
    refreshDisks,
    // mock 状态
    isMockMode,
  }
}
