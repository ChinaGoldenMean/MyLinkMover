<!--
  ScanList.vue — 扫描结果列表组件
  表格行、勾选框、状态标签、操作按钮
  @author litiewang
-->
<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ScanResult, ScanStatus, ProcessInfo } from '@/types'
import { backend } from '@/mock'
import SoftwareIcon from './SoftwareIcon.vue'

const props = withDefaults(defineProps<{
  /** 扫描结果列表 */
  items: ScanResult[]
  /** 勾选项 ID 集合 */
  selectedIds: Set<string>
  /** 是否显示勾选框 */
  selectable?: boolean
}>(), {
  selectable: true,
})

const emit = defineEmits<{
  /** 勾选/取消勾选单个项 */
  (e: 'toggle', id: string): void
  /** 打开目录 */
  (e: 'open-dir', path: string): void
  /** 迁移单项 */
  (e: 'migrate', item: ScanResult): void
  /** 进程已关闭 (通知父组件重新扫描) */
  (e: 'processes-stopped'): void
}>()

/** 状态标签配置 */
const statusConfig: Record<ScanStatus, { label: string; class: string }> = {
  pending: {
    label: '可迁移',
    class: 'bg-lm-primary/10 text-lm-primary dark:bg-lm-dark-primary/10 dark:text-lm-dark-primary',
  },
  migrated: {
    label: '已迁移',
    class: 'bg-lm-success/10 text-lm-success dark:bg-lm-dark-success/10 dark:text-lm-dark-success',
  },
  occupied: {
    label: '被占用',
    class: 'bg-lm-warning/10 text-lm-warning dark:bg-lm-dark-warning/10 dark:text-lm-dark-warning',
  },
  incompatible: {
    label: '不兼容',
    class: 'bg-lm-text-secondary/10 text-lm-text-secondary dark:bg-lm-dark-text-secondary/10 dark:text-lm-dark-text-secondary',
  },
}

/** 是否勾选 */
function isSelected(id: string): boolean {
  return props.selectedIds.has(id)
}

/** 是否可迁移 */
function isMigratable(item: ScanResult): boolean {
  return item.status === 'pending' && item.safe_to_move
}

/** 表头全选状态 */
const allSelected = computed(() => {
  const migratable = props.items.filter(isMigratable)
  return migratable.length > 0 && migratable.every((i) => props.selectedIds.has(i.id))
})

/** 全选/取消全选 */
function handleSelectAll(): void {
  const migratable = props.items.filter(isMigratable)
  // 如果当前全选了，则取消全部；否则全选
  if (allSelected.value) {
    migratable.forEach((i) => {
      if (props.selectedIds.has(i.id)) {
        emit('toggle', i.id)
      }
    })
  } else {
    migratable.forEach((i) => {
      if (!props.selectedIds.has(i.id)) {
        emit('toggle', i.id)
      }
    })
  }
}

/** 每个项的关闭进程状态 */
const stoppingMap = ref<Record<string, boolean>>({})
const stoppedMap = ref<Record<string, boolean>>({})
const stopErrorMap = ref<Record<string, string>>({})

/** 关闭单项占用进程 */
async function stopItemProcesses(item: ScanResult): Promise<void> {
  if (stoppingMap.value[item.id] || stoppedMap.value[item.id]) return
  stoppingMap.value[item.id] = true
  stopErrorMap.value[item.id] = ''
  try {
    const found: ProcessInfo[] = await backend.check_processes(item.need_stop_processes)
    if (found.length === 0) {
      stoppedMap.value[item.id] = true
      emit('processes-stopped')
      return
    }
    const ok = await backend.stop_processes(found)
    if (ok) {
      stoppedMap.value[item.id] = true
      emit('processes-stopped')
    } else {
      stopErrorMap.value[item.id] = '关闭失败'
    }
  } catch (e) {
    stopErrorMap.value[item.id] = e instanceof Error ? e.message : String(e)
  } finally {
    stoppingMap.value[item.id] = false
  }
}
</script>

