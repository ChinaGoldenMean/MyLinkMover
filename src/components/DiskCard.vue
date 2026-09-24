<!--
  DiskCard.vue — 磁盘卡片组件
  显示盘符、标签、容量环形进度、可用空间，可用空间 <20GB 时红色警告
  @author litiewang
-->
<script setup lang="ts">
import { computed } from 'vue'
import type { DiskInfo } from '@/types'

const props = defineProps<{
  /** 磁盘信息 */
  disk: DiskInfo
}>()

/** 使用百分比 (0-100) */
const usedPercent = computed(() => {
  if (props.disk.total_bytes === 0) return 0
  return Math.round((props.disk.used_bytes / props.disk.total_bytes) * 100)
})

/** 可用空间 GB */
const freeGb = computed(() => props.disk.free_bytes / 1024 / 1024 / 1024)

/** 总容量 GB */
const totalGb = computed(() => props.disk.total_bytes / 1024 / 1024 / 1024)

/** 可用空间 < 20GB 时警告 */
const isLowSpace = computed(() => props.disk.free_bytes < 20 * 1024 * 1024 * 1024)

/** 格式化容量显示 */
function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024 * 1024) {
    return `${(bytes / 1024 / 1024 / 1024 / 1024).toFixed(1)} TB`
  }
  return `${(bytes / 1024 / 1024 / 1024).toFixed(1)} GB`
}

/** 环形进度条参数 */
const ringRadius = 32
const ringCircumference = 2 * Math.PI * ringRadius
const strokeDashoffset = computed(() => {
  return ringCircumference - (usedPercent.value / 100) * ringCircumference
})

/** 进度条颜色 */
const progressColor = computed(() => {
  if (isLowSpace.value) return '#EF4444'
  if (usedPercent.value > 80) return '#F59E0B'
  return '#3B82F6'
})
</script>

<template>
  <div
    class="lm-card flex items-center gap-4 transition-colors"
    :class="{ 'border-lm-danger dark:border-lm-dark-danger': isLowSpace }"
  >
    <!-- 环形进度条 -->
    <div class="relative flex-shrink-0">
      <svg class="h-20 w-20 -rotate-90" viewBox="0 0 80 80">
        <!-- 背景圆环 -->
        <circle
          cx="40" cy="40" :r="ringRadius"
          fill="none"
          stroke-width="6"
          class="stroke-lm-border dark:stroke-lm-dark-border"
        />
        <!-- 进度圆环 -->
        <circle
          cx="40" cy="40" :r="ringRadius"
          fill="none"
          stroke-width="6"
          stroke-linecap="round"
          :stroke="progressColor"
          :stroke-dasharray="ringCircumference"
          :stroke-dashoffset="strokeDashoffset"
          class="transition-all duration-500"
        />
      </svg>
      <!-- 中心文字 -->
      <div class="absolute inset-0 flex flex-col items-center justify-center">
        <span class="text-lg font-bold" :style="{ color: progressColor }">{{ usedPercent }}%</span>
        <span class="text-[10px] text-lm-text-secondary dark:text-lm-dark-text-secondary">已用</span>
      </div>
    </div>

    <!-- 磁盘信息 -->
    <div class="flex flex-1 flex-col gap-1">
      <div class="flex items-center gap-2">
        <span class="text-base font-semibold">{{ disk.drive_letter }}:</span>
        <span class="text-sm text-lm-text-secondary dark:text-lm-dark-text-secondary">{{ disk.label }}</span>
        <span
          v-if="disk.is_system"
          class="rounded bg-lm-primary px-1.5 py-0.5 text-[10px] font-medium text-white dark:bg-lm-dark-primary"
        >系统盘</span>
      </div>

      <div class="flex items-center gap-3 text-xs text-lm-text-secondary dark:text-lm-dark-text-secondary">
        <span>总容量 {{ formatSize(disk.total_bytes) }}</span>
        <span>·</span>
        <span>已用 {{ formatSize(disk.used_bytes) }}</span>
      </div>

      <div class="flex items-center gap-2">
        <span class="text-sm font-medium" :class="isLowSpace ? 'text-lm-danger dark:text-lm-dark-danger' : 'text-lm-success dark:text-lm-dark-success'">
          可用 {{ formatSize(disk.free_bytes) }}
        </span>
        <span
          v-if="isLowSpace"
          class="flex items-center gap-1 rounded-md bg-lm-danger/10 px-2 py-0.5 text-xs text-lm-danger dark:bg-lm-dark-danger/10 dark:text-lm-dark-danger"
        >
          ⚠️ 空间不足
        </span>
      </div>
    </div>
  </div>
</template>
