use serde::{Deserialize, Serialize};

/// 规则库文件结构
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RuleDatabase {
    pub version: String,
    pub rules: Vec<Rule>,
}

/// 单条迁移规则
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Rule {
    pub id: String,
    pub name: String,
    pub icon: String,
    pub category: String,
    pub paths: PlatformPaths,
    pub safe_to_move: bool,
    pub need_stop_processes: Vec<String>,
    pub stop_command: Option<PlatformCommand>,
    pub exclude_patterns: Vec<String>,
    #[serde(rename = "minSizeMB")]
    pub min_size_mb: u64,
}

/// 平台路径
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlatformPaths {
    pub windows: Vec<String>,
    pub macos: Vec<String>,
}

/// 平台命令
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlatformCommand {
    pub windows: String,
    pub macos: String,
}

/// 扫描结果
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanResult {
    pub id: String,
    pub name: String,
    pub icon: String,
    pub category: String,
    pub source_path: String,
    pub size_bytes: u64,
    pub size_formatted: String,
    pub status: ScanStatus,
    pub is_link: bool,
    pub link_target: Option<String>,
    pub rule_id: Option<String>,
    pub need_stop_processes: Vec<String>,
    pub safe_to_move: bool,
}

/// 扫描状态
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum ScanStatus {
    Pending,
    Migrated,
    Occupied,
    Incompatible,
}

/// 磁盘信息
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiskInfo {
    pub drive_letter: String,
    pub label: String,
    pub total_bytes: u64,
    pub used_bytes: u64,
    pub free_bytes: u64,
    pub is_system: bool,
    pub disk_type: String,
}

/// 进程信息
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessInfo {
    pub name: String,
    pub pid: u32,
}

/// 迁移任务
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MigrationTask {
    pub id: String,
    pub scan_result_id: String,
    pub source_path: String,
    pub target_path: String,
    pub size_bytes: u64,
    pub status: MigrationStatus,
    pub progress: f64,
    pub copied_bytes: u64,
    pub speed_bytes_per_sec: u64,
    pub started_at: String,
    pub completed_at: Option<String>,
    pub logs: Vec<LogEntry>,
}

/// 迁移状态
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "kebab-case")]
pub enum MigrationStatus {
    Queued,
    Copying,
    Verifying,
    Linking,
    Done,
    Failed,
    RolledBack,
}

/// 日志条目
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LogEntry {
    pub timestamp: String,
    pub level: String,
    pub message: String,
}

/// 迁移结果
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MigrationResult {
    pub success: bool,
    pub source_path: String,
    pub target_path: String,
    pub message: String,
    pub logs: Vec<LogEntry>,
}

/// 已迁移项
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MigratedItem {
    pub id: String,
    pub name: String,
    pub source_path: String,
    pub target_path: String,
    pub size_bytes: u64,
    pub link_type: LinkType,
    pub migrated_at: String,
}

/// 链接类型
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum LinkType {
    Junction,
    Symlink,
}

/// 进度事件（通过 Tauri event 发送到前端）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProgressEvent {
    pub task_id: String,
    pub name: String,
    pub status: MigrationStatus,
    pub progress: f64,
    pub copied_bytes: u64,
    pub total_bytes: u64,
    pub speed_bytes_per_sec: u64,
    pub current_file: Option<String>,
    pub log: Option<LogEntry>,
}

/// 格式化字节大小为人类可读字符串
pub fn format_size(bytes: u64) -> String {
    const UNITS: &[&str] = &["B", "KB", "MB", "GB", "TB"];
    let mut size = bytes as f64;
    let mut unit_idx = 0;
    while size >= 1024.0 && unit_idx < UNITS.len() - 1 {
        size /= 1024.0;
        unit_idx += 1;
    }
    if unit_idx == 0 {
        format!("{} {}", bytes, UNITS[0])
    } else {
        format!("{:.2} {}", size, UNITS[unit_idx])
    }
}

/// 批量迁移请求
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchMigrationRequest {
    pub items: Vec<BatchMigrationItem>,
}

/// 批量迁移中的单项
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchMigrationItem {
    pub id: String,
    pub name: String,
    pub source_path: String,
    pub size_bytes: u64,
    pub rule_id: Option<String>,
    pub need_stop_processes: Vec<String>,
}

/// 恢复日志条目 — 在原子重命名前写入，成功后删除
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecoveryEntry {
    /// 源目录原始路径
    pub source: String,
    /// 备份路径 (source.linkmover_backup)
    pub backup: String,
    /// 目标路径（拷贝位置）
    pub target: String,
    /// 迁移名称
    pub name: String,
    /// 时间戳
    pub timestamp: String,
}

/// 恢复日志文件结构
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecoveryJournal {
    pub entries: Vec<RecoveryEntry>,
}

/// 恢复操作结果
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecoveryResult {
    pub source: String,
    pub backup: String,
    pub target: String,
    pub name: String,
    /// recovered: 已恢复原目录（迁移中断，已将 backup rename 回 source）
    /// completed: 迁移实际已完成，仅清理残留 backup
    /// stale: 日志过期（backup 不存在），已清理日志
    pub action: String,
    pub message: String,
}
