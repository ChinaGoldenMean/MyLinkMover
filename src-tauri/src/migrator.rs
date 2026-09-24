use std::path::{Path, PathBuf};
use std::time::Instant;

use chrono::Local;

use crate::linker::Linker;
use crate::models::*;
use crate::platform::Platform;
use crate::process_check::ProcessChecker;
use crate::scanner::Scanner;

/// 迁移引擎
pub struct Migrator;

/// 迁移错误
#[derive(Debug, thiserror::Error)]
pub enum MigrationError {
    #[error("进程占用: {0}")]
    ProcessOccupied(String),
    #[error("目标盘空间不足: 需要 {needed}, 可用 {available}")]
    InsufficientSpace { needed: u64, available: u64 },
    #[error("源目录不存在: {0}")]
    SourceNotFound(String),
    #[error("源目录已是链接")]
    AlreadyLink,
    #[error("拷贝失败: {0}")]
    CopyFailed(String),
    #[error("校验失败: 源大小 {source_size}, 目标大小 {target_size}")]
    VerificationFailed { source_size: u64, target_size: u64 },
    #[error("删除原目录失败: {0}")]
    DeleteFailed(String),
    #[error("创建链接失败: {0}")]
    LinkFailed(String),
    #[error("链接验证失败")]
    LinkVerificationFailed,
    #[error("回滚失败: {0}")]
    RollbackFailed(String),
    #[error("IO 错误: {0}")]
    IoError(String),
    #[error("不支持的目标磁盘类型")]
    UnsupportedDiskType,
}

impl Migrator {
    /// 迁移前置检查
    pub fn pre_check(
        source: &str,
        target_drive: &str,
        size_bytes: u64,
        need_stop_processes: &[String],
    ) -> Result<(), MigrationError> {
        let source_path = Path::new(source);

        // 1. 源目录存在
        if !source_path.exists() {
            return Err(MigrationError::SourceNotFound(source.to_string()));
        }

        // 2. 源目录不是链接
        if Platform::is_link(source_path) {
            return Err(MigrationError::AlreadyLink);
        }

        // 3. 进程检测
        let running = ProcessChecker::check_running(need_stop_processes);
        if !running.is_empty() {
            let names: Vec<String> = running.iter().map(|p| p.name.clone()).collect();
            return Err(MigrationError::ProcessOccupied(names.join(", ")));
        }

        // 4. 目标盘空间检查（需要 1.1 倍余量）
        let disks = Platform::list_disks();
        if let Some(disk) = disks.iter().find(|d| d.drive_letter == target_drive) {
            let needed = (size_bytes as f64 * 1.1) as u64;
            if disk.free_bytes < needed {
                return Err(MigrationError::InsufficientSpace {
                    needed,
                    available: disk.free_bytes,
                });
            }
        }

        Ok(())
    }

