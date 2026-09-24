<!--
  ProgressPanel.vue — 迁移进度面板
  总进度条 + 当前项进度条 + 任务列表 + 日志区
  @author litiewang
-->
<script setup lang="ts">
import { computed, ref, watch, nextTick } from 'vue'
import type { MigrationTask, MigrationStatus, LogEntry } from '@/types'

const props = withDefaults(defineProps<{
  /** 是否显示 */
  visible: boolean
  /** 迁移任务列表 */
  tasks: MigrationTask[]
  /** 总进度 (0-100) */
  totalProgress: number
  /** 全局日志 */
  logs: LogEntry[]
  /** 是否正在迁移 */
  migrating: boolean
}>(), {
  visible: false,
  tasks: () => [],
  totalProgress: 0,
  logs: () => [],
  migrating: false,
})

const emit = defineEmits<{
  /** 停止迁移 */
  (e: 'stop'): void
  /** 关闭面板 */
  (e: 'close'): void
}>()

/** 状态配置 */
const statusConfig: Record<MigrationStatus, { label: string; class: string; icon: string }> = {
  queued: { label: '排队中', class: 'text-lm-text-secondary dark:text-lm-dark-text-secondary', icon: '⏳' },
  copying: { label: '复制中', class: 'text-lm-primary dark:text-lm-dark-primary', icon: '📋' },
  verifying: { label: '校验中', class: 'text-lm-warning dark:text-lm-dark-warning', icon: '🔍' },
  linking: { label: '创建链接', class: 'text-lm-primary dark:text-lm-dark-primary', icon: '🔗' },
  done: { label: '已完成', class: 'text-lm-success dark:text-lm-dark-success', icon: '✓' },
  failed: { label: '失败', class: 'text-lm-danger dark:text-lm-dark-danger', icon: '✕' },
  'rolled-back': { label: '已回滚', class: 'text-lm-warning dark:text-lm-dark-warning', icon: '↩️' },
}

/** 当前活跃任务 */
const activeTask = computed(() =>
  props.tasks.find((t) => t.status === 'copying' || t.status === 'verifying' || t.status === 'linking'),
)

/** 完成数 / 总数 */
const completedCount = computed(() =>
  props.tasks.filter((t) => t.status === 'done' || t.status === 'failed' || t.status === 'rolled-back').length,
)

/** 格式化速度 */
function formatSpeed(bytesPerSec: number): string {
  if (bytesPerSec >= 1024 * 1024 * 1024) return `${(bytesPerSec / 1024 / 1024 / 1024).toFixed(1)} GB/s`
  if (bytesPerSec >= 1024 * 1024) return `${(bytesPerSec / 1024 / 1024).toFixed(1)} MB/s`
  if (bytesPerSec >= 1024) return `${(bytesPerSec / 1024).toFixed(1)} KB/s`
  return `${bytesPerSec} B/s`
}

/** 日志区自动滚动 */
const logContainer = ref<HTMLDivElement | null>(null)
watch(
  () => props.logs.length,
  async () => {
    await nextTick()
    if (logContainer.value) {
      logContainer.value.scrollTop = logContainer.value.scrollHeight
    }
  },
)

/** 日志级别颜色 */
function logLevelClass(level: string): string {
  switch (level) {
    case 'error': return 'text-lm-danger dark:text-lm-dark-danger'
    case 'warn': return 'text-lm-warning dark:text-lm-dark-warning'
    case 'debug': return 'text-lm-text-secondary dark:text-lm-dark-text-secondary'
    default: return 'text-lm-text dark:text-lm-dark-text'
  }
}
</script>

