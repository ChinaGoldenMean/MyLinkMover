<!--
  DashboardView.vue — 首页仪表盘
  磁盘空间概览卡 + 扫描结果列表 + 顶部工具栏 + 底部固定迁移栏
  对应需求说明书 2.2 节、4.2 节布局图、4.5 节交互细节
  @author litiewang
-->
<script setup lang="ts">
import { ref, computed, onActivated, watch } from 'vue'
import { useScanStore } from '@/stores/scan'
import { useSettingsStore } from '@/stores/settings'
import { useMigrateStore } from '@/stores/migrate'
import { useScan } from '@/composables/useScan'
import { useMigrate } from '@/composables/useMigrate'
import DiskCard from '@/components/DiskCard.vue'
import ScanList from '@/components/ScanList.vue'
import MigrateDialog from '@/components/MigrateDialog.vue'
import ProgressPanel from '@/components/ProgressPanel.vue'
import type { ScanResult, BatchMigrationItem } from '@/types'
import { openDirectory } from '@/utils/openDir'

// 组件名，配合 keep-alive include 使用
defineOptions({ name: 'DashboardView' })

const scanStore = useScanStore()
const settingsStore = useSettingsStore()
const migrateStore = useMigrateStore()
const { scan } = useScan()
const { migrateBatch, migrating, stopMigration } = useMigrate()

// ─── 页面加载时自动扫描 (仅首次) ──────────────────────────
// 使用 keep-alive 缓存组件，onActivated 在每次激活时触发
// 已有扫描结果时不重复扫描，避免切回首页卡住
onActivated(() => {
  // 首次进入或无结果时才自动扫描
  if (scanStore.results.length === 0 && !scanStore.scanning) {
    scan()
  }
})

// ─── 排序与筛选 ──────────────────────────────────────────

type SortKey = 'size_desc' | 'size_asc' | 'name_asc' | 'name_desc'
const sortKey = ref<SortKey>('size_desc')
type FilterKey = 'all' | 'pending' | 'migrated' | 'occupied' | 'incompatible'
const filterKey = ref<FilterKey>('all')

/** 排序后的扫描结果 */
const sortedResults = computed(() => {
  let list = [...scanStore.results]
  // 筛选
  if (filterKey.value !== 'all') {
    list = list.filter((r) => r.status === filterKey.value)
  }
  // 排序
  switch (sortKey.value) {
    case 'size_desc':
      list.sort((a, b) => b.size_bytes - a.size_bytes)
      break
    case 'size_asc':
      list.sort((a, b) => a.size_bytes - b.size_bytes)
      break
    case 'name_asc':
      list.sort((a, b) => a.name.localeCompare(b.name))
      break
    case 'name_desc':
      list.sort((a, b) => b.name.localeCompare(a.name))
      break
  }
  return list
})

/** 筛选选项 */
const filterOptions = computed(() => [
  { key: 'all', label: '全部', count: scanStore.results.length },
  { key: 'pending', label: '可迁移', count: scanStore.migratableItems.length },
  { key: 'migrated', label: '已迁移', count: scanStore.migratedItems.length },
  { key: 'occupied', label: '被占用', count: scanStore.occupiedItems.length },
  { key: 'incompatible', label: '不兼容', count: scanStore.incompatibleItems.length },
])

// ─── 迁移确认弹窗 ──────────────────────────────────────────

const showMigrateDialog = ref(false)

/** 打开迁移确认弹窗 */
function openMigrateDialog(): void {
  if (scanStore.selectedCount === 0) return
  showMigrateDialog.value = true
}

/** 确认迁移 */
async function confirmMigrate(): Promise<void> {
  showMigrateDialog.value = false
  showProgressPanel.value = true

  // 构建 BatchMigrationItem 列表
  const items: BatchMigrationItem[] = scanStore.selectedResults.map((r) => ({
    id: r.id,
    name: r.name,
    source_path: r.source_path,
    size_bytes: r.size_bytes,
    rule_id: r.rule_id,
    need_stop_processes: r.need_stop_processes,
  }))

  try {
    await migrateBatch(items, selectedTargetDrive.value)
  } catch (e) {
    console.error('迁移失败:', e)
  }
}

// ─── 单项迁移 ──────────────────────────────────────────

/** 单项迁移 */
function migrateSingle(item: ScanResult): void {
  scanStore.clearSelection()
  scanStore.toggleSelect(item.id)
  openMigrateDialog()
}

/** 关闭进程后重新扫描 */
function handleProcessesStopped(): void {
  scan()
}

// ─── 进度面板 ──────────────────────────────────────────

const showProgressPanel = ref(false)

