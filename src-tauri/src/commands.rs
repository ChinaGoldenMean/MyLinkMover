//! Tauri 命令层
//!
//! 所有 `#[tauri::command]` 函数集中在此模块。
//! 前端通过 `invoke("command_name", payload)` 调用。
//!
//! @author litiewang

use std::path::PathBuf;

use tauri::{AppHandle, Emitter};

use crate::linker::Linker;
use crate::migrator::Migrator;
use crate::models::{
    BatchMigrationRequest, DiskInfo, MigratedItem, MigrationResult, ProcessInfo, ProgressEvent,
    RecoveryResult, ScanResult,
};
use crate::platform::Platform;
use crate::process_check::ProcessChecker;
use crate::scanner::Scanner;

// ---------------------------------------------------------------------------
// 0. open_in_explorer — 在文件资源管理器中打开目录
// ---------------------------------------------------------------------------

/// 在系统文件资源管理器中打开指定目录。
///
/// 前端调用: `invoke("open_in_explorer", { path })`
#[tauri::command]
pub fn open_in_explorer(path: String) -> Result<bool, String> {
    log::info!("打开资源管理器: {}", path);

    let p = PathBuf::from(&path);
    if !p.exists() {
        return Err(format!("路径不存在: {}", path));
    }

    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer.exe")
            .arg(&path)
            .spawn()
            .map_err(|e| format!("无法打开资源管理器: {}", e))?;
        return Ok(true);
    }

    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&path)
            .spawn()
            .map_err(|e| format!("无法打开 Finder: {}", e))?;
        return Ok(true);
    }

    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(&path)
            .spawn()
            .map_err(|e| format!("无法打开文件管理器: {}", e))?;
        return Ok(true);
    }

    #[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
    {
        Err("不支持当前操作系统".to_string())
    }
}

// ---------------------------------------------------------------------------
// 1. scan_directories — 扫描可迁移目录
// ---------------------------------------------------------------------------

/// 扫描所有规则匹配的目录，返回可迁移项列表。
///
/// 前端调用: `invoke("scan_directories")`
///
/// 使用 `async` + `tokio::task::spawn_blocking` 在后台线程执行扫描，
/// 避免阻塞 Tauri 主线程导致 UI 无响应。
#[tauri::command]
pub async fn scan_directories() -> Result<Vec<ScanResult>, String> {
    log::info!("开始扫描目录");
    let results = tokio::task::spawn_blocking(|| {
        let scanner = Scanner::new();
        scanner.scan()
    })
    .await
    .map_err(|e| format!("扫描线程异常: {}", e))?;
    log::info!("扫描完成，找到 {} 个可迁移项", results.len());
    Ok(results)
}

// ---------------------------------------------------------------------------
// 2. migrate_directory — 迁移单个目录
// ---------------------------------------------------------------------------

