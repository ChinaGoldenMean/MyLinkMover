<!--
  MigratedView.vue — 已迁移管理
  已迁移项列表 (名称、原路径→目标路径、迁移时间、大小) + 还原/打开目录/打开目标
  对应需求说明书 2.5 节
  @author litiewang
-->
<script setup lang="ts">
import { ref, computed, onActivated } from 'vue'
import { useMigrateStore } from '@/stores/migrate'
import { useScanStore } from '@/stores/scan'
import { useMigrate } from '@/composables/useMigrate'
import SoftwareIcon from '@/components/SoftwareIcon.vue'
import type { MigratedItem } from '@/types'
import { openDirectory } from '@/utils/openDir'

const migrateStore = useMigrateStore()
const scanStore = useScanStore()
const { restoreLink, loadMigratedList } = useMigrate()

// 组件名，配合 keep-alive include 使用
defineOptions({ name: 'MigratedView' })

// ─── 搜索 ──────────────────────────────────────────

const searchText = ref('')

/** 筛选后的已迁移项 */
const filteredItems = computed(() => {
  if (!searchText.value.trim()) return migrateStore.migratedItems
  const keyword = searchText.value.toLowerCase()
  return migrateStore.migratedItems.filter(
    (item) =>
      item.name.toLowerCase().includes(keyword) ||
      item.source_path.toLowerCase().includes(keyword) ||
      item.target_path.toLowerCase().includes(keyword),
  )
})

// ─── 排序 ──────────────────────────────────────────

type SortKey = 'time_desc' | 'time_asc' | 'size_desc' | 'size_asc'
const sortKey = ref<SortKey>('time_desc')

const sortedItems = computed(() => {
  const list = [...filteredItems.value]
  switch (sortKey.value) {
    case 'time_desc':
      list.sort((a, b) => new Date(b.migrated_at).getTime() - new Date(a.migrated_at).getTime())
      break
    case 'time_asc':
      list.sort((a, b) => new Date(a.migrated_at).getTime() - new Date(b.migrated_at).getTime())
      break
    case 'size_desc':
      list.sort((a, b) => b.size_bytes - a.size_bytes)
      break
    case 'size_asc':
      list.sort((a, b) => a.size_bytes - b.size_bytes)
      break
  }
  return list
})

// ─── 格式化 ──────────────────────────────────────────