/** 迁移完成后自动关闭 ProgressPanel */
watch(migrating, (now, prev) => {
  if (prev && !now && showProgressPanel.value) {
    // 迁移刚完成，延迟 1.5 秒自动关闭，让用户看到"已完成"状态
    setTimeout(() => {
      showProgressPanel.value = false
    }, 1500)
  }
})

// ─── 目标盘选择 ──────────────────────────────────────────

/** 选中的目标盘符 */
const selectedTargetDrive = ref(settingsStore.settings.default_target_drive || '')

/** 目标盘下拉选项 */
const targetDiskOptions = computed(() =>
  scanStore.targetDisks.map((d) => ({
    value: d.drive_letter,
    label: `${d.drive_letter}: ${d.label}`,
  })),
)

/** 自动选择空闲空间最大的非系统盘作为目标盘 */
watch(
  () => scanStore.targetDisks,
  (disks) => {
    // 已有选中盘时保持用户选择
    if (selectedTargetDrive.value) return
    // 磁盘列表为空时跳过
    if (disks.length === 0) return
    // 找到空闲空间最大的盘
    const best = disks.reduce((max, d) => (d.free_bytes > max.free_bytes ? d : max), disks[0])
    selectedTargetDrive.value = best.drive_letter
  },
  { immediate: true },
)

/** 格式化选中总大小 */
const selectedTotalFormatted = computed(() => {
  const bytes = scanStore.selectedTotalBytes
  if (bytes >= 1024 * 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024 / 1024 / 1024).toFixed(2)} TB`
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`
})

/** 系统盘可用空间 < 20GB */
const systemDiskLowSpace = computed(() => {
  const sys = scanStore.systemDisk
  return sys && sys.free_bytes < 20 * 1024 * 1024 * 1024
})

/** 扫描进度文字 */
const scanProgressText = computed(() => {
  if (!scanStore.scanning) return ''
  const { current, total } = scanStore.scanProgress
  if (total > 0) {
    return `正在扫描规则 ${current}/${total}...`
  }
  return '正在扫描文件系统...'
})

/** 选中项列表 (传给 MigrateDialog) */
const selectedItems = computed(() => scanStore.selectedResults)
</script>