/// 迁移单个目录到目标盘。
///
/// 前端调用: `invoke("migrate_directory", { sourcePath, targetDrive, name })`
///
/// 使用 `async` + `tokio::task::spawn_blocking` 在后台线程执行迁移，
/// 避免阻塞 Tauri 主线程导致 UI 冻结/闪退。
#[tauri::command]
pub async fn migrate_directory(
    source_path: String,
    target_drive: String,
    name: String,
) -> Result<MigrationResult, String> {
    log::info!("开始迁移: {} → {}:{}", name, target_drive, source_path);

    let name_for_log = name.clone();
    // 将所有同步阻塞操作放到 spawn_blocking 中执行
    let result = tokio::task::spawn_blocking(move || {
        // 构建目标路径 — 从 source_path 提取末尾目录名作为文件夹名（纯英文）
        let folder_name = PathBuf::from(&source_path)
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or(name.clone());
        let target_path = Platform::build_target_path(&target_drive, &folder_name);
        let target_str = target_path.to_string_lossy().to_string();

        // 前置检查：计算源目录大小
        let source_size = Scanner::calculate_dir_size(&PathBuf::from(&source_path));

        // 获取需要停止的进程列表（从规则库查找）
        let scanner = Scanner::new();
        let need_stop_processes: Vec<String> = scanner
            .rules()
            .rules
            .iter()
            .find(|r| {
                r.paths.windows.iter().any(|p| {
                    Platform::expand_path(p)
                        .map(|ep| ep.to_string_lossy().to_string() == source_path)
                        .unwrap_or(false)
                }) || r.paths.macos.iter().any(|p| {
                    Platform::expand_path(p)
                        .map(|ep| ep.to_string_lossy().to_string() == source_path)
                        .unwrap_or(false)
                })
            })
            .map(|r| r.need_stop_processes.clone())
            .unwrap_or_default();

        // 执行前置检查
        if let Err(e) = Migrator::pre_check(
            &source_path,
            &target_drive,
            source_size,
            &need_stop_processes,
        ) {
            return Err(format!("前置检查失败: {}", e));
        }

        // 执行迁移
        Migrator::migrate(&source_path, &target_str, &name)
            .map_err(|e| format!("迁移失败: {}", e))
    })
    .await
    .map_err(|e| format!("迁移线程异常: {}", e))?;

    match &result {
        Ok(_) => log::info!("迁移成功: {}", name_for_log),
        Err(msg) => log::error!("{}", msg),
    }

    result
}

// ---------------------------------------------------------------------------
// 3. migrate_directory_batch — 批量迁移（带进度事件）
// ---------------------------------------------------------------------------

/// 批量迁移多个目录到指定目标盘。
///
/// 通过 Tauri event 向前端发送 `progress` 事件，实时报告每个项的迁移进度。
///
/// 前端调用: `invoke("migrate_directory_batch", { request, targetDrive })`
/// 前端监听: `listen("progress", handler)`
#[tauri::command]
pub async fn migrate_directory_batch(
    app: AppHandle,
    request: BatchMigrationRequest,
    target_drive: String,
) -> Result<Vec<MigrationResult>, String> {
    log::info!(
        "开始批量迁移: {} 个项目 → {}",
        request.items.len(),
        target_drive
    );

    let total = request.items.len();
    let mut results = Vec::with_capacity(total);

    for (index, item) in request.items.into_iter().enumerate() {
        let task_id = item.id.clone();
        let item_name = item.name.clone();

        // 发送 "queued" 进度事件
        emit_progress(
            &app,
            &task_id,
            &item_name,
            "queued",
            0.0,
            0,
            item.size_bytes,
            0,
            None,
            None,
        );

        // 构建目标路径 — 从 source_path 提取末尾目录名作为文件夹名（纯英文）
        let folder_name = PathBuf::from(&item.source_path)
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| item.name.clone());
        let target_path = Platform::build_target_path(&target_drive, &folder_name);
        let target_str = target_path.to_string_lossy().to_string();

        // 前置检查
        if let Err(e) = Migrator::pre_check(
            &item.source_path,
            &target_drive,
            item.size_bytes,
            &item.need_stop_processes,
        ) {
            let error_msg = format!("前置检查失败: {}", e);
            log::error!("[{}] {}", item_name, error_msg);

            emit_progress(
                &app,
                &task_id,
                &item_name,
                "failed",
                0.0,
                0,
                item.size_bytes,
                0,
                None,
                Some(&error_msg),
            );

            results.push(MigrationResult {
                success: false,
                source_path: item.source_path.clone(),
                target_path: target_str.clone(),
                message: error_msg,
                logs: vec![],
            });
            continue;
        }

        // 发送 "copying" 进度事件
        let overall_progress = (index as f64 / total as f64) * 100.0;
        emit_progress(
            &app,
            &task_id,
            &item_name,
            "copying",
            overall_progress,
            0,
            item.size_bytes,
            0,
            None,
            None,
        );

        // 执行迁移 — 使用 spawn_blocking 避免阻塞 async runtime
        let src = item.source_path.clone();
        let tgt = target_str.clone();
        let nm = item_name.clone();
        let migrate_result = tokio::task::spawn_blocking(move || {
            Migrator::migrate(&src, &tgt, &nm)
        })
        .await
        .map_err(|e| format!("迁移线程异常: {}", e));

        match migrate_result {
            Ok(Ok(result)) => {
                // 发送 "done" 进度事件
                let done_progress = ((index + 1) as f64 / total as f64) * 100.0;
                emit_progress(
                    &app,
                    &task_id,
                    &item_name,
                    "done",
                    done_progress,
                    item.size_bytes,
                    item.size_bytes,
                    0,
                    None,
                    None,
                );
                log::info!("[{}/{}] {} 迁移成功", index + 1, total, item_name);
                results.push(result);
            }
            Ok(Err(e)) => {
                let error_msg = format!("迁移失败: {}", e);
                log::error!("[{}/{}] {}", index + 1, total, error_msg);

                emit_progress(
                    &app,
                    &task_id,
                    &item_name,
                    "failed",
                    overall_progress,
                    0,
                    item.size_bytes,
                    0,
                    None,
                    Some(&error_msg),
                );

                results.push(MigrationResult {
                    success: false,
                    source_path: item.source_path.clone(),
                    target_path: target_str.clone(),
                    message: error_msg,
                    logs: vec![],
                });
            }
            Err(e) => {
                let error_msg = format!("迁移线程异常: {}", e);
                log::error!("[{}/{}] {}", index + 1, total, error_msg);

                emit_progress(
                    &app,
                    &task_id,
                    &item_name,
                    "failed",
                    overall_progress,
                    0,
                    item.size_bytes,
                    0,
                    None,
                    Some(&error_msg),
                );

                results.push(MigrationResult {
                    success: false,
                    source_path: item.source_path.clone(),
                    target_path: target_str.clone(),
                    message: error_msg,
                    logs: vec![],
                });
            }
        }
    }

    let success_count = results.iter().filter(|r| r.success).count();
    log::info!(
        "批量迁移完成: {}/{} 成功",
        success_count,
        total
    );

    Ok(results)
}

