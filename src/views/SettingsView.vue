<!--
  SettingsView.vue — 设置页面
  默认目标盘 + 目标目录命名 + 最小扫描大小 + 迁移失败暂停 + 主题切换 + 关于
  对应需求说明书 2.6 节
  @author litiewang
-->
<script setup lang="ts">
import { computed } from 'vue'
import { useSettingsStore } from '@/stores/settings'
import { useScanStore } from '@/stores/scan'
import { useTheme } from '@/composables/useTheme'
import type { ThemeMode, ScanInterval, Language } from '@/types'

const settingsStore = useSettingsStore()
const scanStore = useScanStore()
const { themeMode, setTheme } = useTheme()

// ─── 目标盘选项 ──────────────────────────────────────────

const targetDiskOptions = computed(() =>
  scanStore.targetDisks.map((d) => ({
    value: d.drive_letter,
    label: `${d.drive_letter}: ${d.label}`,
  })),
)

// ─── 主题选项 ──────────────────────────────────────────

const themeOptions: { value: ThemeMode; label: string; icon: string }[] = [
  { value: 'light', label: '浅色', icon: '☀️' },
  { value: 'dark', label: '深色', icon: '🌙' },
  { value: 'system', label: '跟随系统', icon: '💻' },
]

// ─── 扫描间隔选项 ──────────────────────────────────────────

const scanIntervalOptions: { value: ScanInterval; label: string }[] = [
  { value: 'startup', label: '每次启动' },
  { value: 'daily', label: '每天一次' },
  { value: 'manual', label: '仅手动' },
]

// ─── 语言选项 ──────────────────────────────────────────

const languageOptions: { value: Language; label: string }[] = [
  { value: 'zh-CN', label: '简体中文' },
  { value: 'en', label: 'English' },
]

// ─── 最小扫描大小滑动条 ──────────────────────────────────────────

const minSizeMb = computed({
  get: () => settingsStore.settings.min_scan_size_mb,
  set: (val: number) => settingsStore.setMinScanSizeMb(val),
})

/** 滑动条标签 */
function sizeLabel(mb: number): string {
  if (mb >= 1024) return `${(mb / 1024).toFixed(0)} GB`
  return `${mb} MB`
}

// ─── 关于信息 ──────────────────────────────────────────

const appVersion = '1.0.0'
</script>

