use std::path::Path;

use crate::models::LinkType;

/// 链接创建器：封装 Windows Junction / macOS Symlink
pub struct Linker;

impl Linker {
    /// 创建链接
    /// Windows: mklink /J (Junction)
    /// macOS: ln -s (Symbolic Link)
    pub fn create_link(link_path: &Path, target_path: &Path) -> Result<LinkType, String> {
        let link_str = link_path.to_string_lossy().to_string();
        let target_str = target_path.to_string_lossy().to_string();

        #[cfg(target_os = "windows")]
        {
            Self::create_junction(&link_str, &target_str)?;
            Ok(LinkType::Junction)
        }
        #[cfg(target_os = "macos")]
        {
            Self::create_symlink(&link_str, &target_str)?;
            Ok(LinkType::Symlink)
        }
        #[cfg(not(any(target_os = "windows", target_os = "macos")))]
        {
            Self::create_symlink(&link_str, &target_str)?;
            Ok(LinkType::Symlink)
        }
    }

    /// Windows: 创建 Junction
    /// 使用 cmd /C mklink /J
    #[cfg(target_os = "windows")]
    fn create_junction(link: &str, target: &str) -> Result<(), String> {
        let output = std::process::Command::new("cmd")
            .args(["/C", "mklink", "/J", link, target])
            .output()
            .map_err(|e| format!("执行 mklink 失败: {}", e))?;

        if output.status.success() {
            Ok(())
        } else {
            Err(format!(
                "创建 Junction 失败: {}",
                String::from_utf8_lossy(&output.stderr)
            ))
        }
    }

    /// macOS/Unix: 创建 Symbolic Link
    #[cfg(not(target_os = "windows"))]
    fn create_symlink(link: &str, target: &str) -> Result<(), String> {
        std::os::unix::fs::symlink(target, link)
            .map_err(|e| format!("创建 Symlink 失败: {}", e))
    }

    /// 删除链接（不跟随链接到目标）
    /// Windows: rmdir (Junction 用 rmdir 删除)
    /// macOS: unlink
    pub fn remove_link(link_path: &Path) -> Result<(), String> {
        #[cfg(target_os = "windows")]
        {
            // Junction 用 rmdir 删除，不会删除目标内容
            std::fs::remove_dir(link_path)
                .map_err(|e| format!("删除 Junction 失败: {}", e))
        }
        #[cfg(not(target_os = "windows"))]
        {
            std::fs::remove_file(link_path)
                .map_err(|e| format!("删除 Symlink 失败: {}", e))
        }
    }

    /// 验证链接有效性：尝试列举链接路径内容
    pub fn verify_link(link_path: &Path) -> bool {
        std::fs::read_dir(link_path).is_ok()
    }

    /// 获取链接类型
    pub fn get_link_type(path: &Path) -> Option<LinkType> {
        if !crate::platform::Platform::is_link(path) {
            return None;
        }

        #[cfg(target_os = "windows")]
        {
            Some(LinkType::Junction)
        }
        #[cfg(not(target_os = "windows"))]
        {
            Some(LinkType::Symlink)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_verify_link_nonexistent() {
        let path = Path::new("/nonexistent/path/link_test_12345");
        assert!(!Linker::verify_link(path));
    }

    #[test]
    fn test_get_link_type_non_link() {
        let temp = tempfile::tempdir().unwrap();
        assert!(Linker::get_link_type(temp.path()).is_none());
    }

    #[cfg(unix)]
    #[test]
    fn test_create_and_remove_symlink() {
        let temp = tempfile::tempdir().unwrap();
        let target = temp.path().join("target_dir");
        let link = temp.path().join("link_to_target");

        std::fs::create_dir(&target).unwrap();
        std::fs::write(target.join("test.txt"), "hello").unwrap();

        // 创建 symlink
        let link_type = Linker::create_link(&link, &target).unwrap();
        assert_eq!(link_type, LinkType::Symlink);

        // 验证
        assert!(Linker::verify_link(&link));

        // 读取内容
        let content = std::fs::read_to_string(link.join("test.txt")).unwrap();
        assert_eq!(content, "hello");

        // 删除链接
        Linker::remove_link(&link).unwrap();
        assert!(!link.exists());
        // 目标应该还在
        assert!(target.exists());
    }
}
