use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, System};

use crate::models::ProcessInfo;

/// 判断实际进程名（小写）是否匹配搜索名（小写），比较时忽略 .exe 后缀，
/// 同时支持包含关系（用于 "docker desktop" 等带空格的友好名）
fn proc_matches(proc_name_lower: &str, search_lower: &str) -> bool {
    let proc_clean = proc_name_lower.trim_end_matches(".exe");
    let search_clean = search_lower.trim_end_matches(".exe");
    proc_clean == search_clean || proc_name_lower.contains(search_lower)
}

/// 执行外部命令，返回是否成功退出（exit code == 0）
#[cfg(target_os = "windows")]
fn run_cmd(program: &str, args: &[&str]) -> Result<bool, String> {
    let output = std::process::Command::new(program)
        .args(args)
        .output()
        .map_err(|e| format!("执行 {} 失败: {}", program, e))?;
    Ok(output.status.success())
}

/// 进程检测器
pub struct ProcessChecker;

impl ProcessChecker {
    /// 检查指定进程名列表中哪些正在运行
    pub fn check_running(names: &[String]) -> Vec<ProcessInfo> {
        let mut sys = System::new();
        sys.refresh_processes(ProcessesToUpdate::All, true);

        // WSL2 虚拟机进程，存在才表示 WSL 数据被实际占用
        let wsl_vm_active = sys
            .processes()
            .values()
            .any(|p| p.name().to_string_lossy().eq_ignore_ascii_case("vmmemWSL.exe"));

        let mut result = Vec::new();
        for name in names {
            let lower = name.to_lowercase();

            // WSL 相关进程（如 wslservice）：服务常驻，仅当 WSL2 VM 在运行时才算占用
            if lower.contains("wsl") {
                if wsl_vm_active {
                    if let Some(p) = sys
                        .processes()
                        .values()
                        .find(|p| proc_matches(&p.name().to_string_lossy().to_lowercase(), &lower))
                    {
                        result.push(ProcessInfo { name: name.clone(), pid: p.pid().as_u32() });
                    }
                }
                continue;
            }

            // Windows 系统服务（.service 结尾）以 SYSTEM 常驻，不以进程存在判断占用
            #[cfg(target_os = "windows")]
            if lower.ends_with(".service") {
                continue;
            }

            // 普通进程：按名称匹配
            if let Some(p) = sys
                .processes()
                .values()
                .find(|p| proc_matches(&p.name().to_string_lossy().to_lowercase(), &lower))
            {
                result.push(ProcessInfo { name: name.clone(), pid: p.pid().as_u32() });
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

        let search_name = name.to_lowercase();
        sys.processes()
            .values()
            .any(|p| proc_matches(&p.name().to_string_lossy().to_lowercase(), &search_name))
    }

    /// 尝试停止指定进程
    ///
    /// Windows:
    /// - WSL / Docker(WSL2) 相关进程使用 `wsl --shutdown` 释放 VHDX 文件占用，
    ///   再按 PID 尽力结束 GUI/残留进程树（wslservice 是 SYSTEM 服务，taskkill 会拒绝访问）。
    /// - 普通进程按 PID 用 `taskkill /F /T` 结束整个进程树。
    /// 其他平台: kill {pid}
    pub fn stop_process(name: &str, pid: u32) -> Result<(), String> {
        #[cfg(target_os = "windows")]
        {
            let lower = name.to_lowercase();
            let wsl_related = lower.contains("wsl") || lower.contains("docker");

            if wsl_related {
                // wslservice 以 SYSTEM 身份运行且会自动重启，taskkill 无法结束。
                // `wsl --shutdown` 会终止 WSL2 虚拟机并释放 ext4.vhdx 文件锁。
                match run_cmd("wsl", &["--shutdown"]) {
                    Ok(true) => log::info!("wsl --shutdown 成功"),
                    Ok(false) => log::warn!("wsl --shutdown 返回非零（可能无运行中的发行版）"),
                    Err(e) => log::warn!("执行 wsl --shutdown 失败: {}", e),
                }
                // 尽力结束 Docker Desktop GUI 及同进程树下的残留进程
                let _ = run_cmd(
                    "taskkill",
                    &["/F", "/T", "/PID", &pid.to_string()],
                );
                // wslservice 可能仍作为服务驻留，但文件锁已释放，视为成功
                log::info!("已释放 WSL/Docker 相关占用: {}", name);
                return Ok(());
            }

            // 普通进程：按 PID 强制结束进程树
            match run_cmd("taskkill", &["/F", "/T", "/PID", &pid.to_string()]) {
                Ok(true) => Ok(()),
                _ => {
                    // 进程已不存在则视为成功
                    if !Self::is_running(name) {
                        Ok(())
                    } else {
                        Err(format!(
                            "无法结束进程 {} (PID: {})，可能需要管理员权限",
                            name, pid
                        ))
                    }
                }
            }
        }
        #[cfg(not(target_os = "windows"))]
        {
            let status = std::process::Command::new("kill")
                .arg(pid.to_string())
                .status()
                .map_err(|e| format!("执行 kill 失败: {}", e))?;

            if status.success() {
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