<template>
  <div class="animate-fade-in mx-auto max-w-2xl space-y-4">
    <!-- ─── 迁移设置 ─── -->
    <section class="lm-card">
      <h2 class="mb-4 text-base font-semibold">迁移设置</h2>

      <!-- 默认目标盘 -->
      <div class="mb-4">
        <label class="mb-1.5 block text-sm font-medium">默认目标盘</label>
        <select
          :value="settingsStore.settings.default_target_drive"
          class="w-full rounded-lg border border-lm-border bg-lm-card px-3 py-2 text-sm text-lm-text dark:border-lm-dark-border dark:bg-lm-dark-card dark:text-lm-dark-text"
          @change="settingsStore.setDefaultTargetDrive(($event.target as HTMLSelectElement).value)"
        >
          <option value="">请选择目标盘</option>
          <option
            v-for="opt in targetDiskOptions"
            :key="opt.value"
            :value="opt.value"
          >{{ opt.label }}</option>
        </select>
        <p class="mt-1 text-xs text-lm-text-secondary dark:text-lm-dark-text-secondary">
          迁移时默认使用的目标磁盘
        </p>
      </div>

      <!-- 目标目录命名模板 -->
      <div class="mb-4">
        <label class="mb-1.5 block text-sm font-medium">目标目录命名模板</label>
        <input
          :value="settingsStore.settings.target_dir_template"
          type="text"
          placeholder="{drive}:\LinkMover\{software}"
          class="w-full rounded-lg border border-lm-border bg-lm-card px-3 py-2 text-sm text-lm-text placeholder:text-lm-text-secondary focus:border-lm-primary focus:outline-none dark:border-lm-dark-border dark:bg-lm-dark-card dark:text-lm-dark-text dark:placeholder:text-lm-dark-text-secondary dark:focus:border-lm-dark-primary"
          @input="settingsStore.updateSetting('target_dir_template', ($event.target as HTMLInputElement).value)"
        />
        <p class="mt-1 text-xs text-lm-text-secondary dark:text-lm-dark-text-secondary">
          支持变量: <code class="rounded bg-lm-hover px-1 dark:bg-lm-dark-hover">{drive}</code> 盘符、<code class="rounded bg-lm-hover px-1 dark:bg-lm-dark-hover">{software}</code> 软件名、<code class="rounded bg-lm-hover px-1 dark:bg-lm-dark-hover">{date}</code> 日期
        </p>
      </div>

      <!-- 最小扫描大小滑动条 -->
      <div class="mb-4">
        <div class="mb-1.5 flex items-center justify-between">
          <label class="text-sm font-medium">最小扫描大小</label>
          <span class="font-mono text-sm font-bold text-lm-primary dark:text-lm-dark-primary">
            {{ sizeLabel(minSizeMb) }}
          </span>
        </div>
        <input
          v-model.number="minSizeMb"
          type="range"
          min="10"
          max="10240"
          step="10"
          class="w-full cursor-pointer accent-lm-primary dark:accent-lm-dark-primary"
        />
        <div class="mt-1 flex justify-between text-xs text-lm-text-secondary dark:text-lm-dark-text-secondary">
          <span>10 MB</span>
          <span>10 GB</span>
        </div>
        <p class="mt-1 text-xs text-lm-text-secondary dark:text-lm-dark-text-secondary">
          仅扫描大于此大小的软件数据目录
        </p>
      </div>
    </section>

    <!-- ─── 迁移行为 ─── -->
    <section class="lm-card">
      <h2 class="mb-4 text-base font-semibold">迁移行为</h2>

      <!-- 迁移失败时暂停 -->
      <div class="mb-4 flex items-center justify-between">
        <div>
          <label class="text-sm font-medium">迁移失败时暂停</label>
          <p class="mt-0.5 text-xs text-lm-text-secondary dark:text-lm-dark-text-secondary">
            单项迁移失败后暂停后续迁移任务
          </p>
        </div>
        <button
          class="relative h-6 w-11 flex-shrink-0 rounded-full transition-colors"
          :class="settingsStore.settings.pause_on_failure ? 'bg-lm-primary dark:bg-lm-dark-primary' : 'bg-lm-border dark:bg-lm-dark-border'"
          @click="settingsStore.updateSetting('pause_on_failure', !settingsStore.settings.pause_on_failure)"
        >
          <span
            class="absolute top-0.5 h-5 w-5 rounded-full bg-white transition-transform"
            :class="settingsStore.settings.pause_on_failure ? 'translate-x-5' : 'translate-x-0.5'"
          />
        </button>
      </div>

      <!-- 迁移前自动备份 -->
      <div class="mb-4 flex items-center justify-between">
        <div>
          <label class="text-sm font-medium">迁移前自动备份</label>
          <p class="mt-0.5 text-xs text-lm-text-secondary dark:text-lm-dark-text-secondary">
            迁移前创建原始目录的备份
          </p>
        </div>
        <button
          class="relative h-6 w-11 flex-shrink-0 rounded-full transition-colors"
          :class="settingsStore.settings.auto_backup ? 'bg-lm-primary dark:bg-lm-dark-primary' : 'bg-lm-border dark:bg-lm-dark-border'"
          @click="settingsStore.updateSetting('auto_backup', !settingsStore.settings.auto_backup)"
        >
          <span
            class="absolute top-0.5 h-5 w-5 rounded-full bg-white transition-transform"
            :class="settingsStore.settings.auto_backup ? 'translate-x-5' : 'translate-x-0.5'"
          />
        </button>
      </div>

      <!-- 自动扫描间隔 -->
      <div class="mb-4">
        <label class="mb-1.5 block text-sm font-medium">自动扫描间隔</label>
        <select
          :value="settingsStore.settings.auto_scan_interval"
          class="w-full rounded-lg border border-lm-border bg-lm-card px-3 py-2 text-sm text-lm-text dark:border-lm-dark-border dark:bg-lm-dark-card dark:text-lm-dark-text"
          @change="settingsStore.setAutoScanInterval(($event.target as HTMLSelectElement).value as ScanInterval)"
        >
          <option
            v-for="opt in scanIntervalOptions"
            :key="opt.value"
            :value="opt.value"
          >{{ opt.label }}</option>
        </select>
      </div>
    </section>

    <!-- ─── 外观设置 ─── -->
    <section class="lm-card">
      <h2 class="mb-4 text-base font-semibold">外观</h2>

      <!-- 主题切换 -->
      <div class="mb-4">
        <label class="mb-1.5 block text-sm font-medium">主题模式</label>
        <div class="flex gap-2">
          <button
            v-for="opt in themeOptions"
            :key="opt.value"
            class="flex flex-1 flex-col items-center gap-1 rounded-lg border px-3 py-2.5 text-sm transition-colors"
            :class="themeMode === opt.value
              ? 'border-lm-primary bg-lm-primary/5 text-lm-primary dark:border-lm-dark-primary dark:bg-lm-dark-primary/5 dark:text-lm-dark-primary'
              : 'border-lm-border text-lm-text-secondary hover:bg-lm-hover dark:border-lm-dark-border dark:text-lm-dark-text-secondary dark:hover:bg-lm-dark-hover'"
            @click="setTheme(opt.value)"
          >
            <span class="text-lg">{{ opt.icon }}</span>
            <span>{{ opt.label }}</span>
          </button>
        </div>
      </div>

      <!-- 语言 -->
      <div>
        <label class="mb-1.5 block text-sm font-medium">语言</label>
        <select
          :value="settingsStore.settings.language"
          class="w-full rounded-lg border border-lm-border bg-lm-card px-3 py-2 text-sm text-lm-text dark:border-lm-dark-border dark:bg-lm-dark-card dark:text-lm-dark-text"
          @change="settingsStore.setLanguage(($event.target as HTMLSelectElement).value as Language)"
        >
          <option
            v-for="opt in languageOptions"
            :key="opt.value"
            :value="opt.value"
          >{{ opt.label }}</option>
        </select>
      </div>
    </section>

    <!-- ─── 其他设置 ─── -->
    <section class="lm-card">
      <h2 class="mb-4 text-base font-semibold">其他</h2>

      <!-- 规则库自动更新 -->
      <div class="mb-4 flex items-center justify-between">
        <div>
          <label class="text-sm font-medium">规则库自动更新</label>
          <p class="mt-0.5 text-xs text-lm-text-secondary dark:text-lm-dark-text-secondary">
            自动下载最新的软件迁移规则
          </p>
        </div>
        <button
          class="relative h-6 w-11 flex-shrink-0 rounded-full transition-colors"
          :class="settingsStore.settings.auto_update_rules ? 'bg-lm-primary dark:bg-lm-dark-primary' : 'bg-lm-border dark:bg-lm-dark-border'"
          @click="settingsStore.updateSetting('auto_update_rules', !settingsStore.settings.auto_update_rules)"
        >
          <span
            class="absolute top-0.5 h-5 w-5 rounded-full bg-white transition-transform"
            :class="settingsStore.settings.auto_update_rules ? 'translate-x-5' : 'translate-x-0.5'"
          />
        </button>
      </div>

      <!-- 开机自启动 -->
      <div class="flex items-center justify-between">
        <div>
          <label class="text-sm font-medium">开机自启动</label>
          <p class="mt-0.5 text-xs text-lm-text-secondary dark:text-lm-dark-text-secondary">
            系统启动时自动运行 LinkMover
          </p>
        </div>
        <button
          class="relative h-6 w-11 flex-shrink-0 rounded-full transition-colors"
          :class="settingsStore.settings.auto_start ? 'bg-lm-primary dark:bg-lm-dark-primary' : 'bg-lm-border dark:bg-lm-dark-border'"
          @click="settingsStore.updateSetting('auto_start', !settingsStore.settings.auto_start)"
        >
          <span
            class="absolute top-0.5 h-5 w-5 rounded-full bg-white transition-transform"
            :class="settingsStore.settings.auto_start ? 'translate-x-5' : 'translate-x-0.5'"
          />
        </button>
      </div>
    </section>

    <!-- ─── 关于 ─── -->
    <section class="lm-card">
      <h2 class="mb-3 text-base font-semibold">关于</h2>
      <div class="space-y-2 text-sm">
        <div class="flex justify-between">
          <span class="text-lm-text-secondary dark:text-lm-dark-text-secondary">应用名称</span>
          <span class="font-medium">LinkMover</span>
        </div>
        <div class="flex justify-between">
          <span class="text-lm-text-secondary dark:text-lm-dark-text-secondary">版本</span>
          <span class="font-mono font-medium">v{{ appVersion }}</span>
        </div>
        <div class="flex justify-between">
          <span class="text-lm-text-secondary dark:text-lm-dark-text-secondary">描述</span>
          <span class="text-right text-lm-text-secondary dark:text-lm-dark-text-secondary">智能磁盘迁移工具</span>
        </div>
      </div>

      <!-- 重置按钮 -->
      <div class="mt-4 border-t border-lm-border pt-4 dark:border-lm-dark-border">
        <button
          class="lm-btn-secondary text-xs text-lm-danger dark:text-lm-dark-danger"
          @click="settingsStore.resetToDefault()"
        >
          ↺ 恢复默认设置
        </button>
      </div>
    </section>
  </div>
</template>