<template>
  <div class="overflow-x-auto">
    <table class="w-full border-collapse text-sm">
      <!-- 表头 -->
      <thead>
        <tr class="border-b border-lm-border dark:border-lm-dark-border">
          <th v-if="selectable" class="w-10 px-3 py-2.5 text-left">
            <input
              type="checkbox"
              :checked="allSelected"
              class="h-4 w-4 cursor-pointer rounded border-lm-border text-lm-primary focus:ring-lm-primary dark:border-lm-dark-border"
              @change="handleSelectAll"
            />
          </th>
          <th class="px-3 py-2.5 text-left font-medium text-lm-text-secondary dark:text-lm-dark-text-secondary">软件</th>
          <th class="px-3 py-2.5 text-left font-medium text-lm-text-secondary dark:text-lm-dark-text-secondary">路径</th>
          <th class="px-3 py-2.5 text-right font-medium text-lm-text-secondary dark:text-lm-dark-text-secondary">大小</th>
          <th class="px-3 py-2.5 text-center font-medium text-lm-text-secondary dark:text-lm-dark-text-secondary">状态</th>
          <th class="px-3 py-2.5 text-right font-medium text-lm-text-secondary dark:text-lm-dark-text-secondary">操作</th>
        </tr>
      </thead>

      <!-- 表体 -->
      <tbody>
        <tr
          v-for="item in items"
          :key="item.id"
          class="border-b border-lm-border transition-colors hover:bg-lm-hover dark:border-lm-dark-border dark:hover:bg-lm-dark-hover"
        >
          <!-- 勾选框 -->
          <td v-if="selectable" class="px-3 py-2.5">
            <input
              v-if="isMigratable(item)"
              type="checkbox"
              :checked="isSelected(item.id)"
              class="h-4 w-4 cursor-pointer rounded border-lm-border text-lm-primary focus:ring-lm-primary dark:border-lm-dark-border"
              @change="emit('toggle', item.id)"
            />
            <span v-else class="inline-block h-4 w-4" />
          </td>

          <!-- 软件名称 + 图标 -->
          <td class="px-3 py-2.5">
            <div class="flex items-center gap-2.5">
              <SoftwareIcon :icon="item.icon" size="sm" />
              <div class="flex flex-col">
                <span class="font-medium">{{ item.name }}</span>
                <span class="text-xs text-lm-text-secondary dark:text-lm-dark-text-secondary">{{ item.category }}</span>
              </div>
            </div>
          </td>

          <!-- 源路径 -->
          <td class="max-w-xs px-3 py-2.5">
            <span
              class="block truncate text-xs text-lm-text-secondary dark:text-lm-dark-text-secondary"
              :title="item.source_path"
            >{{ item.source_path }}</span>
          </td>

          <!-- 大小 -->
          <td class="px-3 py-2.5 text-right font-mono text-xs">
            {{ item.size_formatted }}
          </td>

          <!-- 状态标签 -->
          <td class="px-3 py-2.5 text-center">
            <span
              class="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium"
              :class="statusConfig[item.status].class"
            >
              {{ statusConfig[item.status].label }}
            </span>
          </td>

          <!-- 操作按钮 -->
          <td class="px-3 py-2.5">
            <div class="flex items-center justify-end gap-1.5">
              <!-- 打开目录 -->
              <button
                class="rounded-md p-1.5 text-lm-text-secondary transition-colors hover:bg-lm-hover hover:text-lm-text dark:text-lm-dark-text-secondary dark:hover:bg-lm-dark-hover dark:hover:text-lm-dark-text"
                title="打开目录"
                @click="emit('open-dir', item.source_path)"
              >
                📂
              </button>
              <!-- 迁移按钮 (仅 pending 且 safe_to_move) -->
              <button
                v-if="isMigratable(item)"
                class="rounded-md bg-lm-primary px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-lm-primary-hover dark:bg-lm-dark-primary dark:hover:bg-lm-primary"
                @click="emit('migrate', item)"
              >
                迁移
              </button>
              <!-- 已迁移标记 -->
              <span
                v-else-if="item.status === 'migrated'"
                class="text-xs text-lm-success dark:text-lm-dark-success"
              >✓ 已完成</span>
              <!-- 被占用: 关闭进程按钮 -->
              <template v-else-if="item.status === 'occupied'">
                <button
                  v-if="!stoppedMap[item.id]"
                  class="rounded-md bg-lm-warning px-2.5 py-1 text-xs font-medium text-white transition-colors hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-lm-dark-warning"
                  :disabled="stoppingMap[item.id]"
                  :title="`需关闭: ${item.need_stop_processes.join(', ')}`"
                  @click="stopItemProcesses(item)"
                >
                  {{ stoppingMap[item.id] ? '关闭中…' : '关闭进程' }}
                </button>
                <span
                  v-else
                  class="text-xs text-lm-success dark:text-lm-dark-success"
                >✓ 已关闭</span>
                <span
                  v-if="stopErrorMap[item.id]"
                  class="text-xs text-lm-danger dark:text-lm-dark-danger"
                >{{ stopErrorMap[item.id] }}</span>
              </template>
              <!-- 不兼容 -->
              <span
                v-else
                class="text-xs text-lm-text-secondary dark:text-lm-dark-text-secondary"
              >—</span>
            </div>
          </td>
        </tr>
      </tbody>
    </table>

    <!-- 空状态 -->
    <div
      v-if="items.length === 0"
      class="flex flex-col items-center justify-center py-12 text-center"
    >
      <span class="mb-2 text-4xl opacity-40">🔍</span>
      <p class="text-sm text-lm-text-secondary dark:text-lm-dark-text-secondary">
        暂无扫描结果，请点击「开始扫描」
      </p>
    </div>
  </div>
</template>
