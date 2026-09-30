use std::path::{Path, PathBuf};

/// 平台适配层：封装 Windows / macOS 差异
pub struct Platform;

impl Platform {
    /// 判断当前是否为 Windows
    pub fn is_windows() -> bool {
        cfg!(target_os = "windows")
    }

    /// 判断当前是否为 macOS
    pub fn is_macos() -> bool {
        cfg!(target_os = "macos")
    }

    /// 获取系统盘盘符
    /// Windows: C:
    /// macOS: /
    pub fn system_drive() -> String {
        if Self::is_windows() {
            "C:".to_string()
        } else {
            "/".to_string()
        }
    }

    /// 展开环境变量路径
    /// %LOCALAPPDATA% -> C:\Users\xxx\AppData\Local
    /// ~/ -> /Users/xxx/
    pub fn expand_path(path: &str) -> Option<PathBuf> {
        if path.starts_with('~') {
            // macOS/Linux home 目录
            let home = dirs::home_dir()?;
            let expanded = path.replacen('~', &home.to_string_lossy(), 1);
            Some(PathBuf::from(expanded))
        } else if path.contains('%') {
            // Windows 环境变量
            Self::expand_windows_env(path)
        } else {
            Some(PathBuf::from(path))
        }
    }

    /// 展开 Windows 环境变量
    fn expand_windows_env(path: &str) -> Option<PathBuf> {
        let mut result = path.to_string();

        // 常见环境变量映射
        let env_vars = [
            ("%LOCALAPPDATA%", "LOCALAPPDATA"),
            ("%APPDATA%", "APPDATA"),
            ("%USERPROFILE%", "USERPROFILE"),
            ("%TEMP%", "TEMP"),
            ("%TMP%", "TMP"),
            ("%ProgramFiles%", "ProgramFiles"),
            ("%ProgramFiles(x86)%", "ProgramFiles(x86)"),
            ("%PROGRAMDATA%", "PROGRAMDATA"),
        ];

        for (placeholder, env_name) in &env_vars {
            if result.contains(placeholder) {
                if let Ok(val) = std::env::var(env_name) {
                    result = result.replace(placeholder, &val);
                }
            }
        }

        // 处理剩余的 %VAR% 格式
        while let Some(start) = result.find('%') {
            if let Some(end) = result[start + 1..].find('%') {
                let var_name = &result[start + 1..start + 1 + end];
                if let Ok(val) = std::env::var(var_name) {
                    result = format!("{}{}{}", &result[..start], val, &result[start + 1 + end + 1..]);
                } else {
                    // 无法解析的变量，跳过
                    break;
                }
            } else {
                break;
            }
        }

        Some(PathBuf::from(result))
    }

    /// 获取平台对应的路径列表
    pub fn get_platform_paths(paths: &crate::models::PlatformPaths) -> Vec<String> {
        if Self::is_windows() {
            paths.windows.clone()
        } else {
            paths.macos.clone()
        }
    }

    /// 构建目标路径
    /// Windows: E:\LinkMover\{folder_name}\
    /// macOS:   /Volumes/Data/LinkMover/{folder_name}/
    ///
    /// folder_name 应为纯英文标识符（如规则 id），仅保留 ASCII 字母数字、连字符和下划线。
    pub fn build_target_path(drive: &str, folder_name: &str) -> PathBuf {
        let safe_name = folder_name
            .chars()
            .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
            .collect::<String>();
        if Self::is_windows() {
            PathBuf::from(format!("{}\\LinkMover\\{}", drive, safe_name))
        } else {
            PathBuf::from(format!("{}/LinkMover/{}", drive, safe_name))
        }
    }

    /// 检查路径是否为链接（Junction 或 Symlink）
    pub fn is_link(path: &Path) -> bool {
        #[cfg(target_os = "windows")]
        {
            use std::os::windows::fs::MetadataExt;
            if let Ok(meta) = std::fs::symlink_metadata(path) {
                // FILE_ATTRIBUTE_REPARSE_POINT = 0x400
                return meta.file_attributes() & 0x400 != 0;
            }
            false
        }
        #[cfg(target_os = "macos")]
        {
            std::fs::symlink_metadata(path)
                .map(|m| m.file_type().is_symlink())
                .unwrap_or(false)
        }
        #[cfg(not(any(target_os = "windows", target_os = "macos")))]
        {
            std::fs::symlink_metadata(path)
                .map(|m| m.file_type().is_symlink())
                .unwrap_or(false)
        }
    }

    /// 获取链接目标
    pub fn read_link_target(path: &Path) -> Option<PathBuf> {
        std::fs::read_link(path).ok()
    }

    /// 获取所有可用磁盘
    pub fn list_disks() -> Vec<crate::models::DiskInfo> {
        let mut disks = Vec::new();

        #[cfg(target_os = "windows")]
        {
            Self::list_windows_disks(&mut disks);
        }
        #[cfg(target_os = "macos")]
        {
            Self::list_macos_disks(&mut disks);
        }
        #[cfg(not(any(target_os = "windows", target_os = "macos")))]
        {
            // Linux fallback
            let total = Self::get_disk_space("/");
            disks.push(crate::models::DiskInfo {
                drive_letter: "/".to_string(),
                label: "Root".to_string(),
                total_bytes: total.0,
                used_bytes: total.0 - total.1,
                free_bytes: total.1,
                is_system: true,
                disk_type: "local".to_string(),
            });
        }

        disks
    }

