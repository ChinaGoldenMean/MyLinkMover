# LinkMover — 智能磁盘迁移工具

一款跨平台的磁盘空间管理工具，通过预置 100+ 常见软件路径规则，自动扫描系统盘中的大空间占用目录，一键迁移到其他盘并通过链接（Windows Junction / macOS Symlink）保持原路径可用。

> **版本**: v1.0.0 · **语言**: 简体中文 / English（规划中）· **授权**: 待确定

---

## ✨ 核心特性

- 🎯 **自动发现** — 内置 100+ 常见软件路径规则（Docker、JetBrains、VS Code、Chrome、飞书、微信、Ollama…），打开即扫
- ⚡ **一键迁移** — 勾选 → 选目标盘 → 开始，自动完成 拷贝 → 校验 → 删除原目录 → 创建链接
- 🛡️ **安全无损** — 迁移前进程检测、目标盘空间检查、拷贝后大小校验、失败自动回滚
- 🔗 **链接保持** — 使用系统原生机制：Windows `mklink /J`（Junction）、macOS `ln -s`（Symlink）
- 🔄 **还原功能** — 一键解除链接并将数据搬回原盘
- 💾 **崩溃恢复** — 断电/崩溃后重启自动检测残留，提示清理或恢复
- 🌓 **深色模式** — 完整支持浅色/深色/跟随系统
- 🪶 **轻量安装** — 基于 Tauri 2.0，Windows .msi < 8MB

---

## 🖥️ 支持平台

| 平台 | 版本 | 架构 |
|---|---|---|
| Windows | 10 (1903+) / 11 | x64 |
| macOS | 12 Monterey+ | Universal (Intel + Apple Silicon) |

> Linux 支持规划中。

---

## 🛠️ 技术栈

