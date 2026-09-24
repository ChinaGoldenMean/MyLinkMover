//! LinkMover — 智能磁盘迁移工具
//!
//! 库入口：声明所有模块，导出 [`run`] 函数启动 Tauri 应用。
//!
//! @author litiewang

mod commands;
mod linker;
mod migrator;
mod models;
mod platform;
mod process_check;
mod rules;
mod scanner;

/// 日志文件路径：用户数据目录/LinkMover/logs/linkmover.log
///
/// Windows: %APPDATA%\LinkMover\logs\linkmover.log
/// macOS:   ~/Library/Application Support/LinkMover/logs/linkmover.log
/// Linux:   ~/.local/share/LinkMover/logs/linkmover.log
fn log_file_path() -> std::path::PathBuf {
    let base = dirs::data_dir().unwrap_or_else(std::env::temp_dir);
    base.join("LinkMover").join("logs").join("linkmover.log")
}

/// 启动 Tauri 应用。
///
/// 注册所有 Tauri 命令并运行前端窗口。
pub fn run() {
    // 初始化日志后端，默认 Info 级别
    // 通过环境变量 RUST_LOG=debug 可开启调试日志
    // 日志同时输出到 stderr 和文件（Release 模式下 stderr 不可见时文件兜底）
    let log_path = log_file_path();
    if let Some(parent) = log_path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }

    let log_file = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&log_path)
        .expect("无法创建日志文件");

    // 解析日志级别
    let log_level_str = std::env::var("RUST_LOG").unwrap_or_else(|_| "info".to_string());
    let min_level = match log_level_str.to_lowercase().as_str() {
        "error" => log::LevelFilter::Error,
        "warn" => log::LevelFilter::Warn,
        "info" => log::LevelFilter::Info,
        "debug" => log::LevelFilter::Debug,
        "trace" => log::LevelFilter::Trace,
        _ => log::LevelFilter::Info,
    };

    let shared = std::sync::Arc::new(std::sync::Mutex::new(std::io::BufWriter::new(log_file)));

    log::set_boxed_logger(Box::new(DualLogger { file: shared }))
        .map(|()| log::set_max_level(min_level))
        .expect("初始化日志失败");

    log::info!("日志文件路径: {}", log_path.display());

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![
            commands::open_in_explorer,
            commands::scan_directories,
            commands::migrate_directory,
            commands::migrate_directory_batch,
            commands::check_processes,
            commands::stop_processes,
            commands::restore_link,
            commands::get_disk_info,
            commands::verify_link,
            commands::get_migrated_list,
            commands::check_crash_recovery,
        ])
        .setup(|_app| {
            log::info!("LinkMover 后端启动");

            // 启动时检查并自动恢复中断的迁移
            let results = crate::migrator::Migrator::check_and_recover();
            if results.is_empty() {
                log::info!("无崩溃恢复日志，启动正常");
            } else {
                log::warn!(
                    "崩溃恢复完成，共处理 {} 条记录",
                    results.len()
                );
                for r in &results {
                    log::info!(
                        "恢复结果: source={}, action={}, message={}",
                        r.source,
                        r.action,
                        r.message
                    );
                }
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("运行 LinkMover Tauri 应用时出错");
}

/// 自定义日志器：同时写入 stderr 和文件。
///
/// 使用 `log::set_boxed_logger` 注册，替代 `env_logger`，
/// 确保 Release 模式（无控制台窗口）下日志仍写入文件。
struct DualLogger {
    file: std::sync::Arc<std::sync::Mutex<std::io::BufWriter<std::fs::File>>>,
}

impl log::Log for DualLogger {
    fn enabled(&self, metadata: &log::Metadata) -> bool {
        metadata.level() <= log::max_level()
    }

    fn log(&self, record: &log::Record) {
        if !self.enabled(record.metadata()) {
            return;
        }

        let line = format!(
            "{} [{}] {}\n",
            chrono::Local::now().format("%Y-%m-%d %H:%M:%S"),
            record.level(),
            record.args()
        );

        // 写 stderr（开发模式可见）
        use std::io::Write;
        let _ = std::io::stderr().write_all(line.as_bytes());

        // 写文件（Release 模式兜底）
        if let Ok(mut writer) = self.file.lock() {
            let _ = writer.write_all(line.as_bytes());
            let _ = writer.flush();
        }
    }

    fn flush(&self) {
        use std::io::Write;
        if let Ok(mut writer) = self.file.lock() {
            let _ = writer.flush();
        }
    }
}