<template>
  <!-- 遮罩层 -->
  <div
    v-if="visible"
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 animate-fade-in"
    @click.self="!migrating && emit('close')"
  >
    <!-- 面板主体 -->
    <div class="mx-4 flex max-h-[85vh] w-full max-w-2xl flex-col rounded-xl border border-lm-border bg-lm-card shadow-lg animate-slide-up dark:border-lm-dark-border dark:bg-lm-dark-card">
      <!-- 标题栏 -->
      <div class="flex items-center justify-between border-b border-lm-border px-5 py-4 dark:border-lm-dark-border">
        <div class="flex items-center gap-2">
          <span class="text-base">🚀</span>
          <h3 class="text-base font-semibold">迁移进度</h3>
          <span class="text-sm text-lm-text-secondary dark:text-lm-dark-text-secondary">
            ({{ completedCount }}/{{ tasks.length }})
          </span>
        </div>
        <button
          class="rounded-md p-1 text-lm-text-secondary transition-colors hover:bg-lm-hover disabled:opacity-30 dark:text-lm-dark-text-secondary dark:hover:bg-lm-dark-hover"
          :disabled="migrating"
          @click="emit('close')"
        >✕</button>
      </div>

      <!-- 内容区 -->
      <div class="flex-1 overflow-y-auto px-5 py-4">
        <!-- 总进度条 -->
        <div class="mb-4">
          <div class="mb-1.5 flex items-center justify-between text-sm">
            <span class="font-medium">总进度</span>
            <span class="font-mono text-lm-primary dark:text-lm-dark-primary">{{ totalProgress.toFixed(1) }}%</span>
          </div>
          <div class="lm-progress-bar">
            <div
              class="lm-progress-fill"
              :style="{ width: `${totalProgress}%` }"
            />
          </div>
        </div>

        <!-- 当前项进度 -->
        <div v-if="activeTask" class="mb-4">
          <div class="mb-1.5 flex items-center justify-between text-sm">
            <span class="flex items-center gap-1.5">
              <span>{{ statusConfig[activeTask.status].icon }}</span>
              <span class="font-medium">{{ activeTask.id }}</span>
            </span>
            <div class="flex items-center gap-3 text-xs text-lm-text-secondary dark:text-lm-dark-text-secondary">
              <span v-if="activeTask.speed_bytes_per_sec > 0">{{ formatSpeed(activeTask.speed_bytes_per_sec) }}</span>
              <span class="font-mono">{{ activeTask.progress.toFixed(1) }}%</span>
            </div>
          </div>
          <div class="lm-progress-bar">
            <div
              class="lm-progress-fill"
              :style="{ width: `${activeTask.progress}%` }"
            />
          </div>
        </div>

        <!-- 任务列表 -->
        <div class="mb-4">
          <p class="mb-2 text-xs font-medium text-lm-text-secondary dark:text-lm-dark-text-secondary">任务列表</p>
          <div class="space-y-1.5">
            <div
              v-for="task in tasks"
              :key="task.id"
              class="flex items-center justify-between rounded-lg border border-lm-border px-3 py-2 text-sm dark:border-lm-dark-border"
            >
              <div class="flex min-w-0 flex-1 items-center gap-2">
                <span class="flex-shrink-0">{{ statusConfig[task.status].icon }}</span>
                <span class="truncate font-medium">{{ task.id }}</span>
              </div>
              <div class="flex flex-shrink-0 items-center gap-2">
                <span
                  class="text-xs font-medium"
                  :class="statusConfig[task.status].class"
                >{{ statusConfig[task.status].label }}</span>
                <span class="font-mono text-xs text-lm-text-secondary dark:text-lm-dark-text-secondary">
                  {{ task.progress.toFixed(0) }}%
                </span>
              </div>
            </div>
          </div>
        </div>

        <!-- 日志区 -->
        <div>
          <p class="mb-2 text-xs font-medium text-lm-text-secondary dark:text-lm-dark-text-secondary">日志</p>
          <div
            ref="logContainer"
            class="h-40 overflow-y-auto rounded-lg bg-lm-bg p-3 font-mono text-xs dark:bg-lm-dark-bg"
          >
            <div
              v-for="(log, idx) in logs"
              :key="idx"
              class="flex gap-2 py-0.5"
            >
              <span class="flex-shrink-0 text-lm-text-secondary dark:text-lm-dark-text-secondary">{{ log.timestamp }}</span>
              <span class="flex-shrink-0 font-bold uppercase" :class="logLevelClass(log.level)">[{{ log.level }}]</span>
              <span :class="logLevelClass(log.level)">{{ log.message }}</span>
            </div>
            <div v-if="logs.length === 0" class="text-lm-text-secondary dark:text-lm-dark-text-secondary">
              暂无日志
            </div>
          </div>
        </div>
      </div>

      <!-- 底部按钮 -->
      <div class="flex items-center justify-end gap-2 border-t border-lm-border px-5 py-4 dark:border-lm-dark-border">
        <button
          v-if="migrating"
          class="lm-btn-secondary border-lm-danger text-lm-danger hover:bg-lm-danger/10 dark:border-lm-dark-danger dark:text-lm-dark-danger dark:hover:bg-lm-dark-danger/10"
          @click="emit('stop')"
        >
          <span>⏹</span>
          <span>停止迁移</span>
        </button>
        <button
          v-else
          class="lm-btn-primary"
          @click="emit('close')"
        >完成</button>
      </div>
    </div>
  </div>
</template>