| 层 | 技术 | 说明 |
|---|---|---|
| 桌面框架 | [Tauri 2.0](https://v2.tauri.app/) | Rust 后端 + Web 前端，打包体积小 |
| 后端逻辑 | Rust 2021 Edition | IO 密集型操作性能强，系统调用安全 |
| 前端 UI | Vue 3 + TypeScript + Tailwind CSS | 生态成熟，组件丰富 |
| 状态管理 | Pinia | 轻量、TypeScript 友好 |
| 路由 | Vue Router 4 | 三页面导航 |
| 构建工具 | Vite + vue-tsc | 快速构建与类型检查 |
| 测试 | Vitest + jsdom | 单元测试 |
| 系统命令 | sysinfo / walkdir / rayon | 进程检测、目录遍历、并行计算 |

---

## 📦 项目结构

```
LinkMover/
├── src-tauri/                     # Rust 后端
│   ├── src/
│   │   ├── main.rs                # Tauri 进程入口
│   │   ├── lib.rs                 # 模块声明 + 日志初始化 + run()
│   │   ├── commands.rs            # 所有 #[tauri::command] 前端接口
│   │   ├── scanner.rs             # 扫描引擎（规则匹配 + 目录大小）
│   │   ├── migrator.rs            # 迁移引擎（拷贝 + 校验 + 回滚）
│   │   ├── linker.rs              # 链接创建与验证（Junction / Symlink）
│   │   ├── platform.rs            # 跨平台适配（路径展开、磁盘枚举）
│   │   ├── process_check.rs       # 进程检测与终止
│   │   ├── rules.rs               # 预置规则库加载
│   │   └── models.rs              # 数据结构定义（ScanResult / MigrationResult 等）
│   ├── Cargo.toml
│   └── tauri.conf.json
├── src/                           # Vue 3 前端
│   ├── main.ts                    # 应用入口
│   ├── App.vue                    # 根组件 + 路由视图
│   ├── router/                    # Vue Router 配置
│   ├── stores/                    # Pinia stores（scan / migrate / settings）
│   ├── views/                     # 页面级组件
│   │   ├── DashboardView.vue      # 首页仪表盘（磁盘概览 + 扫描列表）
│   │   ├── MigratedView.vue       # 已迁移管理（还原 + 查看）
│   │   └── SettingsView.vue       # 设置
│   ├── components/                # 复用组件
│   │   ├── DiskCard.vue           # 磁盘卡片（容量环形图）
│   │   ├── ScanList.vue           # 扫描结果列表
│   │   ├── MigrateDialog.vue      # 迁移确认弹窗
│   │   ├── ProgressPanel.vue      # 迁移进度面板
│   │   └── SoftwareIcon.vue       # 软件图标
│   ├── composables/               # 组合式函数（useScan / useMigrate / useTheme）
│   ├── types/                     # TypeScript 类型定义
│   ├── utils/                     # 工具函数
│   └── styles/theme.css           # 主题变量（浅/深色）
├── package.json
├── vite.config.ts
├── tailwind.config.js
├── tsconfig.json
└── build.bat                      # Windows 一键构建脚本
```

---

## 🚀 快速开始

### 前置要求

- **Node.js** ≥ 18
- **Rust** ≥ 1.70（通过 `rustup` 安装）
- **Windows**: Visual Studio Build Tools（C++ 工具链 + Windows SDK）
- **macOS**: Xcode Command Line Tools（`xcode-select --install`）

### 安装依赖

```bash
npm install
```

### 开发模式

```bash
npm run tauri dev
```

这会同时启动 Vite 开发服务器（http://localhost:1420）和 Tauri 桌面窗口。前端热更新即时生效。

### 生产构建

```bash
npm run tauri build
```

构建产物位于 `src-tauri/target/release/bundle/`：
- Windows: `nsis/LinkMover_1.0.0_x64-setup.exe`
- macOS: `dmg/LinkMover_1.0.0_aarch64.dmg`（或 universal）

### 一键构建（Windows）

双击或在命令行执行：

```bat
build.bat
```

该脚本会依次执行 `npm run build` 和 `tauri build --no-bundle`，最终产物为 `src-tauri/target/release/linkmover.exe`。

### 运行测试

```bash
npm run test          # 运行所有测试
npm run typecheck     # 仅类型检查
```

---

## 🔌 后端命令（Tauri Commands）

前端通过 `invoke()` 调用以下命令：

| 命令 | 说明 | 前端调用示例 |
|---|---|---|
| `scan_directories` | 扫描所有规则匹配的可迁移目录 | `invoke('scan_directories')` |
| `migrate_directory` | 迁移单个目录 | `invoke('migrate_directory', { sourcePath, targetDrive, name })` |
| `migrate_directory_batch` | 批量迁移（带进度事件） | `invoke('migrate_directory_batch', { request, targetDrive })` |
| `check_processes` | 检查进程占用 | `invoke('check_processes', { processNames })` |
| `stop_processes` | 停止指定进程 | `invoke('stop_processes', { processes })` |
| `restore_link` | 还原已迁移项 | `invoke('restore_link', { linkPath, targetPath, name })` |
| `get_disk_info` | 获取磁盘列表及容量信息 | `invoke('get_disk_info')` |
| `verify_link` | 验证链接有效性 | `invoke('verify_link', { path })` |
| `get_migrated_list` | 获取已迁移项列表 | `invoke('get_migrated_list')` |
| `open_in_explorer` | 在资源管理器中打开目录 | `invoke('open_in_explorer', { path })` |
| `check_crash_recovery` | 检查崩溃恢复日志 | `invoke('check_crash_recovery')` |

### 事件通信

迁移过程中后端通过 Tauri event 向前端推送实时进度：

```typescript
import { listen } from '@tauri-apps/api/event'

const unlisten = await listen('progress', (event) => {
  // event.payload: ProgressEvent { task_id, name, status, progress, copied_bytes, ... }
})
// 还原进度监听 'restore-progress'
```

---

## 🧠 规则库

预置规则库以 JSON 形式嵌入 Rust 二进制（编译时 include_str!），覆盖 100+ 条常见软件路径。每条规则定义：

```json
{
  "id": "docker",
  "name": "Docker",
  "icon": "docker",
  "category": "development",
  "paths": {
    "windows": ["%LOCALAPPDATA%\\Docker"],
    "macos": ["~/Library/Containers/com.docker.docker"]
  },
  "safeToMove": true,
  "needStopProcesses": ["Docker Desktop", "com.docker.service", "wslservice"],
  "minSizeMB": 100
}
```

**覆盖分类**:

| 分类 | 代表软件 |
|---|---|
| 开发工具 | Docker、JetBrains、VS Code、Cursor、Gradle、Maven、Cargo、Rustup、Android Studio |
| 编程语言运行时 | pip、npm、pnpm、yarn、Bun、Go modules、Pyenv、NVM、Conda、uv |
| 办公协作 | 飞书、钉钉、微信、WPS、QQ、Notion |
| 浏览器 | Chrome、Edge、Firefox |
| AI/LLM 工具 | Ollama、ComfyUI、LM Studio、AnythingLLM、豆包、Kimi |
| 设计创作 | Adobe、DaVinci Resolve、OBS Studio、Blender |
| 系统工具 | CrashDumps、Playwright、Cypress |

> 在线规则库更新功能规划中。

---

## 📋 迁移流程

```
前置检查 ──► 目标目录创建 ──► 数据拷贝 ──► 大小校验
   │                                      │
   │                          校验失败 ──► 回滚（删目标目录）
   │                                      │
   └──────────────────────────────────── 校验通过
                                          │
                                          ▼
                                    删除原目录
                                          │
                                          ▼
                                    创建链接
                                          │
                               链接无效 ──► 回滚（搬回原路径）
                                          │
                               链接有效 ──► 迁移完成 ✅
```

### 实现要点

- **Windows 拷贝**: `robocopy <源> <目标> /E /COPYALL /R:1 /W:1 /XJ`（返回码 0-7 均视为成功）
- **Windows 链接**: `cmd /C mklink /J "<原路径>" "<目标路径>"`
- **macOS 拷贝**: `ditto <源> <目标>`
- **macOS 链接**: `std::os::unix::fs::symlink(target, link)`
- **并行计算**: 使用 `rayon` + `walkdir` 多线程并行计算目录大小
- **异步执行**: 所有阻塞操作通过 `tokio::task::spawn_blocking` 放入后台线程

---

## 📝 日志

- **位置**: `%APPDATA%\LinkMover\logs\linkmover.log`（Windows）/ `~/Library/Application Support/LinkMover/logs/linkmover.log`（macOS）
- **级别**: 默认 `info`，设置环境变量 `RUST_LOG=debug` 可开启调试日志
- **同时输出**: stderr + 文件双写（Release 模式无控制台窗口时文件兜底）

---

## 🧪 单元测试

项目包含以下测试文件：

- `src/stores/scan.test.ts` — 扫描状态管理测试
- `src/stores/migrate.test.ts` — 迁移状态管理测试
- `src/stores/settings.test.ts` — 设置状态管理测试
- `src/types/index.test.ts` — 类型定义测试
- `src/mock/backend.test.ts` — 后端 Mock 测试

Rust 后端测试规划中（`cargo test`）。

---

## 🗺️ 版本规划

| 版本 | 状态 | 主要内容 |
|---|---|---|
| **v1.0** | ✅ MVP | 预置 50+ 规则、扫描、单项/批量迁移、进程检测、失败回滚、已迁移列表、还原、深色模式 |
| **v1.1** | 📋 规划 | 规则库在线更新、自定义目录扫描、迁移日志查看器、磁盘大目录深度扫描 |
| **v1.2** | 📋 规划 | 规则库扩展至 100+、定时自动扫描通知、命令行模式（CLI）、English 国际化 |
| **v2.0** | 📋 规划 | 缓存清理模式、磁盘空间可视化分析（类 DaisyDisk）、迁移建议引擎、社区规则库 |

---

## 🤝 与竞品对比

| 特性 | **LinkMover** | SymMover | Steam Mover | 傲梅分区助手 |
|---|---|---|---|---|
| 自动扫描 | ✅ | ❌ | ❌ | ❌ |
| 预置规则库 | ✅ 100+ | ❌ | ❌ | ❌ |
| 跨平台 | ✅ Win+Mac | ❌ Win | ❌ Win | ❌ Win |
| 进程检测 | ✅ | ❌ | ❌ | ❌ |
| 失败回滚 | ✅ | ❌ | ❌ | 部分 |
| 还原功能 | ✅ | ✅ | ❌ | ❌ |
| 崩溃恢复 | ✅ | ❌ | ❌ | ❌ |
| 深色模式 | ✅ | ❌ | ❌ | ❌ |
| 安装包大小 | < 10MB | 2MB | 1MB | 50MB+ |

---

## 📚 参考资源

- [Tauri 2.0 官方文档](https://v2.tauri.app/)
- [Vue 3 文档](https://vuejs.org/)
- [Tailwind CSS](https://tailwindcss.com/)
- [Rust sysinfo crate](https://docs.rs/sysinfo)
- [Rust rayon crate](https://docs.rs/rayon)
- [Windows mklink 文档](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/mklink)

---

## 📄 许可证

待确定。

---

> LinkMover — 让系统盘不再爆满，一个链接即可搞定。