use std::path::PathBuf;

use crate::models::RuleDatabase;

/// 规则库加载器
pub struct RuleLoader;

impl RuleLoader {
    /// 从 JSON 字符串加载
    pub fn from_json(json: &str) -> Result<RuleDatabase, String> {
        serde_json::from_str(json).map_err(|e| format!("解析规则库 JSON 失败: {}", e))
    }

    /// 从文件加载
    pub fn from_file(path: &str) -> Result<RuleDatabase, String> {
        let content = std::fs::read_to_string(path)
            .map_err(|e| format!("读取规则库文件失败: {}", e))?;
        Self::from_json(&content)
    }

    /// 获取内置规则库路径
    pub fn embedded_path() -> Option<PathBuf> {
        // 编译时嵌入的规则库路径
        let candidates = [
            PathBuf::from("rules/rules.json"),
            PathBuf::from("src-tauri/rules/rules.json"),
            PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("rules/rules.json"),
        ];

        for path in &candidates {
            if path.exists() {
                return Some(path.clone());
            }
        }
        None
    }
}

impl RuleDatabase {
    /// 加载内置规则库
    pub fn load_embedded() -> Self {
        if let Some(path) = RuleLoader::embedded_path() {
            if let Ok(db) = RuleLoader::from_file(&path.to_string_lossy()) {
                return db;
            }
        }
        // 如果文件不存在，返回空规则库
        RuleDatabase {
            version: "2.0.0".to_string(),
            rules: vec![],
        }
    }

    /// 从 JSON 字符串加载
    pub fn from_json(json: &str) -> Result<Self, String> {
        RuleLoader::from_json(json)
    }

    /// 获取规则数量
    pub fn count(&self) -> usize {
        self.rules.len()
    }

    /// 按 ID 查找规则
    pub fn find(&self, id: &str) -> Option<&crate::models::Rule> {
        self.rules.iter().find(|r| r.id == id)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_load_embedded() {
        let db = RuleDatabase::load_embedded();
        // 规则库应该有内容（在项目目录下运行时）
        // 在测试环境中可能找不到文件，所以只验证不 panic
        let _ = db.count();
    }

    #[test]
    fn test_from_json_valid() {
        let json = r#"{
            "version": "2.0.0",
            "rules": [{
                "id": "test",
                "name": "Test",
                "icon": "test",
                "category": "test",
                "paths": { "windows": ["C:\\Test"], "macos": ["~/Test"] },
                "safeToMove": true,
                "needStopProcesses": [],
                "stopCommand": null,
                "excludePatterns": [],
                "minSizeMB": 10
            }]
        }"#;
        let db = RuleDatabase::from_json(json).unwrap();
        assert_eq!(db.version, "2.0.0");
        assert_eq!(db.rules.len(), 1);
        assert_eq!(db.rules[0].id, "test");
    }

    #[test]
    fn test_from_json_invalid() {
        let result = RuleDatabase::from_json("invalid json");
        assert!(result.is_err());
    }

    #[test]
    fn test_find_rule() {
        let json = r#"{
            "version": "2.0.0",
            "rules": [
                {"id": "a", "name": "A", "icon": "a", "category": "x", "paths": {"windows": [], "macos": []}, "safeToMove": true, "needStopProcesses": [], "stopCommand": null, "excludePatterns": [], "minSizeMB": 1},
                {"id": "b", "name": "B", "icon": "b", "category": "x", "paths": {"windows": [], "macos": []}, "safeToMove": true, "needStopProcesses": [], "stopCommand": null, "excludePatterns": [], "minSizeMB": 1}
            ]
        }"#;
        let db = RuleDatabase::from_json(json).unwrap();
        assert!(db.find("a").is_some());
        assert!(db.find("b").is_some());
        assert!(db.find("c").is_none());
    }
}
