/**
 * LinkMover TypeScript 类型定义
 * 对应 src-tauri/src/models.rs 中的 Rust 数据结构
 * @author litiewang
 */

// ─── 规则库 ────────────────────────────────────────────

/** 规则库文件结构 (对应 RuleDatabase) */
export interface RuleDatabase {
  version: string
  rules: Rule[]
}

/** 单条迁移规则 (对应 Rule) */
export interface Rule {
  id: string
  name: string
  icon: string
  category: string
  paths: PlatformPaths
  safe_to_move: boolean
  need_stop_processes: string[]
  stop_command: PlatformCommand | null
  exclude_patterns: string[]
  min_size_mb: number
}

/** 平台路径 (对应 PlatformPaths) */
export interface PlatformPaths {
  windows: string[]
  macos: string[]
}

/** 平台命令 (对应 PlatformCommand) */
export interface PlatformCommand {
  windows: string
  macos: string
}

// ─── 扫描 ──────────────────────────────────────────────

/** 扫描状态枚举 (对应 ScanStatus, serde rename_all = "lowercase") */
export type ScanStatus = 'pending' | 'migrated' | 'occupied' | 'incompatible'

/** 扫描结果 (对应 ScanResult) */
export interface ScanResult {
  id: string
  name: string
  icon: string
  category: string
  source_path: string
  size_bytes: number
  size_formatted: string
  status: ScanStatus
  is_link: boolean
  link_target: string | null
  rule_id: string | null
  need_stop_processes: string[]
  safe_to_move: boolean
}

// ─── 磁盘 ──────────────────────────────────────────────

/** 磁盘信息 (对应 DiskInfo) */
export interface DiskInfo {
  drive_letter: string
  label: string
  total_bytes: number
  used_bytes: number
  free_bytes: number
  is_system: boolean
  disk_type: string
}

// ─── 进程 ──────────────────────────────────────────────

/** 进程信息 (对应 ProcessInfo) */
export interface ProcessInfo {
  name: string
  pid: number
}

// ─── 迁移 ──────────────────────────────────────────────

/** 迁移状态枚举 (对应 MigrationStatus, serde rename_all = "kebab-case") */
export type MigrationStatus =
  | 'queued'
  | 'copying'
  | 'verifying'
  | 'linking'
  | 'done'
  | 'failed'
  | 'rolled-back'

/** 日志级别 */
export type LogLevel = 'info' | 'warn' | 'error' | 'debug'

/** 日志条目 (对应 LogEntry) */
export interface LogEntry {
  timestamp: string
  level: string
  message: string
}

/** 迁移任务 (对应 MigrationTask) */
export interface MigrationTask {
  id: string
  scan_result_id: string
  source_path: string
  target_path: string
  size_bytes: number
  status: MigrationStatus
  progress: number
  copied_bytes: number
  speed_bytes_per_sec: number
  started_at: string
  completed_at: string | null
  logs: LogEntry[]
}

/** 迁移结果 (对应 MigrationResult) */
export interface MigrationResult {
  success: boolean
  source_path: string
  target_path: string
  message: string
  logs: LogEntry[]
}

/** 链接验证结果 (对应 VerifyResult) */
export interface VerifyResult {
  is_valid: boolean
  target_path: string
  link_type: LinkType | null
  message: string
}

/** 链接类型枚举 (对应 LinkType, serde rename_all = "lowercase") */
export type LinkType = 'junction' | 'symlink'

/** 已迁移项 (对应 MigratedItem) */
export interface MigratedItem {
  id: string
  name: string
  source_path: string
  target_path: string
  size_bytes: number
  link_type: LinkType
  migrated_at: string
}

/** 进度事件 (对应 ProgressEvent, 通过 Tauri event 发送到前端) */
export interface ProgressEvent {
  task_id: string
  name: string
  status: MigrationStatus
  progress: number
  copied_bytes: number
  total_bytes: number
  speed_bytes_per_sec: number
  current_file: string | null
  log: LogEntry | null
}

// ─── 批量迁移请求 ──────────────────────────────────────

/** 批量迁移请求 (对应 BatchMigrationRequest) */
export interface BatchMigrationRequest {
  items: BatchMigrationItem[]
}

/** 批量迁移中的单项 (对应 BatchMigrationItem) */
export interface BatchMigrationItem {
  id: string
  name: string
  source_path: string
  size_bytes: number
  rule_id: string | null
  need_stop_processes: string[]
}

// ─── 设置 ──────────────────────────────────────────────

/** 主题模式 */
export type ThemeMode = 'light' | 'dark' | 'system'

/** 自动扫描间隔选项 */
export type ScanInterval = 'startup' | 'daily' | 'manual'

/** 语言选项 */
export type Language = 'zh-CN' | 'en'

/** 应用设置 (对应需求说明书 2.6 节设置项) */
export interface AppSettings {
  /** 默认目标盘 */
  default_target_drive: string
  /** 目标目录命名模板, 支持 {software} {date} 变量 */
  target_dir_template: string
  /** 最小扫描大小 (MB) */
  min_scan_size_mb: number
  /** 迁移前自动备份 */
  auto_backup: boolean
  /** 迁移失败时暂停后续迁移 */
  pause_on_failure: boolean
  /** 自动扫描间隔 */
  auto_scan_interval: ScanInterval
  /** 规则库自动更新 */
  auto_update_rules: boolean
  /** 开机自启动 */
  auto_start: boolean
  /** 主题模式 */
  theme: ThemeMode
  /** 语言 */
  language: Language
}

/** 应用设置默认值 */
export const DEFAULT_SETTINGS: AppSettings = {
  default_target_drive: '',
  target_dir_template: '{drive}:\\LinkMover\\{software}',
  min_scan_size_mb: 100,
  auto_backup: false,
  pause_on_failure: true,
  auto_scan_interval: 'startup',
  auto_update_rules: true,
  auto_start: false,
  theme: 'system',
  language: 'zh-CN',
}