// ---------------------------------------------------------------------------
// 4. check_processes — 检查进程占用
// ---------------------------------------------------------------------------

/// 检查指定进程名列表中哪些正在运行。
///
/// 前端调用: `invoke("check_processes", { processNames })`
#[tauri::command]
pub fn check_processes(process_names: Vec<String>) -> Result<Vec<ProcessInfo>, String> {
    log::info!("检查进程占用: {:?}", process_names);
    let running = ProcessChecker::check_running(&process_names);
    if !running.is_empty() {
        log::warn!(
            "发现 {} 个进程正在运行: {:?}",
            running.len(),
            running.iter().map(|p| &p.name).collect::<Vec<_>>()
        );
    }
    Ok(running)
}

// ---------------------------------------------------------------------------
// 5. stop_processes — 停止进程
// ---------------------------------------------------------------------------

/// 停止指定的进程。
///
/// 前端调用: `invoke("stop_processes", { processes })`
#[tauri::command]
pub fn stop_processes(processes: Vec<ProcessInfo>) -> Result<Vec<String>, String> {
    log::info!("尝试停止 {} 个进程", processes.len());
    let mut stopped = Vec::new();
    let mut errors = Vec::new();

    for proc in &processes {
        match ProcessChecker::stop_process(&proc.name, proc.pid) {
            Ok(()) => {
                log::info!("已停止进程: {} (PID: {})", proc.name, proc.pid);
                stopped.push(proc.name.clone());
            }
            Err(e) => {
                log::error!("停止进程 {} 失败: {}", proc.name, e);
                errors.push(format!("{}: {}", proc.name, e));
            }
        }
    }

    if !errors.is_empty() {
        return Err(format!("部分进程停止失败: {}", errors.join("; ")));
    }

    Ok(stopped)
}

// ---------------------------------------------------------------------------
// 6. restore_link — 还原已迁移项
// ---------------------------------------------------------------------------

