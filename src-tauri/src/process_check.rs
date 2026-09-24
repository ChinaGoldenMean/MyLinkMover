use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, System};

use crate::models::ProcessInfo;

/// 进程检测器
pub struct ProcessChecker;

impl ProcessChecker {
    /// 检查指定进程名列表中哪些正在运行
    pub fn check_running(names: &[String]) -> Vec<ProcessInfo> {
        let mut sys = System::new();
        sys.refresh_processes(ProcessesToUpdate::All, true);

        let mut result = Vec::new();
        for name in names {
            // sysinfo 在不同平台上进程名匹配方式不同
            let found = sys
                .processes()
                .values()
                .find(|p| {
                    let proc_name = p.name().to_string_lossy().to_lowercase();
                    let search_name = name.to_lowercase();
                    // 去掉 .exe 后缀比较
                    let proc_clean = proc_name.trim_end_matches(".exe");
                    let search_clean = search_name.trim_end_matches(".exe");
                    proc_clean == search_clean || proc_name.contains(&search_name)
                })
                .map(|p| ProcessInfo {
                    name: name.clone(),
                    pid: p.pid().as_u32(),
                });

            if let Some(info) = found {
                result.push(info);
            }
        }
        result
    }

    /// 检查指定进程是否正在运行
    pub fn is_running(name: &str) -> bool {
        let mut sys = System::new();
        sys.refresh_processes_specifics(
            ProcessesToUpdate::All,
            true,
            ProcessRefreshKind::new(),
        );

        sys.processes().values().any(|p| {
            let proc_name = p.name().to_string_lossy().to_lowercase();
            let search_name = name.to_lowercase();
            let proc_clean = proc_name.trim_end_matches(".exe");
            let search_clean = search_name.trim_end_matches(".exe");
            proc_clean == search_clean || proc_name.contains(&search_name)
        })
    }

    /// 尝试停止指定进程
    /// Windows: taskkill /F /IM {name}
    /// macOS: kill {pid}
    pub fn stop_process(name: &str, _pid: u32) -> Result<(), String> {
        #[cfg(target_os = "windows")]
        {
            let output = std::process::Command::new("taskkill")
                .args(["/F", "/IM", name])
                .output()
                .map_err(|e| format!("执行 taskkill 失败: {}", e))?;

            if output.status.success() {
                Ok(())
            } else {
                Err(format!(
                    "停止进程 {} 失败: {}",
                    name,
                    String::from_utf8_lossy(&output.stderr)
                ))
            }
        }
        #[cfg(not(target_os = "windows"))]
        {
            use std::os::unix::process::CommandExt;
            let result = std::process::Command::new("kill")
                .arg(pid.to_string())
                .status()
                .map_err(|e| format!("执行 kill 失败: {}", e))?;

            if result.success() {
                Ok(())
            } else {
                Err(format!("停止进程 {} (PID: {}) 失败", name, pid))
            }
        }
    }

    /// macOS: 检查完全磁盘访问权限
    pub fn check_full_disk_access() -> bool {
        #[cfg(target_os = "macos")]
        {
            if let Some(home) = dirs::home_dir() {
                let path = home.join("Library/Application Support");
                return path.read_dir().is_ok();
            }
            false
        }
        #[cfg(not(target_os = "macos"))]
        {
            true // Windows 不需要此检查
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_check_running_empty() {
        let result = ProcessChecker::check_running(&[]);
        assert!(result.is_empty());
    }

    #[test]
    fn test_is_running_nonexistent() {
        assert!(!ProcessChecker::is_running("ThisProcessShouldNotExist12345"));
    }
}