/** 格式化大小 */
function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024 / 1024 / 1024).toFixed(2)} TB`
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  return `${(bytes / 1024).toFixed(1)} KB`
}

/** 格式化时间 */
function formatTime(iso: string): string {
  const date = new Date(iso)
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

// ─── 操作 ──────────────────────────────────────────

/** 还原确认中项 ID */
const restoringId = ref<string | null>(null)

/** 还原确认对话框 */
const restoreConfirm = ref<{ show: boolean; item: MigratedItem | null }>({
  show: false,
  item: null,
})

/** 还原错误信息 */
const restoreError = ref<string | null>(null)

/** 还原成功提示 */
const restoreSuccess = ref<string | null>(null)

/** 点击还原按钮 — 打开确认对话框 */
function handleRestore(item: MigratedItem): void {
  restoreConfirm.value = { show: true, item }
  restoreError.value = null
}

/** 确认还原 */
async function confirmRestore(): Promise<void> {
  const item = restoreConfirm.value.item
  if (!item) return

  restoringId.value = item.id
  restoreConfirm.value.show = false
  restoreError.value = null

  const result = await restoreLink(item)

  if (result && result.success) {
    migrateStore.removeMigratedItem(item.id)
    // 更新扫描结果状态为待迁移
    scanStore.updateItemStatus(item.id, 'pending')
    restoreSuccess.value = `${item.name} 已成功还原到原位置`
    // 3 秒后自动清除成功提示
    setTimeout(() => {
      restoreSuccess.value = null
    }, 3000)
  } else {
    restoreError.value = result?.message || '还原失败，请检查链接和目标路径是否有效'
    // 5 秒后自动清除错误提示
    setTimeout(() => {
      restoreError.value = null
    }, 5000)
  }

  restoringId.value = null
}

/** 取消还原 */
function cancelRestore(): void {
  restoreConfirm.value = { show: false, item: null }
}

/** 打开原目录 */
function openSourceDir(path: string): void {
  openDirectory(path)
}

/** 打开目标目录 */
function openTargetDir(path: string): void {
  openDirectory(path)
}

/** 链接类型标签 */
function linkTypeLabel(linkType: string): string {
  return linkType === 'junction' ? 'Junction' : 'Symlink'
}

// ─── 生命周期 ──────────────────────────────────────────

// 组件被 keep-alive 缓存：首次挂载及每次激活时触发。
// 后端命令已改为异步非阻塞，故每次激活在后台静默刷新即可，UI 不会冻结。
onActivated(() => {
  loadMigratedList()
})
</script>

<template>
  <div class="animate-fade-in">
    <div class="lm-card">
      <!-- 标题 + 搜索栏 -->
      <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2">
          <h2 class="text-lg font-semibold">已迁移项</h2>
          <span class="text-sm text-lm-text-secondary dark:text-lm-dark-text-secondary">
            ({{ migrateStore.migratedItems.length }} 项)
          </span>
        </div>

        <div class="flex items-center gap-2">
          <!-- 搜索框 -->
          <input
            v-model="searchText"
            type="text"
            placeholder="搜索名称或路径..."
            class="w-48 rounded-lg border border-lm-border bg-lm-card px-3 py-1.5 text-sm text-lm-text placeholder:text-lm-text-secondary focus:border-lm-primary focus:outline-none dark:border-lm-dark-border dark:bg-lm-dark-card dark:text-lm-dark-text dark:placeholder:text-lm-dark-text-secondary dark:focus:border-lm-dark-primary"
          />

          <!-- 排序下拉 -->
          <select
            v-model="sortKey"
            class="rounded-lg border border-lm-border bg-lm-card px-3 py-1.5 text-xs text-lm-text dark:border-lm-dark-border dark:bg-lm-dark-card dark:text-lm-dark-text"
          >
            <option value="time_desc">时间 ↓</option>
            <option value="time_asc">时间 ↑</option>
            <option value="size_desc">大小 ↓</option>
            <option value="size_asc">大小 ↑</option>
          </select>
        </div>
      </div>

      <!-- 已迁移项列表 -->
      <div v-if="sortedItems.length > 0" class="space-y-2">
        <div
          v-for="item in sortedItems"
          :key="item.id"
          class="rounded-lg border border-lm-border p-3 transition-colors hover:bg-lm-hover dark:border-lm-dark-border dark:hover:bg-lm-dark-hover"
        >
          <div class="flex items-start justify-between gap-4">
            <!-- 左侧: 图标 + 名称 + 路径 -->
            <div class="flex min-w-0 flex-1 items-start gap-3">
              <SoftwareIcon :icon="item.name.charAt(0)" size="md" />

              <div class="flex min-w-0 flex-1 flex-col gap-1">
                <!-- 名称行 -->
                <div class="flex items-center gap-2">
                  <span class="font-medium">{{ item.name }}</span>
                  <span
                    class="rounded bg-lm-success/10 px-1.5 py-0.5 text-[10px] font-medium text-lm-success dark:bg-lm-dark-success/10 dark:text-lm-dark-success"
                  >{{ linkTypeLabel(item.link_type) }}</span>
                  <span class="text-xs text-lm-text-secondary dark:text-lm-dark-text-secondary">
                    {{ formatTime(item.migrated_at) }}
                  </span>
                </div>

                <!-- 路径行 -->
                <div class="flex items-center gap-2 text-xs">
                  <span
                    class="truncate text-lm-text-secondary dark:text-lm-dark-text-secondary"
                    :title="item.source_path"
                  >{{ item.source_path }}</span>
                  <span class="flex-shrink-0 text-lm-primary dark:text-lm-dark-primary">→</span>
                  <span
                    class="truncate text-lm-text-secondary dark:text-lm-dark-text-secondary"
                    :title="item.target_path"
                  >{{ item.target_path }}</span>
                </div>
              </div>
            </div>

            <!-- 右侧: 大小 + 操作 -->
            <div class="flex flex-shrink-0 flex-col items-end gap-2">
              <span class="font-mono text-xs text-lm-text-secondary dark:text-lm-dark-text-secondary">
                {{ formatSize(item.size_bytes) }}
              </span>
              <div class="flex items-center gap-1.5">
                <!-- 还原 -->
                <button
                  class="rounded-md border border-lm-warning/30 px-2.5 py-1 text-xs font-medium text-lm-warning transition-colors hover:bg-lm-warning/10 disabled:opacity-50 dark:border-lm-dark-warning/30 dark:text-lm-dark-warning dark:hover:bg-lm-dark-warning/10"
                  :disabled="restoringId === item.id"
                  @click="handleRestore(item)"
                >
                  {{ restoringId === item.id ? '还原中...' : '↩️ 还原' }}
                </button>
                <!-- 打开原目录 -->
                <button
                  class="rounded-md p-1.5 text-lm-text-secondary transition-colors hover:bg-lm-hover hover:text-lm-text dark:text-lm-dark-text-secondary dark:hover:bg-lm-dark-hover dark:hover:text-lm-dark-text"
                  title="打开原目录"
                  @click="openSourceDir(item.source_path)"
                >📂</button>
                <!-- 打开目标 -->
                <button
                  class="rounded-md p-1.5 text-lm-text-secondary transition-colors hover:bg-lm-hover hover:text-lm-text dark:text-lm-dark-text-secondary dark:hover:bg-lm-dark-hover dark:hover:text-lm-dark-text"
                  title="打开目标目录"
                  @click="openTargetDir(item.target_path)"
                >📁</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 空状态 -->
      <div
        v-else
        class="flex flex-col items-center justify-center py-16 text-center"
      >
        <span class="mb-3 text-5xl opacity-30">📦</span>
        <p class="text-sm font-medium text-lm-text-secondary dark:text-lm-dark-text-secondary">
          {{ searchText ? '未找到匹配的已迁移项' : '暂无已迁移项' }}
        </p>
        <p v-if="!searchText" class="mt-1 text-xs text-lm-text-secondary dark:text-lm-dark-text-secondary">
          前往首页扫描并迁移软件后，已迁移项将显示在此处
        </p>
      </div>
    </div>

    <!-- 还原成功提示 -->
    <div
      v-if="restoreSuccess"
      class="fixed bottom-6 right-6 z-50 rounded-lg border border-lm-success/30 bg-lm-success/10 px-4 py-3 text-sm text-lm-success shadow-lg dark:border-lm-dark-success/30 dark:bg-lm-dark-success/10 dark:text-lm-dark-success"
    >
      ✅ {{ restoreSuccess }}
    </div>

    <!-- 还原错误提示 -->
    <div
      v-if="restoreError"
      class="fixed bottom-6 right-6 z-50 rounded-lg border border-lm-danger/30 bg-lm-danger/10 px-4 py-3 text-sm text-lm-danger shadow-lg dark:border-lm-dark-danger/30 dark:bg-lm-dark-danger/10 dark:text-lm-dark-danger"
    >
      ❌ {{ restoreError }}
    </div>

    <!-- 还原确认对话框 -->
    <div
      v-if="restoreConfirm.show && restoreConfirm.item"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      @click.self="cancelRestore"
    >
      <div class="w-96 rounded-xl border border-lm-border bg-lm-card p-6 shadow-2xl dark:border-lm-dark-border dark:bg-lm-dark-card">
        <h3 class="mb-2 text-lg font-semibold">确认还原</h3>
        <p class="mb-1 text-sm text-lm-text-secondary dark:text-lm-dark-text-secondary">
          确定要将以下已迁移项还原到原位置吗？
        </p>
        <div class="mb-4 rounded-lg bg-lm-hover p-3 dark:bg-lm-dark-hover">
          <p class="font-medium">{{ restoreConfirm.item.name }}</p>
          <p class="mt-1 text-xs text-lm-text-secondary dark:text-lm-dark-text-secondary">
            {{ restoreConfirm.item.target_path }} → {{ restoreConfirm.item.source_path }}
          </p>
        </div>
        <p class="mb-4 text-xs text-lm-warning dark:text-lm-dark-warning">
          ⚠️ 还原操作将删除链接并将数据拷回原磁盘，请确保原磁盘有足够空间。
        </p>
        <div class="flex justify-end gap-3">
          <button
            class="rounded-lg border border-lm-border px-4 py-2 text-sm font-medium text-lm-text transition-colors hover:bg-lm-hover dark:border-lm-dark-border dark:text-lm-dark-text dark:hover:bg-lm-dark-hover"
            @click="cancelRestore"
          >
            取消
          </button>
          <button
            class="rounded-lg bg-lm-warning px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-lm-warning/90 dark:bg-lm-dark-warning dark:hover:bg-lm-dark-warning/90"
            @click="confirmRestore"
          >
            确认还原
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
