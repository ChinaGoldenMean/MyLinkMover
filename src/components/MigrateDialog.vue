<!--
  MigrateDialog.vue — 迁移确认弹窗
  显示源/目标路径 + 大小 + 确认按钮
  @author litiewang
-->
<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ScanResult, ProcessInfo } from '@/types'
import { backend } from '@/mock'

const props = withDefaults(defineProps<{
  /** 是否显示 */
  visible: boolean
  /** 选中的扫描结果列表 */
  items: ScanResult[]
  /** 目标盘符 */
  targetDrive: string
  /** 目标目录模板 */
  targetDirTemplate: string
  /** 可选目标盘列表 */
  targetDisks?: { value: string; label: string }[]
}>(), {
  visible: false,
  targetDrive: '',
  targetDirTemplate: '{drive}:\\LinkMover\\{software}',
  targetDisks: () => [],
})

const emit = defineEmits<{
  /** 确认迁移 */
  (e: 'confirm'): void
  /** 取消 */
  (e: 'cancel'): void
  /** 更新目标盘 */
  (e: 'update:targetDrive', value: string): void
}>()

/** 总大小 (格式化) */
const totalSize = computed(() => {
  const totalBytes = props.items.reduce((sum, i) => sum + i.size_bytes, 0)
  if (totalBytes >= 1024 * 1024 * 1024 * 1024) {
    return `${(totalBytes / 1024 / 1024 / 1024 / 1024).toFixed(2)} TB`
  }
  return `${(totalBytes / 1024 / 1024 / 1024).toFixed(2)} GB`
})

/** 预览目标路径 */
function previewTargetPath(item: ScanResult): string {
  // targetDrive 已包含冒号 (如 "E:")，去掉模板中 {drive} 后的多余冒号
  const drive = props.targetDrive.replace(/:$/, '')
  return props.targetDirTemplate
    .replace('{drive}', drive)
    .replace('{software}', item.name)
}

/** 需要关闭的进程列表 */
const processesToStop = computed(() => {
  const all = new Set<string>()
  props.items.forEach((i) => {
    i.need_stop_processes.forEach((p) => all.add(p))
  })
  return Array.from(all)
})

/** 是否有不可安全迁移的项 */
const hasUnsafeItems = computed(() => props.items.some((i) => !i.safe_to_move))

/** 关闭进程状态 */
const stoppingProcesses = ref(false)
const processesStopped = ref(false)
const stopProcessError = ref('')

/** 一键关闭占用进程 */
async function stopAllProcesses(): Promise<void> {
  if (processesToStop.value.length === 0 || stoppingProcesses.value) return
  stoppingProcesses.value = true
  stopProcessError.value = ''
  try {
    // 先检查进程是否存在
    const found: ProcessInfo[] = await backend.check_processes(processesToStop.value)
    if (found.length === 0) {
      // 没有运行中的进程，直接标记为已关闭
      processesStopped.value = true
      return
    }
    // 停止进程
    const ok = await backend.stop_processes(found)
    if (ok) {
      processesStopped.value = true
    } else {
      stopProcessError.value = '部分进程关闭失败，请手动关闭后重试'
    }
  } catch (e) {
    stopProcessError.value = `关闭进程失败: ${e instanceof Error ? e.message : String(e)}`
  } finally {
    stoppingProcesses.value = false
  }
}
</script>