/// 还原已迁移的目录：删除链接，将数据拷回原路径。
///
/// 前端调用: `invoke("restore_link", { linkPath, targetPath, name })`
#[tauri::command]
pub fn restore_link(
    app: AppHandle,
    link_path: String,
    target_path: String,
    name: String,
) -> Result<(), String> {
    log::info!("开始还原: {} (链接: {} → 目标: {})", name, link_path, target_path);

    // 验证链接存在
    let link = PathBuf::from(&link_path);
    if !link.exists() {
        return Err(format!("链接路径不存在: {}", link_path));
    }

    // 验证链接有效性
    if !Linker::verify_link(&link) {
        return Err(format!("链接无效或不可读: {}", link_path));
    }

    // 验证目标数据存在
    let target = PathBuf::from(&target_path);
    if !target.exists() {
        return Err(format!("目标数据路径不存在: {}", target_path));
    }

    // 发送还原开始进度事件
    let _ = app.emit("restore-progress", ProgressEvent {
        task_id: format!("restore-{}", name),
        name: name.clone(),
        status: crate::models::MigrationStatus::Copying,
        progress: 0.0,
        copied_bytes: 0,
        total_bytes: 0,
        speed_bytes_per_sec: 0,
        current_file: Some(target_path.clone()),
        log: Some(crate::models::LogEntry {
            timestamp: chrono::Utc::now().to_rfc3339(),
            level: "info".to_string(),
            message: format!("开始还原: {}", name),
        }),
    });

    match Migrator::restore(&link_path, &target_path, &name) {
        Ok(()) => {
            // 发送还原完成进度事件
            let _ = app.emit("restore-progress", ProgressEvent {
                task_id: format!("restore-{}", name),
                name: name.clone(),
                status: crate::models::MigrationStatus::Done,
                progress: 100.0,
                copied_bytes: 0,
                total_bytes: 0,
                speed_bytes_per_sec: 0,
                current_file: None,
                log: Some(crate::models::LogEntry {
                    timestamp: chrono::Utc::now().to_rfc3339(),
                    level: "info".to_string(),
                    message: format!("✅ {} 还原成功", name),
                }),
            });
            log::info!("还原成功: {}", name);
            Ok(())
        }
        Err(e) => {
            let msg = format!("还原失败: {}", e);
            // 发送还原失败进度事件
            let _ = app.emit("restore-progress", ProgressEvent {
                task_id: format!("restore-{}", name),
                name: name.clone(),
                status: crate::models::MigrationStatus::Failed,
                progress: 0.0,
                copied_bytes: 0,
                total_bytes: 0,
                speed_bytes_per_sec: 0,
                current_file: None,
                log: Some(crate::models::LogEntry {
                    timestamp: chrono::Utc::now().to_rfc3339(),
                    level: "error".to_string(),
                    message: msg.clone(),
                }),
            });
            log::error!("{}", msg);
            Err(msg)
        }
    }
}

// ---------------------------------------------------------------------------
// 7. get_disk_info — 获取磁盘信息
// ---------------------------------------------------------------------------

/// 获取所有可用磁盘的信息。
///
/// 前端调用: `invoke("get_disk_info")`
///
/// 磁盘枚举可能因可移动介质未就绪而阻塞，使用 `spawn_blocking` 移出主线程。
#[tauri::command]
pub async fn get_disk_info() -> Result<Vec<DiskInfo>, String> {
    log::info!("获取磁盘信息");
    let disks = tokio::task::spawn_blocking(Platform::list_disks)
        .await
        .map_err(|e| format!("磁盘枚举线程异常: {}", e))?;
    log::info!("找到 {} 个磁盘", disks.len());
    Ok(disks)
}

// ---------------------------------------------------------------------------
// 8. verify_link — 验证链接有效性
// ---------------------------------------------------------------------------

/// 验证指定路径是否为有效链接。
///
/// 前端调用: `invoke("verify_link", { path })`
#[tauri::command]
pub fn verify_link(path: String) -> Result<bool, String> {
    log::info!("验证链接: {}", path);
    let p = PathBuf::from(&path);

    if !p.exists() {
        log::warn!("路径不存在: {}", path);
        return Ok(false);
    }

    if !Platform::is_link(&p) {
        log::info!("路径不是链接: {}", path);
        return Ok(false);
    }

    let valid = Linker::verify_link(&p);
    log::info!("链接验证结果: {} → {}", path, valid);
    Ok(valid)
}

