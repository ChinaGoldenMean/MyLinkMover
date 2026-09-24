use std::path::{Path, PathBuf};
use std::time::Instant;

use rayon::prelude::*;
use walkdir::WalkDir;

use crate::models::*;
use crate::platform::Platform;

/// 扫描引擎
pub struct Scanner {
    rule_db: RuleDatabase,
}

impl Scanner {
    /// 从内置规则库创建扫描器
    pub fn new() -> Self {
        let rule_db = RuleDatabase::load_embedded();
        Self { rule_db }
    }

    /// 从自定义 JSON 字符串创建扫描器
    pub fn with_rules(json: &str) -> Result<Self, String> {
        let rule_db = RuleDatabase::from_json(json)?;
        Ok(Self { rule_db })
    }

    /// 获取规则库引用
    pub fn rules(&self) -> &RuleDatabase {
        &self.rule_db
    }

    /// 执行全量扫描
    /// 返回所有匹配到且大小 >= minSizeMB 的结果
    pub fn scan(&self) -> Vec<ScanResult> {
        let rules: Vec<&Rule> = self.rule_db.rules.iter().collect();
        let results: Vec<ScanResult> = rules
            .par_iter()
            .filter_map(|rule| self.scan_rule(rule))
            .collect();

        // 按大小降序排列
        let mut sorted = results;
        sorted.sort_by(|a, b| b.size_bytes.cmp(&a.size_bytes));
        sorted
    }

    /// 扫描单条规则
    fn scan_rule(&self, rule: &Rule) -> Option<ScanResult> {
        let platform_paths = Platform::get_platform_paths(&rule.paths);
        if platform_paths.is_empty() {
            return None;
        }

        // 取第一个存在的路径
        let mut source_path: Option<PathBuf> = None;
        for path_str in &platform_paths {
            if let Some(expanded) = Platform::expand_path(path_str) {
                // 支持通配符匹配 (如 DingTalk_*)
                if expanded.to_string_lossy().contains('*') {
                    if let Some(matched) = Self::glob_match(&expanded) {
                        source_path = Some(matched);
                        break;
                    }
                } else if expanded.exists() {
                    source_path = Some(expanded);
                    break;
                }
            }
        }

        let source_path = source_path?;
        let path_str = source_path.to_string_lossy().to_string();

        // 检查是否已是链接
        let is_link = Platform::is_link(&source_path);
        let link_target = if is_link {
            Platform::read_link_target(&source_path)
                .map(|p| p.to_string_lossy().to_string())
        } else {
            None
        };

        // 计算目录大小
        let size_bytes = if is_link {
            // 链接指向的目标大小
            if let Some(target) = &link_target {
                Self::calculate_dir_size(&PathBuf::from(target))
            } else {
                0
            }
        } else {
            Self::calculate_dir_size(&source_path)
        };

        // 过滤小于 minSizeMB 的结果
        let min_bytes = rule.min_size_mb * 1024 * 1024;
        if size_bytes < min_bytes {
            log::debug!(
                "[{}{}] 扫描被规则过滤: 大小 {} < 规则阈值 {}",
                rule.id,
                rule.name,
                format_size(size_bytes),
                format_size(min_bytes)
            );
            return None;
        }

        // 全局过滤：小于 1GB 的目录不显示在待迁移页面
        let global_min_bytes: u64 = 1024 * 1024 * 1024; // 1GB
        if size_bytes < global_min_bytes {
            log::debug!(
                "[{}{}] 扫描被全局过滤: 大小 {} < 1GB",
                rule.id,
                rule.name,
                format_size(size_bytes)
            );
            return None;
        }

        // 确定状态
        let status = if is_link {
            ScanStatus::Migrated
        } else if !rule.safe_to_move {
            ScanStatus::Incompatible
        } else {
            ScanStatus::Pending
        };

        Some(ScanResult {
            id: rule.id.clone(),
            name: rule.name.clone(),
            icon: rule.icon.clone(),
            category: rule.category.clone(),
            source_path: path_str,
            size_bytes,
            size_formatted: format_size(size_bytes),
            status,
            is_link,
            link_target,
            rule_id: Some(rule.id.clone()),
            need_stop_processes: rule.need_stop_processes.clone(),
            safe_to_move: rule.safe_to_move,
        })
    }