<template>
  <div class="animate-fade-in pb-20">
    <!-- ─── 磁盘空间概览卡区域 ─── -->
    <section class="mb-6">
      <h2 class="mb-3 text-sm font-semibold text-lm-text-secondary dark:text-lm-dark-text-secondary">
        磁盘空间概览
      </h2>
      <div class="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        <!-- 系统盘卡片 -->
        <DiskCard
          v-if="scanStore.systemDisk"
          :disk="scanStore.systemDisk"
        />
        <!-- 目标盘列表 -->
        <DiskCard
          v-for="disk in scanStore.targetDisks"
          :key="disk.drive_letter"
          :disk="disk"
        />
        <!-- 无磁盘数据占位 -->
        <div
          v-if="scanStore.disks.length === 0"
          class="lm-card flex items-center justify-center py-8 text-sm text-lm-text-secondary dark:text-lm-dark-text-secondary"
        >
          磁盘信息加载中...
        </div>
      </div>

      <!-- 系统盘空间不足警告 -->
      <div
        v-if="systemDiskLowSpace"
        class="mt-3 flex items-center gap-2 rounded-lg border border-lm-danger/30 bg-lm-danger/5 px-4 py-2.5 text-sm text-lm-danger dark:border-lm-dark-danger/30 dark:bg-lm-dark-danger/5 dark:text-lm-dark-danger"
      >
        <span>⚠️</span>
        <span>系统盘可用空间不足 20GB，建议尽快迁移大文件以释放空间</span>
      </div>
    </section>

    <!-- ─── 扫描结果列表 ─── -->
    <section class="lm-card">
      <!-- 顶部工具栏 -->
      <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2">
          <h2 class="text-lg font-semibold">扫描结果</h2>
          <!-- 扫描中进度 -->
          <span
            v-if="scanStore.scanning"
            class="flex items-center gap-1.5 text-xs text-lm-primary dark:text-lm-dark-primary"
          >
            <span class="inline-block h-2 w-2 animate-pulse rounded-full bg-lm-primary dark:bg-lm-dark-primary" />
            {{ scanProgressText }}
          </span>
          <!-- 扫描错误 -->
          <span
            v-if="scanStore.error"
            class="text-xs text-lm-danger dark:text-lm-dark-danger"
          >⚠️ {{ scanStore.error }}</span>
        </div>

        <div class="flex items-center gap-2">
          <!-- 开始扫描按钮 -->
          <button
            class="lm-btn-primary text-xs"
            :disabled="scanStore.scanning"
            @click="scan()"
          >
            <span>🔍</span>
            <span>{{ scanStore.scanning ? '扫描中…' : '开始扫描' }}</span>
          </button>

          <!-- 筛选下拉 -->
          <select
            v-model="filterKey"
            class="rounded-lg border border-lm-border bg-lm-card px-3 py-1.5 text-xs text-lm-text transition-colors hover:bg-lm-hover dark:border-lm-dark-border dark:bg-lm-dark-card dark:text-lm-dark-text dark:hover:bg-lm-dark-hover"
          >
            <option
              v-for="opt in filterOptions"
              :key="opt.key"
              :value="opt.key"
            >{{ opt.label }} ({{ opt.count }})</option>
          </select>

          <!-- 排序下拉 -->
          <select
            v-model="sortKey"
            class="rounded-lg border border-lm-border bg-lm-card px-3 py-1.5 text-xs text-lm-text transition-colors hover:bg-lm-hover dark:border-lm-dark-border dark:bg-lm-dark-card dark:text-lm-dark-text dark:hover:bg-lm-dark-hover"
          >
            <option value="size_desc">大小 ↓</option>
            <option value="size_asc">大小 ↑</option>
            <option value="name_asc">名称 A-Z</option>
            <option value="name_desc">名称 Z-A</option>
          </select>

          <!-- 全选 -->
          <button
            class="lm-btn-secondary text-xs"
            @click="scanStore.selectAll()"
          >全选</button>

          <!-- 反选 -->
          <button
            class="lm-btn-secondary text-xs"
            @click="scanStore.invertSelection()"
          >反选</button>
        </div>
      </div>

      <!-- 扫描结果表格 -->
      <ScanList
        :items="sortedResults"
        :selected-ids="scanStore.selectedIds"
        @toggle="scanStore.toggleSelect"
        @open-dir="(path: string) => openDirectory(path)"
        @migrate="migrateSingle"
        @processes-stopped="handleProcessesStopped"
      />
    </section>

    <!-- ─── 底部固定迁移栏 ─── -->
    <div
      v-if="scanStore.results.length > 0"
      class="fixed bottom-0 left-56 right-0 z-30 flex items-center justify-between border-t border-lm-border bg-lm-card px-6 py-3 shadow-lg dark:border-lm-dark-border dark:bg-lm-dark-card"
    >
      <!-- 左侧: 已选信息 -->
      <div class="flex items-center gap-4 text-sm">
        <span class="text-lm-text-secondary dark:text-lm-dark-text-secondary">
          已选 <span class="font-bold text-lm-text dark:text-lm-dark-text">{{ scanStore.selectedCount }}</span> 项
        </span>
        <span class="text-lm-text-secondary dark:text-lm-dark-text-secondary">·</span>
        <span class="text-lm-text-secondary dark:text-lm-dark-text-secondary">
          共 <span class="font-bold text-lm-primary dark:text-lm-dark-primary">{{ selectedTotalFormatted }}</span>
        </span>
      </div>

      <!-- 右侧: 目标盘 + 开始迁移 -->
      <div class="flex items-center gap-3">
        <!-- 目标盘下拉 -->
        <div class="flex items-center gap-2">
          <span class="text-xs text-lm-text-secondary dark:text-lm-dark-text-secondary">目标盘</span>
          <select
            v-model="selectedTargetDrive"
            class="rounded-lg border border-lm-border bg-lm-card px-3 py-1.5 text-sm text-lm-text dark:border-lm-dark-border dark:bg-lm-dark-card dark:text-lm-dark-text"
          >
            <option value="" disabled>请选择</option>
            <option
              v-for="opt in targetDiskOptions"
              :key="opt.value"
              :value="opt.value"
            >{{ opt.label }}</option>
          </select>
        </div>

        <!-- 开始迁移按钮 -->
        <button
          class="lm-btn-primary"
          :disabled="scanStore.selectedCount === 0 || !selectedTargetDrive"
          @click="openMigrateDialog"
        >
          <span>🚀</span>
          <span>开始迁移</span>
        </button>
      </div>
    </div>

    <!-- ─── 迁移确认弹窗 ─── -->
    <MigrateDialog
      :visible="showMigrateDialog"
      :items="selectedItems"
      :target-drive="selectedTargetDrive"
      :target-dir-template="settingsStore.settings.target_dir_template"
      :target-disks="targetDiskOptions"
      @confirm="confirmMigrate"
      @cancel="showMigrateDialog = false"
      @update:target-drive="selectedTargetDrive = $event"
    />

    <!-- ─── 迁移进度面板 ─── -->
    <ProgressPanel
      :visible="showProgressPanel"
      :tasks="migrateStore.tasks"
      :total-progress="migrateStore.totalProgress"
      :logs="migrateStore.logs"
      :migrating="migrating"
      @close="showProgressPanel = false"
      @stop="stopMigration"
    />
  </div>
</template>