// ---------------------------------------------------------------------------
// 9. get_migrated_list — 获取已迁移列表
// ---------------------------------------------------------------------------

/// 获取已迁移的目录列表。
///
/// 通过重新扫描规则库，筛选出状态为 `Migrated`（已是链接）的项目。
///
/// 前端调用: `invoke("get_migrated_list")`
///
/// 全量扫描属于重 I/O 操作，使用 `spawn_blocking` 移出主线程，避免冻结 UI。
#[tauri::command]
pub async fn get_migrated_list() -> Result<Vec<MigratedItem>, String> {
    log::info!("获取已迁移列表");

    let migrated = tokio::task::spawn_blocking(|| {
        let scanner = Scanner::new();
        let scan_results = scanner.scan();

    let migrated: Vec<MigratedItem> = scan_results
        .into_iter()
        .filter(|r| r.is_link)
        .map(|r| {
            let link_type = Linker::get_link_type(&PathBuf::from(&r.source_path))
                .unwrap_or(crate::models::LinkType::Junction);

            // 推断目标路径：从链接目标读取
            let target_path = Platform::read_link_target(&PathBuf::from(&r.source_path))
                .map(|p| p.to_string_lossy().to_string())
                .unwrap_or_default();

            MigratedItem {
                id: r.id,
                name: r.name,
                source_path: r.source_path,
                target_path,
                size_bytes: r.size_bytes,
                link_type,
                migrated_at: chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string(),
            }
        })
        .collect();

        migrated
    })
    .await
    .map_err(|e| format!("扫描线程异常: {}", e))?;

    log::info!("找到 {} 个已迁移项", migrated.len());
    Ok(migrated)
}

// ---------------------------------------------------------------------------
// 辅助函数
// ---------------------------------------------------------------------------

/// 发送进度事件到前端。
#[allow(clippy::too_many_arguments)]
fn emit_progress(
    app: &AppHandle,
    task_id: &str,
    name: &str,
    status: &str,
    progress: f64,
    copied_bytes: u64,
    total_bytes: u64,
    speed_bytes_per_sec: u64,
    current_file: Option<&str>,
    log_message: Option<&str>,
) {
    let migration_status = match status {
        "queued" => crate::models::MigrationStatus::Queued,
        "copying" => crate::models::MigrationStatus::Copying,
        "verifying" => crate::models::MigrationStatus::Verifying,
        "linking" => crate::models::MigrationStatus::Linking,
        "done" => crate::models::MigrationStatus::Done,
        "failed" => crate::models::MigrationStatus::Failed,
        _ => crate::models::MigrationStatus::Queued,
    };

    let log_entry = log_message.map(|msg| crate::models::LogEntry {
        timestamp: chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string(),
        level: if status == "failed" {
            "ERROR".to_string()
        } else {
            "INFO".to_string()
        },
        message: msg.to_string(),
    });

    let event = ProgressEvent {
        task_id: task_id.to_string(),
        name: name.to_string(),
        status: migration_status,
        progress,
        copied_bytes,
        total_bytes,
        speed_bytes_per_sec,
        current_file: current_file.map(|s| s.to_string()),
        log: log_entry,
    };

    if let Err(e) = app.emit("progress", &event) {
        log::error!("发送进度事件失败: {}", e);
    }
}

/// 检查崩溃恢复日志，自动恢复中断的迁移
#[tauri::command]
pub fn check_crash_recovery() -> Vec<RecoveryResult> {
    let results = Migrator::check_and_recover();
    if results.is_empty() {
        log::info!("无崩溃恢复日志，启动正常");
    } else {
        log::warn!("崩溃恢复完成，共处理 {} 条记录", results.len());
        for r in &results {
            log::info!(
                "恢复结果: source={}, action={}, message={}",
                r.source,
                r.action,
                r.message
            );
        }
    }
    results
}