    /// 执行单个迁移
    pub fn migrate(
        source: &str,
        target: &str,
        name: &str,
    ) -> Result<MigrationResult, MigrationError> {
        let mut logs = Vec::new();
        let source_path = PathBuf::from(source);
        let target_path = PathBuf::from(target);

        Self::log(&mut logs, "INFO", &format!("开始迁移 {}", name));

        // Step 1: 计算源目录大小
        let source_size = Scanner::calculate_dir_size(&source_path);
        Self::log(
            &mut logs,
            "INFO",
            &format!("源目录大小: {}", format_size(source_size)),
        );

        // Step 2: 创建目标目录的父目录
        if let Some(parent) = target_path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|e| MigrationError::IoError(e.to_string()))?;
        }

        // Step 3: 拷贝数据
        Self::log(
            &mut logs,
            "INFO",
            &format!("拷贝 {} → {} ({})", source, target, format_size(source_size)),
        );

        let copy_start = Instant::now();
        if let Err(e) = Self::copy_data(&source_path, &target_path) {
            Self::log(&mut logs, "ERROR", &format!("拷贝失败: {}", e));
            // 回滚：清理目标目录残留文件
            let _ = Self::rollback_copy(&target_path, &mut logs);
            return Err(e);
        }
        let copy_elapsed = copy_start.elapsed();
        let speed = if copy_elapsed.as_secs() > 0 {
            source_size / copy_elapsed.as_secs()
        } else {
            0
        };
        Self::log(
            &mut logs,
            "INFO",
            &format!(
                "拷贝完成，耗时 {:?}，平均速度 {}/s",
                copy_elapsed,
                format_size(speed)
            ),
        );

        // Step 4: 校验目标
        let target_size = Scanner::calculate_dir_size(&target_path);
        let size_diff = if source_size > target_size {
            source_size - target_size
        } else {
            target_size - source_size
        };
        let tolerance = (source_size as f64 * 0.01) as u64; // 1% 误差容忍

        if size_diff > tolerance {
            // 校验失败，回滚
            Self::log(
                &mut logs,
                "ERROR",
                &format!("校验失败: 源 {} vs 目标 {}", format_size(source_size), format_size(target_size)),
            );
            Self::rollback_copy(&target_path, &mut logs)?;
            return Err(MigrationError::VerificationFailed {
                source_size,
                target_size,
            });
        }

        Self::log(
            &mut logs,
            "INFO",
            &format!("校验通过: 大小匹配 ({} = {})", format_size(source_size), format_size(target_size)),
        );

        // Step 5: 切换链接
        // 5a. 原子重命名原目录为备份（避免 remove_dir_all 部分删除导致数据丢失）
        let backup_path = PathBuf::from(format!(
            "{}.linkmover_backup",
            source_path.to_string_lossy()
        ));
        // 清理可能残留的旧备份
        if backup_path.exists() {
            let _ = std::fs::remove_dir_all(&backup_path);
        }

        // 写入恢复日志（在原子重命名之前，确保崩溃后可恢复）
        if let Err(e) = Self::append_recovery_journal(&RecoveryEntry {
            source: source.to_string(),
            backup: backup_path.to_string_lossy().to_string(),
            target: target.to_string(),
            name: name.to_string(),
            timestamp: Local::now().format("%Y-%m-%d %H:%M:%S").to_string(),
        }) {
            log::error!("写入恢复日志失败: source={}, error={}", source, e);
        }

        Self::log(
            &mut logs,
            "INFO",
            &format!("重命名原目录 {} → 备份", source),
        );
        if let Err(e) = std::fs::rename(&source_path, &backup_path) {
            // 重命名失败 — 原目录 100% 完整，目标有已验证的拷贝
            Self::log(
                &mut logs,
                "ERROR",
                &format!(
                    "重命名原目录失败: {}。数据已完整拷贝到目标 {}，原目录未受影响。",
                    e, target
                ),
            );
            return Err(MigrationError::DeleteFailed(format!(
                "无法重命名原目录（可能被进程占用）: {}。数据已安全拷贝到 {}，请关闭占用程序后重试。",
                e, target
            )));
        }

        // 5b. 创建链接
        let _link_type = match Linker::create_link(&source_path, &target_path) {
            Ok(lt) => {
                Self::log(
                    &mut logs,
                    "INFO",
                    &format!("创建链接: {} → {}", source, target),
                );
                lt
            }
            Err(e) => {
                // 链接创建失败 — 将备份重命名回原路径，清理目标
                Self::log(&mut logs, "ERROR", &format!("创建链接失败: {}", e));
                if let Err(re) = std::fs::rename(&backup_path, &source_path) {
                    Self::log(
                        &mut logs,
                        "ERROR",
                        &format!(
                            "恢复原目录失败: {}。数据备份在: {}，目标拷贝在: {}",
                            re,
                            backup_path.display(),
                            target
                        ),
                    );
                    return Err(MigrationError::RollbackFailed(format!(
                        "链接创建失败且恢复原目录也失败: {}。数据备份在: {}，目标拷贝在: {}",
                        re,
                        backup_path.display(),
                        target
                    )));
                }
                let _ = Self::rollback_copy(&target_path, &mut logs);
                // 回滚成功，删除恢复日志
                let _ = Self::remove_recovery_journal_entry(source);
                return Err(MigrationError::LinkFailed(e));
            }
        };

        // 5c. 验证链接
        if !Linker::verify_link(&source_path) {
            Self::log(&mut logs, "ERROR", "链接验证失败");
            // 删除坏链接，将备份恢复回原路径
            let _ = Linker::remove_link(&source_path);
            if let Err(re) = std::fs::rename(&backup_path, &source_path) {
                Self::log(
                    &mut logs,
                    "ERROR",
                    &format!(
                        "恢复原目录失败: {}。数据备份在: {}，目标拷贝在: {}",
                        re,
                        backup_path.display(),
                        target
                    ),
                );
                return Err(MigrationError::RollbackFailed(format!(
                    "链接验证失败且恢复原目录也失败: {}。数据备份在: {}，目标拷贝在: {}",
                    re,
                    backup_path.display(),
                    target
                )));
            }
            let _ = Self::rollback_copy(&target_path, &mut logs);
            // 回滚成功，删除恢复日志
            let _ = Self::remove_recovery_journal_entry(source);
            return Err(MigrationError::LinkVerificationFailed);
        }

        // 5d. 链接验证通过，清理备份目录
        Self::log(&mut logs, "INFO", "验证通过: 链接可读");
        if let Err(e) = Self::delete_dir(&backup_path) {
            Self::log(
                &mut logs,
                "WARN",
                &format!(
                    "清理备份目录失败: {}，可手动删除: {}（不影响迁移结果）",
                    e,
                    backup_path.display()
                ),
            );
        }

        // 迁移完全成功，删除恢复日志
        let _ = Self::remove_recovery_journal_entry(source);

        Self::log(&mut logs, "INFO", &format!("✅ {} 迁移成功", name));

        Ok(MigrationResult {
            success: true,
            source_path: source.to_string(),
            target_path: target.to_string(),
            message: format!("{} 迁移成功", name),
            logs,
        })
    }

    /// 还原已迁移项
    pub fn restore(link_path: &str, target_path: &str, name: &str) -> Result<(), MigrationError> {
        let mut logs = Vec::new();
        let link = PathBuf::from(link_path);
        let target = PathBuf::from(target_path);

        Self::log(&mut logs, "INFO", &format!("开始还原 {}", name));

        // 1. 删除链接
        Self::log(&mut logs, "INFO", &format!("删除链接 {}", link_path));
        Linker::remove_link(&link)
            .map_err(|e| MigrationError::LinkFailed(e))?;

        // 2. 拷贝数据回原路径
        Self::log(
            &mut logs,
            "INFO",
            &format!("拷贝 {} → {}", target_path, link_path),
        );
        Self::copy_data(&target, &link)?;

        // 3. 校验
        let target_size = Scanner::calculate_dir_size(&target);
        let restored_size = Scanner::calculate_dir_size(&link);
        let diff = if target_size > restored_size {
            target_size - restored_size
        } else {
            restored_size - target_size
        };
        let tolerance = (target_size as f64 * 0.01) as u64;
        if diff > tolerance {
            return Err(MigrationError::VerificationFailed {
                source_size: target_size,
                target_size: restored_size,
            });
        }

        // 4. 删除目标目录
        Self::log(&mut logs, "INFO", &format!("删除目标目录 {}", target_path));
        Self::delete_dir(&target)?;

        Self::log(&mut logs, "INFO", &format!("✅ {} 还原成功", name));
        Ok(())
    }

    /// 拷贝数据
    /// Windows: robocopy /E /COPYALL /R:1 /W:1 /XJ
    /// macOS: ditto
    /// Fallback: std::fs 递归拷贝
    fn copy_data(source: &Path, target: &Path) -> Result<(), MigrationError> {
        #[cfg(target_os = "windows")]
        {
            // 尝试使用 robocopy
            let output = std::process::Command::new("robocopy")
                .args([
                    &source.to_string_lossy(),
                    &target.to_string_lossy(),
                    "/E",
                    "/COPYALL",
                    "/R:1",
                    "/W:1",
                    "/XJ",
                    "/NFL",
                    "/NDL",
                ])
                .output();

            match output {
                Ok(o) => {
                    // robocopy 返回码 0-7 均为成功
                    let code = o.status.code().unwrap_or(1);
                    if code <= 7 {
                        return Ok(());
                    }
                    log::warn!(
                        "robocopy 返回码 {} 超过阈值，fallback 到递归拷贝: {} → {}",
                        code,
                        source.display(),
                        target.display()
                    );
                }
                Err(e) => {
                    log::warn!("robocopy 执行失败，fallback 到递归拷贝: {}", e);
                }
            }
            // robocopy 失败则 fallback 到递归拷贝
        }

        #[cfg(target_os = "macos")]
        {
            let output = std::process::Command::new("ditto")
                .args([&source.to_string_lossy(), &target.to_string_lossy()])
                .output();

            match output {
                Ok(o) => {
                    if o.status.success() {
                        return Ok(());
                    }
                    log::warn!(
                        "ditto 执行失败，fallback 到递归拷贝: {} → {}",
                        source.display(),
                        target.display()
                    );
                }
                Err(e) => {
                    log::warn!("ditto 执行失败，fallback 到递归拷贝: {}", e);
                }
            }
            // ditto 失败则 fallback
        }

        // 通用递归拷贝 fallback
        Self::recursive_copy(source, target)
    }

    /// 递归拷贝（跨平台 fallback）
    fn recursive_copy(source: &Path, target: &Path) -> Result<(), MigrationError> {
        if !target.exists() {
            std::fs::create_dir_all(target)
                .map_err(|e| MigrationError::IoError(e.to_string()))?;
        }

        for entry in walkdir::WalkDir::new(source)
            .into_iter()
            .filter_map(|e| e.ok())
        {
            let relative = entry.path().strip_prefix(source).unwrap();
            let dest = target.join(relative);

            if entry.file_type().is_dir() {
                std::fs::create_dir_all(&dest)
                    .map_err(|e| MigrationError::IoError(e.to_string()))?;
            } else if entry.file_type().is_file() {
                std::fs::copy(entry.path(), &dest)
                    .map_err(|e| MigrationError::CopyFailed(e.to_string()))?;
            }
        }

        Ok(())
    }

    /// 删除目录
    fn delete_dir(path: &Path) -> Result<(), MigrationError> {
        std::fs::remove_dir_all(path)
            .map_err(|e| MigrationError::DeleteFailed(e.to_string()))
    }

    /// 回滚：拷贝阶段失败，删除目标目录
    fn rollback_copy(target: &Path, logs: &mut Vec<LogEntry>) -> Result<(), MigrationError> {
        Self::log(logs, "INFO", "回滚: 删除目标目录");
        if target.exists() {
            std::fs::remove_dir_all(target)
                .map_err(|e| MigrationError::RollbackFailed(e.to_string()))?;
        }
        Self::log(logs, "INFO", "回滚完成，原目录未受影响");
        Ok(())
    }

    /// 回滚：链接创建失败，把目标数据搬回原路径
    fn rollback_link(
        source: &Path,
        target: &Path,
        logs: &mut Vec<LogEntry>,
    ) -> Result<(), MigrationError> {
        Self::log(logs, "INFO", "回滚: 将数据恢复到原位置");

        // 删除可能创建的链接
        if source.exists() {
            Linker::remove_link(source)
                .map_err(|e| MigrationError::RollbackFailed(e.to_string()))?;
        }

        // 把目标数据搬回原路径
        if target.exists() {
            Self::copy_data(target, source)
                .map_err(|e| MigrationError::RollbackFailed(e.to_string()))?;
            std::fs::remove_dir_all(target)
                .map_err(|e| MigrationError::RollbackFailed(e.to_string()))?;
        }

        Self::log(logs, "INFO", "回滚完成");
        Ok(())
    }

    // -----------------------------------------------------------------------
    // 崩溃恢复机制
    // -----------------------------------------------------------------------

    /// 恢复日志文件路径（系统临时目录下）
    fn recovery_journal_path() -> PathBuf {
        std::env::temp_dir().join("linkmover_recovery.json")
    }

    /// 读取恢复日志
    fn read_recovery_journal() -> RecoveryJournal {
        let path = Self::recovery_journal_path();
        if !path.exists() {
            return RecoveryJournal { entries: vec![] };
        }
        match std::fs::read_to_string(&path) {
            Ok(content) => serde_json::from_str(&content).unwrap_or(RecoveryJournal {
                entries: vec![],
            }),
            Err(_) => RecoveryJournal { entries: vec![] },
        }
    }

    /// 写入恢复日志（追加一条条目）
    fn append_recovery_journal(entry: &RecoveryEntry) -> std::io::Result<()> {
        let mut journal = Self::read_recovery_journal();
        journal.entries.push(entry.clone());
        let path = Self::recovery_journal_path();
        let content = serde_json::to_string_pretty(&journal)?;
        std::fs::write(&path, content)
    }

    /// 从恢复日志中删除指定 source 的条目
    fn remove_recovery_journal_entry(source: &str) -> std::io::Result<()> {
        let mut journal = Self::read_recovery_journal();
        journal.entries.retain(|e| e.source != source);
        let path = Self::recovery_journal_path();
        if journal.entries.is_empty() {
            // 没有条目了，删除整个文件
            if path.exists() {
                std::fs::remove_file(&path)?;
            }
        } else {
            let content = serde_json::to_string_pretty(&journal)?;
            std::fs::write(&path, content)?;
        }
        Ok(())
    }

    /// 启动时检查并自动恢复中断的迁移
    ///
    /// 逻辑：
    /// - backup 不存在 → 日志过期，直接清理
    /// - backup 存在 + source 是有效链接 → 迁移实际已完成，仅清理 backup
    /// - backup 存在 + source 不存在 → 迁移中断在 5a/5b 之间，rename backup → source 恢复
    /// - backup 存在 + source 是普通目录 → 用户可能手动恢复了，删除 backup，WARN
    /// - backup 存在 + source 是坏链接 → 删坏链接，rename backup → source
    pub fn check_and_recover() -> Vec<RecoveryResult> {
        let journal = Self::read_recovery_journal();
        if journal.entries.is_empty() {
            return vec![];
        }

        log::warn!(
            "检测到 {} 条未完成的迁移恢复日志，开始自动恢复...",
            journal.entries.len()
        );

        let mut results = vec![];

        for entry in &journal.entries {
            let backup = PathBuf::from(&entry.backup);
            let source = PathBuf::from(&entry.source);
            let target = PathBuf::from(&entry.target);

            // 情况 1: backup 不存在 → 日志过期
            if !backup.exists() {
                results.push(RecoveryResult {
                    source: entry.source.clone(),
                    backup: entry.backup.clone(),
                    target: entry.target.clone(),
                    name: entry.name.clone(),
                    action: "stale".to_string(),
                    message: "恢复日志过期（备份目录不存在），已清理日志".to_string(),
                });
                continue;
            }

            // 情况 2: backup 存在 + source 是有效链接 → 迁移已完成
            if source.exists() && Platform::is_link(&source) && Linker::verify_link(&source) {
                // 删除残留 backup
                match std::fs::remove_dir_all(&backup) {
                    Ok(_) => {
                        results.push(RecoveryResult {
                            source: entry.source.clone(),
                            backup: entry.backup.clone(),
                            target: entry.target.clone(),
                            name: entry.name.clone(),
                            action: "completed".to_string(),
                            message: "迁移在崩溃前已完成，已清理残留备份".to_string(),
                        });
                    }
                    Err(e) => {
                        results.push(RecoveryResult {
                            source: entry.source.clone(),
                            backup: entry.backup.clone(),
                            target: entry.target.clone(),
                            name: entry.name.clone(),
                            action: "completed".to_string(),
                            message: format!(
                                "迁移已完成但清理备份失败: {}，可手动删除: {}",
                                e,
                                backup.display()
                            ),
                        });
                    }
                }
                continue;
            }

            // 情况 3: backup 存在 + source 不存在 → 迁移中断，恢复
            if !source.exists() {
                match std::fs::rename(&backup, &source) {
                    Ok(_) => {
                        // 同时清理目标拷贝（如果存在）
                        if target.exists() {
                            let _ = std::fs::remove_dir_all(&target);
                        }
                        results.push(RecoveryResult {
                            source: entry.source.clone(),
                            backup: entry.backup.clone(),
                            target: entry.target.clone(),
                            name: entry.name.clone(),
                            action: "recovered".to_string(),
                            message: "迁移中断已恢复：备份目录已重命名回原路径".to_string(),
                        });
                    }
                    Err(e) => {
                        results.push(RecoveryResult {
                            source: entry.source.clone(),
                            backup: entry.backup.clone(),
                            target: entry.target.clone(),
                            name: entry.name.clone(),
                            action: "manual".to_string(),
                            message: format!(
                                "自动恢复失败: {}。请手动将 {} 重命名为 {}",
                                e,
                                backup.display(),
                                source.display()
                            ),
                        });
                    }
                }
                continue;
            }

            // 情况 4: backup 存在 + source 是坏链接 → 删链接，恢复
            if source.exists() && Platform::is_link(&source) && !Linker::verify_link(&source) {
                let _ = Linker::remove_link(&source);
                match std::fs::rename(&backup, &source) {
                    Ok(_) => {
                        if target.exists() {
                            let _ = std::fs::remove_dir_all(&target);
                        }
                        results.push(RecoveryResult {
                            source: entry.source.clone(),
                            backup: entry.backup.clone(),
                            target: entry.target.clone(),
                            name: entry.name.clone(),
                            action: "recovered".to_string(),
                            message: "迁移中断已恢复：已删除坏链接并恢复原目录".to_string(),
                        });
                    }
                    Err(e) => {
                        results.push(RecoveryResult {
                            source: entry.source.clone(),
                            backup: entry.backup.clone(),
                            target: entry.target.clone(),
                            name: entry.name.clone(),
                            action: "manual".to_string(),
                            message: format!(
                                "自动恢复失败: {}。请手动删除链接 {} 并将 {} 重命名回原路径",
                                e,
                                source.display(),
                                backup.display()
                            ),
                        });
                    }
                }
                continue;
            }

            // 情况 5: backup 存在 + source 是普通目录 → 用户可能手动恢复了
            results.push(RecoveryResult {
                source: entry.source.clone(),
                backup: entry.backup.clone(),
                target: entry.target.clone(),
                name: entry.name.clone(),
                action: "manual".to_string(),
                message: format!(
                    "原目录已存在（可能已手动恢复）。备份在: {}，可确认后手动删除",
                    backup.display()
                ),
            });
        }

        // 清理恢复日志文件
        let journal_path = Self::recovery_journal_path();
        if journal_path.exists() {
            let _ = std::fs::remove_file(&journal_path);
        }

        log::info!("崩溃恢复检查完成，共处理 {} 条记录", results.len());
        results
    }

    /// 添加日志
    fn log(logs: &mut Vec<LogEntry>, level: &str, message: &str) {
        logs.push(LogEntry {
            timestamp: Local::now().format("%Y-%m-%d %H:%M:%S").to_string(),
            level: level.to_string(),
            message: message.to_string(),
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_migrate_nonexistent_source() {
        let result = Migrator::migrate(
            "/nonexistent/source/path/12345",
            "/tmp/target_12345",
            "Test",
        );
        assert!(result.is_err());
    }

    #[test]
    fn test_pre_check_nonexistent_source() {
        let result = Migrator::pre_check(
            "/nonexistent/path/12345",
            "D:",
            1000,
            &[],
        );
        assert!(result.is_err());
    }

    #[test]
    fn test_recursive_copy() {
        let temp = tempfile::tempdir().unwrap();
        let src = temp.path().join("src");
        let dst = temp.path().join("dst");

        std::fs::create_dir(&src).unwrap();
        std::fs::write(src.join("a.txt"), "hello").unwrap();
        let sub = src.join("sub");
        std::fs::create_dir(&sub).unwrap();
        std::fs::write(sub.join("b.txt"), "world").unwrap();

        Migrator::recursive_copy(&src, &dst).unwrap();

        assert!(dst.join("a.txt").exists());
        assert!(dst.join("sub/b.txt").exists());
        assert_eq!(
            std::fs::read_to_string(dst.join("a.txt")).unwrap(),
            "hello"
        );
    }

    #[cfg(windows)]
    #[test]
    fn test_full_migrate_windows_cross_drive() {
        // 跨盘迁移测试：C:\LinkMoverTest\testdir → E:\LinkMover\testdir
        let src = r"C:\LinkMoverTest\testdir";
        let dst = r"E:\LinkMover\testdir";

        // 确保测试源目录存在
        std::fs::create_dir_all(src).unwrap();
        std::fs::write(std::path::Path::new(src).join("file1.txt"), "test content file 1").unwrap();
        std::fs::write(std::path::Path::new(src).join("file2.txt"), "test content file 2").unwrap();

        // 清理可能残留的目标
        if std::path::Path::new(dst).exists() {
            let _ = std::fs::remove_dir_all(dst);
        }

        // 执行迁移
        let result = Migrator::migrate(src, dst, "testdir");
        assert!(result.is_ok(), "跨盘迁移应该成功: {:?}", result.err());

        // 验证目标盘有实际文件
        assert!(
            std::path::Path::new(dst).join("file1.txt").exists(),
            "目标盘应该有 file1.txt"
        );
        assert!(
            std::path::Path::new(dst).join("file2.txt").exists(),
            "目标盘应该有 file2.txt"
        );
        assert_eq!(
            std::fs::read_to_string(std::path::Path::new(dst).join("file1.txt")).unwrap(),
            "test content file 1",
            "目标文件内容应该正确"
        );

        // 验证源路径变为 Junction
        assert!(
            Platform::is_link(std::path::Path::new(src)),
            "源路径应该变为 Junction 链接"
        );

        // 验证通过 Junction 仍可访问文件
        assert_eq!(
            std::fs::read_to_string(std::path::Path::new(src).join("file1.txt")).unwrap(),
            "test content file 1",
            "通过 Junction 应该能读取文件"
        );

        // 清理：还原（删除 Junction，拷贝回数据，删除目标）
        let restore_result = Migrator::restore(src, dst, "testdir");
        assert!(restore_result.is_ok(), "还原应该成功: {:?}", restore_result.err());

        // 验证还原后源不再是链接
        assert!(
            !Platform::is_link(std::path::Path::new(src)),
            "还原后源路径不应该再是链接"
        );
        // 验证文件内容仍在
        assert_eq!(
            std::fs::read_to_string(std::path::Path::new(src).join("file1.txt")).unwrap(),
            "test content file 1",
            "还原后文件内容应该正确"
        );
        // 目标应该被删除
        assert!(
            !std::path::Path::new(dst).exists(),
            "还原后目标目录应该被删除"
        );
    }

    #[cfg(unix)]
    #[test]
    fn test_full_migrate_and_restore() {
        let temp = tempfile::tempdir().unwrap();
        let src = temp.path().join("source_dir");
        let dst = temp.path().join("target_dir");

        // 创建源目录
        std::fs::create_dir(&src).unwrap();
        std::fs::write(src.join("test.txt"), "test content").unwrap();

        // 迁移
        let result = Migrator::migrate(
            &src.to_string_lossy(),
            &dst.to_string_lossy(),
            "TestDir",
        );
        assert!(result.is_ok(), "迁移应该成功: {:?}", result);

        // 验证源现在是链接
        assert!(Platform::is_link(&src));
        // 验证内容可通过链接访问
        assert_eq!(
            std::fs::read_to_string(src.join("test.txt")).unwrap(),
            "test content"
        );

        // 还原
        let restore_result = Migrator::restore(
            &src.to_string_lossy(),
            &dst.to_string_lossy(),
            "TestDir",
        );
        assert!(restore_result.is_ok(), "还原应该成功: {:?}", restore_result);

        // 验证源不再是链接
        assert!(!Platform::is_link(&src));
        // 验证内容仍在
        assert_eq!(
            std::fs::read_to_string(src.join("test.txt")).unwrap(),
            "test content"
        );
        // 目标应该被删除
        assert!(!dst.exists());
    }
}