    /// 通配符匹配（简单实现，支持 * 后缀匹配）
    fn glob_match(path: &Path) -> Option<PathBuf> {
        let _path_str = path.to_string_lossy().to_string();
        let parent = path.parent()?;
        let pattern = path.file_name()?.to_string_lossy().to_string();

        if let Some(prefix) = pattern.strip_suffix('*') {
            if let Ok(entries) = std::fs::read_dir(parent) {
                for entry in entries.flatten() {
                    let name = entry.file_name().to_string_lossy().to_string();
                    if name.starts_with(prefix) {
                        return Some(entry.path());
                    }
                }
            }
        }
        None
    }

    /// 并行计算目录大小
    pub fn calculate_dir_size(path: &Path) -> u64 {
        let start = Instant::now();
        let mut skipped = 0usize;
        let total_size: u64 = WalkDir::new(path)
            .into_iter()
            .filter(|e| {
                if e.is_err() {
                    skipped += 1;
                    false
                } else {
                    true
                }
            })
            .filter_map(|e| e.ok())
            .filter(|e| e.file_type().is_file())
            .map(|e| e.metadata().map(|m| m.len()).unwrap_or(0))
            .sum();

        if skipped > 0 {
            log::warn!(
                "计算目录大小时跳过 {} 个无法访问的条目: {}",
                skipped,
                path.display()
            );
        }
        log::debug!(
            "Calculated size of {} in {:?}: {} bytes",
            path.display(),
            start.elapsed(),
            total_size
        );
        total_size
    }

    /// 扫描自定义目录
    pub fn scan_custom_dir(path: &str) -> Option<ScanResult> {
        let expanded = Platform::expand_path(path)?;
        if !expanded.exists() {
            return None;
        }

        let is_link = Platform::is_link(&expanded);
        let size_bytes = Self::calculate_dir_size(&expanded);
        let name = expanded
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| "自定义目录".to_string());

        Some(ScanResult {
            id: format!("custom-{}", name),
            name,
            icon: "folder".to_string(),
            category: "custom".to_string(),
            source_path: expanded.to_string_lossy().to_string(),
            size_bytes,
            size_formatted: format_size(size_bytes),
            status: if is_link {
                ScanStatus::Migrated
            } else {
                ScanStatus::Pending
            },
            is_link,
            link_target: if is_link {
                Platform::read_link_target(&expanded)
                    .map(|p| p.to_string_lossy().to_string())
            } else {
                None
            },
            rule_id: None,
            need_stop_processes: vec![],
            safe_to_move: true,
        })
    }
}

/// 获取磁盘 Top N 大目录（非递归，一层）
pub fn get_top_dirs(path: &str, n: usize) -> Vec<(String, u64)> {
    let path = PathBuf::from(path);
    if !path.exists() || !path.is_dir() {
        return vec![];
    }

    let mut dirs: Vec<(String, u64)> = std::fs::read_dir(&path)
        .ok()
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| e.file_type().map(|t| t.is_dir()).unwrap_or(false))
        .map(|e| {
            let name = e.file_name().to_string_lossy().to_string();
            let size = Scanner::calculate_dir_size(&e.path());
            (name, size)
        })
        .collect();

    dirs.sort_by(|a, b| b.1.cmp(&a.1));
    dirs.truncate(n);
    dirs
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_format_size() {
        assert_eq!(format_size(0), "0 B");
        assert_eq!(format_size(1024), "1.00 KB");
        assert_eq!(format_size(1048576), "1.00 MB");
        assert_eq!(format_size(1073741824), "1.00 GB");
        assert_eq!(format_size(1099511627776), "1.00 TB");
    }

    #[test]
    fn test_scanner_creation() {
        let scanner = Scanner::new();
        assert!(!scanner.rules().rules.is_empty());
    }

    #[test]
    fn test_calculate_dir_size() {
        let temp = tempfile::tempdir().unwrap();
        let dir = temp.path();

        // 创建测试文件
        std::fs::write(dir.join("a.txt"), "hello").unwrap();
        std::fs::write(dir.join("b.txt"), "world!").unwrap();

        let sub = dir.join("sub");
        std::fs::create_dir(&sub).unwrap();
        std::fs::write(sub.join("c.txt"), "test data here").unwrap();

        let size = Scanner::calculate_dir_size(dir);
        assert!(size > 0);
        // hello(5) + world!(6) + test data here(14) = 25 bytes
        assert_eq!(size, 25);
    }

    #[test]
    fn test_scan_custom_dir_nonexistent() {
        let result = Scanner::scan_custom_dir("/nonexistent/path/12345");
        assert!(result.is_none());
    }
}