    #[cfg(target_os = "windows")]
    fn list_windows_disks(disks: &mut Vec<crate::models::DiskInfo>) {
        use std::ffi::OsString;
        use std::os::windows::ffi::OsStringExt;

        const DRIVE_UNKNOWN: u32 = 0;
        const DRIVE_NO_ROOT_DIR: u32 = 1;
        const DRIVE_REMOVABLE: u32 = 2;
        const DRIVE_FIXED: u32 = 3;
        const DRIVE_NETWORK: u32 = 4;
        const DRIVE_CDROM: u32 = 5;
        const DRIVE_RAMDISK: u32 = 6;

        extern "system" {
            fn GetLogicalDriveStringsW(len: u32, buffer: *mut u16) -> u32;
            fn GetDriveTypeW(root_path: *const u16) -> u32;
            fn GetDiskFreeSpaceExW(
                directory: *const u16,
                free_bytes: *mut u64,
                total_bytes: *mut u64,
                total_free: *mut u64,
            ) -> i32;
        }

        unsafe {
            let len = GetLogicalDriveStringsW(0, std::ptr::null_mut());
            let mut buffer = vec![0u16; len as usize + 1];
            GetLogicalDriveStringsW(len + 1, buffer.as_mut_ptr());

            let mut start = 0;
            while start < buffer.len() {
                let end = buffer[start..].iter().position(|&c| c == 0);
                if let Some(e) = end {
                    if e == 0 {
                        break;
                    }
                    let drive_str = OsString::from_wide(&buffer[start..start + e])
                        .to_string_lossy()
                        .to_string();
                    let drive_letter = drive_str.trim_end_matches('\\').to_string();

                    let wide: Vec<u16> = drive_str.encode_utf16().chain(std::iter::once(0)).collect();
                    let drive_type = GetDriveTypeW(wide.as_ptr());

                    let is_local = drive_type == DRIVE_FIXED || drive_type == DRIVE_REMOVABLE;
                    if !is_local {
                        log::debug!(
                            "跳过非本地磁盘: {} (type={})",
                            drive_letter,
                            drive_type
                        );
                        start += e + 1;
                        continue;
                    }

                    let mut free_bytes: u64 = 0;
                    let mut total_bytes: u64 = 0;
                    let mut total_free: u64 = 0;

                    let ok = GetDiskFreeSpaceExW(
                        wide.as_ptr(),
                        &mut free_bytes,
                        &mut total_bytes,
                        &mut total_free,
                    );

                    if ok != 0 {
                        let is_system = drive_letter.eq_ignore_ascii_case("C:");
                        let type_label = if drive_type == DRIVE_REMOVABLE {
                            "removable"
                        } else {
                            "local"
                        };
                        disks.push(crate::models::DiskInfo {
                            drive_letter: drive_letter.clone(),
                            label: drive_letter,
                            total_bytes,
                            used_bytes: total_bytes - free_bytes,
                            free_bytes,
                            is_system,
                            disk_type: type_label.to_string(),
                        });
                    }

                    start += e + 1;
                } else {
                    break;
                }
            }
        }
    }

    #[cfg(target_os = "macos")]
    fn list_macos_disks(disks: &mut Vec<crate::models::DiskInfo>) {
        // 根目录
        let (total, free) = Self::get_disk_space("/");
        disks.push(crate::models::DiskInfo {
            drive_letter: "/".to_string(),
            label: "Macintosh HD".to_string(),
            total_bytes: total,
            used_bytes: total - free,
            free_bytes: free,
            is_system: true,
            disk_type: "local".to_string(),
        });

        // 扫描 /Volumes 下的挂载卷
        if let Ok(entries) = std::fs::read_dir("/Volumes") {
            for entry in entries.flatten() {
                let name = entry.file_name().to_string_lossy().to_string();
                let path = format!("/Volumes/{}", name);
                if let Some((t, f)) = Self::try_disk_space(&path) {
                    disks.push(crate::models::DiskInfo {
                        drive_letter: path.clone(),
                        label: name,
                        total_bytes: t,
                        used_bytes: t - f,
                        free_bytes: f,
                        is_system: false,
                        disk_type: "local".to_string(),
                    });
                }
            }
        }
    }

    /// 获取磁盘空间 (total, free)
    fn get_disk_space(path: &str) -> (u64, u64) {
        Self::try_disk_space(path).unwrap_or((0, 0))
    }

    fn try_disk_space(_path: &str) -> Option<(u64, u64)> {
        // 使用 statvfs (Unix) 或 GetDiskFreeSpaceExW (Windows)
        #[cfg(unix)]
        {
            use std::ffi::CString;
            let c_path = CString::new(path).ok()?;
            let mut statvfs: libc_statvfs = unsafe { std::mem::zeroed() };
            let ret = unsafe { statvfs64(c_path.as_ptr(), &mut statvfs) };
            if ret == 0 {
                let total = statvfs.f_blocks * statvfs.f_frsize;
                let free = statvfs.f_bavail * statvfs.f_frsize;
                Some((total, free))
            } else {
                None
            }
        }
        #[cfg(not(unix))]
        {
            None
        }
    }
}

#[cfg(unix)]
#[repr(C)]
struct libc_statvfs {
    f_bsize: u64,
    f_frsize: u64,
    f_blocks: u64,
    f_bfree: u64,
    f_bavail: u64,
    f_files: u64,
    f_ffree: u64,
    f_favail: u64,
    f_fsid: u64,
    f_flag: u64,
    f_namemax: u64,
    f_pad: [u64; 6],
}

#[cfg(unix)]
extern "C" {
    fn statvfs64(path: *const std::os::raw::c_char, buf: *mut libc_statvfs) -> i32;
}