<!--
  SoftwareIcon.vue — 软件图标组件
  根据 icon 字段显示 emoji 或通用图标
  @author litiewang
-->
<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  /** 图标标识: emoji 字符或规则库 icon 字段 */
  icon: string
  /** 尺寸 */
  size?: 'sm' | 'md' | 'lg'
}>(), {
  size: 'md',
})

/** 判断是否为 emoji (非 ASCII 字符) */
function isEmoji(str: string): boolean {
  // emoji 通常包含非基本拉丁字符
  return /[^\x00-\x7F]/.test(str)
}

/** 尺寸映射 */
const sizeClass = computed(() => {
  switch (props.size) {
    case 'sm': return 'h-7 w-7 text-base'
    case 'lg': return 'h-12 w-12 text-2xl'
    default: return 'h-9 w-9 text-xl'
  }
})

/** 是否为 emoji 图标 */
const isEmojiIcon = computed(() => isEmoji(props.icon))

/** 通用图标首字母 (用于非 emoji 的 fallback) */
const fallbackLetter = computed(() => {
  const letter = props.icon?.charAt(0)?.toUpperCase()
  return letter || '?'
})
</script>

<template>
  <div
    class="flex flex-shrink-0 items-center justify-center rounded-lg bg-lm-hover dark:bg-lm-dark-hover"
    :class="sizeClass"
  >
    <!-- emoji 图标直接显示 -->
    <span v-if="isEmojiIcon">{{ icon }}</span>
    <!-- 非 emoji: 显示首字母 -->
    <span
      v-else
      class="font-bold text-lm-primary dark:text-lm-dark-primary"
    >{{ fallbackLetter }}</span>
  </div>
</template>