<template>
  <!-- 遮罩层 -->
  <div
    v-if="visible"
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 animate-fade-in"
    @click.self="emit('cancel')"
  >
    <!-- 弹窗主体 -->
    <div class="mx-4 w-full max-w-lg rounded-xl border border-lm-border bg-lm-card shadow-lg animate-slide-up dark:border-lm-dark-border dark:bg-lm-dark-card">
      <!-- 标题 -->
      <div class="flex items-center justify-between border-b border-lm-border px-5 py-4 dark:border-lm-dark-border">
        <h3 class="text-base font-semibold">确认迁移</h3>
        <button
          class="rounded-md p-1 text-lm-text-secondary transition-colors hover:bg-lm-hover dark:text-lm-dark-text-secondary dark:hover:bg-lm-dark-hover"
          @click="emit('cancel')"
        >✕</button>
      </div>

      <!-- 内容 -->
      <div class="max-h-[60vh] overflow-y-auto px-5 py-4">
        <!-- 汇总信息 -->
        <div class="mb-4 flex items-center gap-4 rounded-lg bg-lm-hover p-3 dark:bg-lm-dark-hover">
          <div class="flex flex-col">
            <span class="text-xs text-lm-text-secondary dark:text-lm-dark-text-secondary">迁移项数</span>
            <span class="text-lg font-bold">{{ items.length }}</span>
          </div>
          <div class="h-8 w-px bg-lm-border dark:bg-lm-dark-border" />
          <div class="flex flex-col">
            <span class="text-xs text-lm-text-secondary dark:text-lm-dark-text-secondary">总大小</span>
            <span class="text-lg font-bold text-lm-primary dark:text-lm-dark-primary">{{ totalSize }}</span>
          </div>
          <div class="h-8 w-px bg-lm-border dark:bg-lm-dark-border" />
          <div class="flex flex-col">
            <span class="text-xs text-lm-text-secondary dark:text-lm-dark-text-secondary">目标盘</span>
            <select
              v-if="targetDisks.length > 0"
              :value="targetDrive"
              class="mt-0.5 rounded-md border border-lm-border bg-lm-card px-2 py-1 text-sm font-bold text-lm-text dark:border-lm-dark-border dark:bg-lm-dark-card dark:text-lm-dark-text"
              @change="emit('update:targetDrive', ($event.target as HTMLSelectElement).value)"
            >
              <option v-for="d in targetDisks" :key="d.value" :value="d.value">{{ d.label }}</option>
            </select>
            <span v-else class="text-lg font-bold">{{ targetDrive }}</span>
          </div>
        </div>

        <!-- 需要关闭的进程 -->
        <div
          v-if="processesToStop.length > 0"
          class="mb-4 rounded-lg border border-lm-warning/30 bg-lm-warning/5 p-3 dark:border-lm-dark-warning/30 dark:bg-lm-dark-warning/5"
        >
          <div class="mb-1.5 flex items-center justify-between">
            <p class="flex items-center gap-1 text-sm font-medium text-lm-warning dark:text-lm-dark-warning">
              ⚠️ 迁移前需关闭以下进程
            </p>
            <!-- 一键关闭按钮 -->
            <button
              v-if="!processesStopped"
              class="rounded-md bg-lm-warning px-2.5 py-1 text-xs font-medium text-white transition-colors hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-lm-dark-warning"
              :disabled="stoppingProcesses"
              @click="stopAllProcesses"
            >
              {{ stoppingProcesses ? '关闭中…' : '一键关闭' }}
            </button>
            <span v-else class="text-xs font-medium text-lm-success dark:text-lm-dark-success">✓ 已关闭</span>
          </div>
          <!-- 错误提示 -->
          <p v-if="stopProcessError" class="mb-1.5 text-xs text-lm-danger dark:text-lm-dark-danger">{{ stopProcessError }}</p>
          <!-- 进程标签 -->
          <div class="flex flex-wrap gap-1.5">
            <span
              v-for="proc in processesToStop"
              :key="proc"
              class="rounded bg-lm-warning/10 px-2 py-0.5 text-xs text-lm-warning dark:bg-lm-dark-warning/10 dark:text-lm-dark-warning"
              :class="{ 'line-through opacity-50': processesStopped }"
            >{{ proc }}</span>
          </div>
        </div>

        <!-- 不安全迁移警告 -->
        <div
          v-if="hasUnsafeItems"
          class="mb-4 rounded-lg border border-lm-danger/30 bg-lm-danger/5 p-3 dark:border-lm-dark-danger/30 dark:bg-lm-dark-danger/5"
        >
          <p class="text-sm font-medium text-lm-danger dark:text-lm-dark-danger">
            ⚠️ 部分项标记为不可安全迁移，请确认风险后继续
          </p>
        </div>

        <!-- 迁移项列表 -->
        <div class="space-y-2">
          <p class="text-xs font-medium text-lm-text-secondary dark:text-lm-dark-text-secondary">迁移路径预览</p>
          <div
            v-for="item in items"
            :key="item.id"
            class="rounded-lg border border-lm-border p-2.5 dark:border-lm-dark-border"
          >
            <div class="flex items-center gap-2">
              <span class="text-sm font-medium">{{ item.name }}</span>
              <span class="text-xs text-lm-text-secondary dark:text-lm-dark-text-secondary">{{ item.size_formatted }}</span>
            </div>
            <div class="mt-1 flex items-center gap-2 text-xs">
              <span class="truncate text-lm-text-secondary dark:text-lm-dark-text-secondary" :title="item.source_path">{{ item.source_path }}</span>
              <span class="flex-shrink-0 text-lm-primary dark:text-lm-dark-primary">→</span>
              <span class="truncate text-lm-text-secondary dark:text-lm-dark-text-secondary" :title="previewTargetPath(item)">{{ previewTargetPath(item) }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 底部按钮 -->
      <div class="flex items-center justify-end gap-2 border-t border-lm-border px-5 py-4 dark:border-lm-dark-border">
        <button class="lm-btn-secondary" @click="emit('cancel')">取消</button>
        <button class="lm-btn-primary" @click="emit('confirm')">
          <span>🚀</span>
          <span>开始迁移</span>
        </button>
      </div>
    </div>
  </div>
</template>
