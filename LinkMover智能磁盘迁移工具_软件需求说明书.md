---
AIGC:
  ContentProducer: '001191110102MAD55U9H0F10002'
  ContentPropagator: '001191110102MAD55U9H0F10002'
  Label: '1'
  ProduceID: '77ac16f6-59ed-47ad-9dba-2b2f89d110e9'
  PropagateID: '77ac16f6-59ed-47ad-9dba-2b2f89d110e9'
  ReservedCode1: 'ad86e587-9f3a-45ba-8e64-da9c5de10bee'
  ReservedCode2: 'ad86e587-9f3a-45ba-8e64-da9c5de10bee'
---

# LinkMover — 智能磁盘迁移工具 软件需求说明书

> 版本：v1.0  
> 日期：2026-09-21  
> 用途：指导 AI / 开发者进行软件开发

---

## 1 项目概述

### 1.1 背景与问题

Windows / macOS 用户普遍面临系统盘（C 盘 / 内置 SSD）空间不足的问题。大量软件将数据、缓存、配置写死在系统盘用户目录下（如 `AppData\Local\Docker`、`~/Library/Application Support/JetBrains`），动辄占用数十 GB。

现有解决方案的痛点：

| 现状 | 痛点 |
|---|---|
| 手动 mklink / ln -s | 门槛高，普通用户不会用命令行 |
| SymMover / Steam Mover | 需手动逐个选择源目录和目标盘，无预置规则 |
 | 傲梅分区助手 / DiskGenius | 偏磁盘级操作，非目录级链接迁移 |
| 直接卸载重装到其他盘 | 费时费力，可能丢失配置和数据 |

### 1.2 产品定位

**LinkMover** 是一款跨平台智能磁盘迁移工具，通过内置常见软件路径规则库，自动扫描系统盘中的大空间占用目录，一键迁移到目标盘并通过链接（Junction / Symbolic Link）保持原路径可用。

### 1.3 核心价值

- **自动发现**：内置 100+ 常见软件路径规则，打开即扫，无需手动选目录
- **一键迁移**：勾选 → 选目标盘 → 点"开始迁移"，自动完成 拷贝 + 删除 + 建链接
- **安全无损**：迁移前自动检测进程占用、原目录校验、失败自动回滚
- **跨平台**：Windows（mklink /J）+ macOS（ln -s）一套代码覆盖

### 1.4 目标用户

| 用户群体 | 特征 | 核心诉求 |
|---|---|---|
| 开发者 | 装有 Docker / IDE / SDK / 多语言运行时，系统盘常满 | 快速、安全地迁移开发工具数据 |
| 普通办公用户 | 装有飞书/钉钉/微信/WPS 等，不懂命令行 | 一键操作，不需要理解链接原理 |
| 设计师 / 视频创作者 | Adobe / Final Cut 等缓存巨大 | 自动发现缓存目录并迁移 |

### 1.5 技术选型

| 层 | 技术 | 理由 |
|---|---|---|
| 前端 UI | Vue 3 + Tailwind CSS + Headless UI | 生态成熟，组件丰富，开发快 |
| 桌面框架 | Tauri 2.0 | 跨平台，打包小（5-10MB），Rust 后端性能强 |
| 后端逻辑 | Rust | IO 密集型操作性能好，系统命令调用安全 |
| 打包分发 | Tauri 自动打包 .msi / .dmg | 安装包小，分发轻量 |
| 升级机制 | Tauri Updater | 支持自动检查更新 |

---

## 2 功能需求

### 2.1 功能架构总览

```
LinkMover
├── 首页仪表盘
│   ├── 系统盘空间概览
│   ├── 扫描结果列表
│   └── 快速操作入口
├── 扫描引擎
│   ├── 预置规则匹配
│   ├── 自定义目录扫描
│   ├── 目录大小计算
│   └── 复重/子目录联合扫描
├── 迁移引擎
│   ├── 进程检测与提示
│   ├── 拷贝（robocopy / ditto）
│   ├── 原目录删除
│   ├── 链接创建（mklink /J / ln -s）
│   ├── 链接验证
│   └── 失败回滚
├── 已迁移管理
│   ├── 已迁移项列表
│   ├── 还原（解除链接 + 搬回原盘）
│   └── 打开原目录
├── 设置
│   ├── 默认目标盘
│   ├── 迁移行为配置
│   ├── 规则库管理（查看/导入/更新）
│   └── 关于
```

### 2.2 首页仪表盘

#### 2.2.1 磁盘空间概览卡

**展示内容：**
- 系统盘（C: / Macintosh HD）总容量、已用、可用，环形进度条
- 可迁移目标盘列表（D: / E: / 外置硬盘），显示剩余空间
- 当检测到系统盘可用空间 < 20GB 时，磁盘图标变红 + "空间紧张"提示文案

**交互：**
- 点击磁盘卡片 → 显示该盘 Top 10 大目录（非递归，一层）

#### 2.2.2 扫描结果列表

**扫描触发时机：**
- 软件首次启动自动扫描
- 用户手动点击"重新扫描"按钮

**列表展示：**

| 列 | 内容 | 说明 |
|---|---|---|
| 勾选框 | ☐ / ☑ | 支持全选 / 反选 |
| 图标 | 软件图标 | 从 exe / app 中提取，匹配不到用通用图标 |
| 名称 | 软件名 | 如 "Docker"、"JetBrains缓存" |
| 路径 | 原始完整路径 | 鼠标悬停 tooltip 显示 |
| 大小 | XX.X GB | 降序排列 |
| 状态 | 待迁移 / 已迁移 / 占用中 / 不兼容 | 不同颜色区分 |
| 操作 | [迁移] 按钮 | 单项迁移入口 |

**交互：**
- 顶部工具栏：全选 / 反选 / 排序（按大小/名称） / 筛选（仅显示 >500MB）
- 底部固定栏：已勾选 N 项，共 XX GB | [目标盘 ▼] | [开始迁移]
- 列表项左滑（macOS）/ 右键菜单（Windows）：打开目录、排除此项
- 已迁移项显示绿色 "已迁移" 标签 + 链接目标路径

### 2.3 扫描引擎

#### 2.3.1 预置规则库

**规则数据结构（JSON）：**

```json
{
  "version": "2.0.0",
  "rules": [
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
      "stopCommand": {
        "windows": "wsl --shutdown && net stop com.docker.service",
        "macos": "osascript -e 'quit app \"Docker\"'"
      },
      "excludePatterns": ["*.log", "tmp/*"],
      "minSizeMB": 100
    }
  ]
}
```

**规则库覆盖范围（v1.0 目标 100+ 条）：**

| 分类 | 软件示例 |
|---|---|
| 开发工具 | Docker、JetBrains（IDEA/PyCharm/WebStorm/DataGrip）、VS Code、Cursor、Gradle、Maven(.m2)、Cargo、Rustup、Android Studio、Xcode |
| 编程语言运行时 | pip cache、npm cache、pnpm store、yarn cache、Bun、Go modules、Pyenv |
| 办公协作 | 飞书 LarkShell、钉钉 DingTalk、微信 Tencent、企业微信、WPS kingsoft、QQ、Notion、飞书凌境 |
| 浏览器 | Chrome、Edge、Tabbit Browser、Firefox |
| AI/LLM 工具 | AnythingLLM、Doubao（豆包）、Kimi Desktop、Ollama、ComfyUI、LM Studio |
| 设计/创作 | Adobe（AE/PR/PS缓存）、Final Cut Pro、DaVinci Resolve、OBS Studio |
| 容器/虚拟机 | Docker、WSL 发行版、OrbStack、UTM、Parallels |
| 系统工具 | CrashDumps、Windows Temp、Playwright、Cypress |
| 游戏平台 | Steam、Epic、WeGame（可选迁移游戏库） |
| 网盘/下载 | 百度网盘、阿里云盘、迅雷、坚果云 |
| 其他 | Spotify、网易云音乐、Foxit PDF、Logitech Options |

#### 2.3.2 扫描流程

```
1. 加载规则库（内置 + 用户自定义）
2. 展开环境变量（%LOCALAPPDATA% → C:\Users\xxx\AppData\Local）
3. 逐条匹配路径是否存在
4. 对存在的路径计算目录大小（并行计算，多线程）
5. 过滤 < minSizeMB 的结果
6. 按 size 降序排列
7. 检测目录是否已是链接（已在列表中标记"已迁移"）
8. 返回结果列表
```

**性能要求：**
- 100 条规则全量扫描 < 5 秒
- 目录大小计算用多线程并行，无阻塞 UI（进度条显示"扫描中... X/100"）
- 扫描可取消

#### 2.3.3 自定义目录扫描

- 用户可手动添加任意目录到扫描列表
- 支持拖拽文件夹到界面
- 手动添加的目录标记为"自定义"，不纳入规则库

### 2.4 迁移引擎

#### 2.4.1 迁移前置检查

**必须全部通过才允许执行迁移：**

| 检查项 | 通过条件 | 不通过处理 |
|---|---|---|
| 进程检测 | needStopProcesses 中的进程均未运行 | 弹窗提示"请先退出 XXX"，提供"已退出，重试"按钮 |
| 目标盘空间 | 目标盘可用空间 > 源目录大小 × 1.1（10%余量） | 标红提示空间不足，禁止迁移 |
| 源目录可读 | 有读取权限 | 提示权限不足 |
| 目标目录可写 | 目标路径不存在或为空 | 提示路径冲突 |
| 源目录非链接 | 源目录不是已有的 Junction / Symlink | 跳过并提示"已是链接" |
| 磁盘类型检查 | 目标盘非网络驱动器 / 光驱 | 提示不支持 |

#### 2.4.2 迁移执行流程

```
对每个勾选的迁移项，顺序执行：

Step 1: 创建目标目录
  Windows: E:\LinkMover\Docker\
  macOS:   /Volumes/Data/LinkMover/Docker/

Step 2: 拷贝数据
  Windows: robocopy <源> <目标> /E /COPYALL /R:1 /W:1 /XJ
  macOS:   ditto <源> <目标>
  - 实时进度回调（当前文件、已拷贝/总大小、速度）
  - 可取消，取消后清理已拷贝的目标目录

Step 3: 校验目标
  - 目标目录大小与源目录大小比对（误差 < 1%）
  - 关键文件存在性检查（docker_data.vhdx 等）
  - 校验失败 → 跳到 Step 5 回滚

Step 4: 切换链接
  4a. 删除原目录（rmdir /S /Q 或 rm -rf）
  4b. 创建链接
      Windows: mklink /J "<原路径>" "<目标路径>"
      macOS:   ln -s "<目标路径>" "<原路径>"
  4c. 验证链接有效性（读测试：尝试列举链接路径内容）
  4d. 验证失败 → 4e
  4e. 回滚：删除链接 → 把目标目录重命名搬回原路径

Step 5: 回滚（仅在失败时）
  - 如果原目录已删除但链接创建失败：
    删除目标目录 → 重新 robocopy 目标 → 原路径
  - 记录失败日志

Step 6: 更新状态
  - 成功 → 列表项状态变绿"已迁移"
  - 失败 → 列表项状态变红"迁移失败"，可查看日志
```

#### 2.4.3 批量迁移

- 多项迁移时**串行执行**（避免并发IO冲突 + 磁盘性能下降）
- 总进度条 + 当前项进度条
- 某项失败不影响后续项（可勾选"失败时暂停"）
- 全部完成后弹出迁移报告（成功 X 项 / 失败 Y 项 / 共释放 XX GB）

#### 2.4.4 迁移日志

每个迁移项生成一条日志记录，包含：

```
[2026-09-21 16:30:00] [INFO] 开始迁移 Docker
[2026-09-21 16:30:01] [INFO] 拷贝 C:\...\Docker → E:\LinkMover\Docker (10.04 GB)
[2026-09-21 16:32:15] [INFO] 拷贝完成，耗时 2m15s，平均速度 74.4 MB/s
[2026-09-21 16:32:16] [INFO] 校验通过：大小匹配 (10.04 GB = 10.04 GB)
[2026-09-21 16:32:17] [INFO] 删除原目录 C:\...\Docker
[2026-09-21 16:32:18] [INFO] 创建 Junction: C:\...\Docker → E:\LinkMover\Docker
[2026-09-21 16:32:19] [INFO] 验证通过：链接可读
[2026-09-21 16:32:19] [INFO] ✅ Docker 迁移成功
```

### 2.5 已迁移管理

#### 2.5.1 已迁移列表

- 独立 Tab 页，展示所有已迁移项
- 每项显示：名称、原路径 → 目标路径、迁移时间、大小
- 操作列：[还原] [打开目录] [打开目标]

#### 2.5.2 还原功能

```
还原步骤：
1. 删除链接（rmdir 链接路径，不跟随）
2. robocopy 目标 → 原路径
3. 校验大小
4. 删除目标目录
5. 状态更新为"未迁移"
```

- 还原前同样检测进程占用
- 还原前确认目标盘（原盘）空间足够

### 2.6 设置

| 设置项 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| 默认目标盘 | 下拉选择 | 空间最大的非系统盘 | 新迁移项的默认目标 |
| 目标目录命名 | 文本 | `{盘}:\LinkMover\{软件名}` | 支持 {software} {date} 变量 |
| 最小扫描大小 | 滑动条 | 100MB | 小于此值的目录不显示 |
| 迁移前自动备份 | 开关 | 关 | 警告: 大目录备份需额外时间 |
| 迁移失败时暂停 | 开关 | 开 | 某项失败时暂停后续迁移 |
| 自动扫描间隔 | 下拉 | 每次启动 | 启动时/每天/手动 |
| 规则库自动更新 | 开关 | 开 | 从服务器拉取最新规则库 |
| 开机自启动 | 开关 | 关 | 随系统启动 |
| 主题 | 切换 | 跟随系统 | 浅色/深色/跟随系统 |
| 语言 | 下拉 | 简体中文 | 简中/English |

---

## 3 非功能需求

### 3.1 性能

| 指标 | 要求 |
|---|---|
| 启动时间 | 冷启动 < 1.5 秒 |
| 100 条规则扫描 | < 5 秒（含目录大小计算） |
| 目录大小计算 | 多线程并行，100GB 目录 < 10 秒 |
| 拷贝速度 | 不低于 robocopy / ditto 原生速度的 95% |
| 内存占用 | 常驻 < 100MB，迁移时 < 200MB |
| 安装包大小 | Windows .msi < 8MB / macOS .dmg < 10MB |

### 3.2 安全性

| 要求 | 说明 |
|---|---|
| 失败回滚 | 迁移任何步骤失败，必须恢复到迁移前状态 |
| 源数据保护 | 删除原目录前必须完成目标校验 |
| 日志完整性 | 所有操作步骤写入日志，可追溯 |
| 不修改系统注册表 | 链接创建只调用 mklink / ln -s，不写注册表 |
| 不修改软件配置文件 | 不改动被迁移软件的 settings.json 等 |
| 管理员权限最小化 | 仅迁移操作需要提权，扫描/浏览不需要 |

### 3.3 可靠性

| 要求 | 说明 |
|---|---|
| 断电恢复 | 拷贝中断后重新打开软件，检测到未完成迁移，提示"检测到上次迁移中断，是否清理残留？" |
| 链接完整性检查 | 每次启动时验证已迁移链接是否有效，失效则告警 |
| 大目录校验 | > 5GB 的目录，拷贝后校验文件数量 + 总大小 |

### 3.4 兼容性

| 平台 | 版本要求 |
|---|---|
| Windows | 10 (1903+) / 11，x64 |
| macOS | 12 Monterey+，Universal Binary (Intel + Apple Silicon) |
| 文件系统 | NTFS / APFS / exFAT（目标盘） |
| 权限模型 | Windows UAC / macOS TCC（Full Disk Access） |

### 3.5 可维护性

- 规则库与代码分离（JSON 文件），可独立更新
- 支持规则库在线更新（GET 请求拉取最新 JSON）
- 日志文件按天滚动，保留 7 天

---

## 4 界面设计

### 4.1 设计原则

- **简洁现代**：参考 Linear / Raycast 风格，大留白、圆角、微动效
- **信息密度适中**：列表项一行展示核心信息，次要信息折叠
- **操作路径短**：从打开软件到完成迁移，点击次数 ≤ 4 次
- **深色模式**：完整支持浅色/深色/跟随系统

### 4.2 主界面布局

```
┌──────────────────────────────────────────────────────┐
│  LinkMover                          [⚡扫描] [⚙设置] │
├──────────┬───────────────────────────────────────────┤
│          │  ┌─────────────┐ ┌─────────┐ ┌─────────┐ │
│  📊 首页  │  │ C: 38.5GB   │ │ D: 45GB │ │ E: 62GB │ │
│  📁 已迁移│  │ 可用 /350GB │ │ 可用    │ │ 可用    │ │
│  ⚙ 设置  │  │ ████████░░  │ │ ███░░░  │ │ ████░░  │ │
│          │  └─────────────┘ └─────────┘ └─────────┘ │
│          │                                           │
│          │  可迁移项目 (15)            [全选] [反选]  │
│          │  ┌─────────────────────────────────────┐ │
│          │  │ ☑ 🐳 Docker              10.0 GB  [迁移]│
│          │  │ ☑ 📦 pip 缓存            11.6 GB  [迁移]│
│          │  │ ☑ 💬 飞书 LarkShell      14.4 GB  [迁移]│
│          │  │ ☐ 🔥 JetBrains 缓存      8.0 GB  [迁移]│
│          │  │ ☐ 🌐 Tabbit Browser      5.8 GB  [迁移]│
│          │  │ ☐ 💧 npm 缓存            3.6 GB  [迁移]│
│          │  │ ...                                  │ │
│          │  └─────────────────────────────────────┘ │
│          │                                           │
│          │  ┌─────────────────────────────────────┐ │
│          │  │ 已选 3 项 · 共 36.0 GB  目标:[E: ▼] │ │
│          │  │            [   开始迁移   ]          │ │
│          │  └─────────────────────────────────────┘ │
└──────────┴───────────────────────────────────────────┘
```

### 4.3 迁移进度界面

```
┌──────────────────────────────────────────────────────┐
│  正在迁移...                              [取消全部]  │
├──────────────────────────────────────────────────────┤
│                                                       │
│  总进度  ████████████░░░░░░░░  2/5  40%               │
│                                                       │
│  当前: pip 缓存 (11.6 GB)                             │
│  ┌─────────────────────────────────────────────────┐ │
│  │  ████████████████████░░░░░░░░░░  68%            │ │
│  │  7.9 GB / 11.6 GB  ·  82.3 MB/s  ·  剩余 45s   │ │
│  └─────────────────────────────────────────────────┘ │
│                                                       │
│  ✅ Docker              10.0 GB  已完成              │
│  🔄 pip 缓存            11.6 GB  迁移中...           │
│  ⏳ 飞书 LarkShell      14.4 GB  等待中               │
│                                                       │
│  日志:                                                │
│  [16:32] Docker 拷贝完成，校验通过                    │
│  [16:33] Docker 链接创建成功                          │
│  [16:33] 开始迁移 pip 缓存...                         │
│                                                       │
└──────────────────────────────────────────────────────┘
```

### 4.4 配色规范

**浅色主题：**

| 元素 | 色值 | 用途 |
|---|---|---|
| 背景 | `#F8FAFC` | 主背景 |
| 卡片 | `#FFFFFF` | 卡片/列表项 |
| 主色 | `#3B82F6` | 按钮、进度条、链接 |
| 成功 | `#22C55E` | 成功状态 |
| 警告 | `#F59E0B` | 占用中、空间紧张 |
| 危险 | `#EF4444` | 失败、删除 |
| 文字主 | `#1E293B` | 标题/正文 |
| 文字次 | `#64748B` | 描述/路径 |

**深色主题：**

| 元素 | 色值 | 用途 |
|---|---|---|
| 背景 | `#0F172A` | 主背景 |
| 卡片 | `#1E293B` | 卡片/列表项 |
| 主色 | `#60A5FA` | 按钮、进度条 |
| 成功 | `#4ADE80` | 成功状态 |
| 警告 | `#FBBF24` | 占用中 |
| 危险 | `#F87171` | 失败 |
| 文字主 | `#F1F5F9` | 标题/正文 |
| 文字次 | `#94A3B8` | 描述/路径 |

### 4.5 交互细节

| 场景 | 交互 |
|---|---|
| 扫描中 | 顶部 Skeleton 骨架屏 + 进度文字 "扫描中... 23/100" |
| 鼠标悬停列表项 | 背景浅灰高亮 + 右侧操作按钮淡入 |
| 点击"迁移" | 弹出确认弹窗，显示源/目标路径 + 大小 + "确认迁移" |
| 进程占用 | 黄色提示条 "Docker 正在运行，请先退出后重试" + [已退出,重试] |
| 迁移成功 | Toast 通知 + 列表项变绿 + 磁盘卡片数字实时更新 |
| 迁移失败 | 红色 Toast + 列表项变红 + [查看日志] 按钮 |
| 链接失效 | 启动时检测到失效链接 → 首页顶部红色告警条 |

---

## 5 预置规则库完整清单

### 5.1 开发工具

| ID | 名称 | Windows 路径 | macOS 路径 | 需停止进程 |
|---|---|---|---|---|
| docker | Docker | `%LOCALAPPDATA%\Docker` | `~/Library/Containers/com.docker.docker` | Docker Desktop, com.docker.service, wslservice |
| jetbrains-cache | JetBrains 缓存 | `%LOCALAPPDATA%\JetBrains` | `~/Library/Caches/JetBrains` | idea64, pycharm64, webstorm64 |
| jetbrains-config | JetBrains 配置 | `%APPDATA%\JetBrains` | `~/Library/Application Support/JetBrains` | idea64, pycharm64 |
| vscode | VS Code | `%APPDATA%\Code` | `~/Library/Application Support/Code` | Code |
| cursor | Cursor | `%APPDATA%\Cursor` | `~/Library/Application Support/Cursor` | Cursor |
| android-studio | Android Studio | `%LOCALAPPDATA%\Android` | `~/Library/Android` | studio64 |
| gradle | Gradle 缓存 | `%USERPROFILE%\.gradle` | `~/.gradle` | - |
| maven | Maven 仓库 | `%USERPROFILE%\.m2` | `~/.m2` | - |
| cargo | Cargo 缓存 | `%USERPROFILE%\.cargo` | `~/.cargo` | - |
| rustup | Rustup 工具链 | `%USERPROFILE%\.rustup` | `~/.rustup` | - |
| qoderwork | Qoder | `%USERPROFILE%\.qoderwork` | `~/.qoderwork` | Qoder |
| codefree | CodeFree | `%USERPROFILE%\.codefree` | `~/.codefree` | - |
| xcode-derived | Xcode DerivedData | - | `~/Library/Developer/Xcode/DerivedData` | Xcode |
| xcode-ios | Xcode iOS Device Support | - | `~/Library/Developer/Xcode/iOS DeviceSupport` | Xcode |
| cocoapods | CocoaPods 缓存 | - | `~/Library/Caches/CocoaPods` | - |
| homebrew | Homebrew 缓存 | - | `~/Library/Caches/Homebrew` | - |
| go-build | Go 构建缓存 | `%LOCALAPPDATA%\go-build` | `~/Library/Caches/go-build` | - |
| bun | Bun 缓存 | `%USERPROFILE%\.bun` | `~/.bun` | - |

### 5.2 编程语言运行时缓存

| ID | 名称 | Windows 路径 | macOS 路径 | 需停止进程 |
|---|---|---|---|---|
| pip-cache | pip 缓存 | `%LOCALAPPDATA%\pip` | `~/Library/Caches/pip` | - |
| npm-cache | npm 缓存 | `%LOCALAPPDATA%\npm-cache` | `~/.npm` | - |
| pnpm-store | pnpm store | `%LOCALAPPDATA%\pnpm` | `~/Library/pnpm` | - |
| yarn-cache | Yarn 缓存 | `%LOCALAPPDATA%\Yarn` | `~/Library/Caches/Yarn` | - |
| pyenv | Pyenv 版本 | `%USERPROFILE%\.pyenv` | `~/.pyenv` | - |
| nvm | NVM 版本 | `%APPDATA%\nvm` | `~/.nvm` | - |
| conda | Conda 缓存 | `%USERPROFILE%\.conda` | `~/.conda` | - |
| uv-cache | uv 缓存 | `%APPDATA%\uv` | `~/Library/Caches/uv` | - |

### 5.3 办公协作

| ID | 名称 | Windows 路径 | macOS 路径 | 需停止进程 |
|---|---|---|---|---|
| lark | 飞书 | `%APPDATA%\LarkShell` | `~/Library/Application Support/LarkShell` | Lark, Feishu |
| dingtalk | 钉钉 | `%LOCALAPPDATA%\DingTalk_*` | `~/Library/Application Support/DingTalk` | DingTalk |
| wechat | 微信 | `%APPDATA%\Tencent\xwechat` | `~/Library/Containers/com.tencent.xinWeChat` | WeChat, Weixin |
| wps-kingsoft | WPS | `%APPDATA%\kingsoft`, `%LOCALAPPDATA%\kingsoft` | `~/Library/Application Support/Kingsoft` | wps, et, wpp |
| qq | QQ | `%APPDATA%\Tencent\QQ` | `~/Library/Containers/com.tencent.qq` | QQ |
| notion | Notion | `%APPDATA%\Notion` | `~/Library/Application Support/Notion` | Notion |
| yuque | 语雀 | `%APPDATA%\yuque-desktop` | `~/Library/Application Support/yuque-desktop` | yuque |
| feishu-lingjing | 飞书凌境 | `%APPDATA%\LarkShell\sdk_storage` | `~/Library/Application Support/LarkShell/sdk_storage` | Lark |

### 5.4 浏览器

| ID | 名称 | Windows 路径 | macOS 路径 | 需停止进程 |
|---||---|---|---|
| chrome | Chrome 用户数据 | `%LOCALAPPDATA%\Google\Chrome\User Data` | `~/Library/Application Support/Google/Chrome` | chrome |
| edge | Edge 用户数据 | `%LOCALAPPDATA%\Microsoft\Edge\User Data` | `~/Library/Application Support/Microsoft Edge` | msedge |
| tabbit | Tabbit Browser | `%LOCALAPPDATA%\Tabbit Browser` | - | Tabbit Browser |
| firefox | Firefox | `%APPDATA%\Mozilla\Firefox` | `~/Library/Application Support/Firefox` | firefox |

### 5.5 AI / LLM 工具

| ID | 名称 | Windows 路径 | macOS 路径 | 需停止进程 |
|---|---|---|---|---|
| anythingllm | AnythingLLM | `%APPDATA%\anythingllm-desktop` | `~/Library/Application Support/anythingllm-desktop` | AnythingLLM |
| doubao | 豆包 | `%LOCALAPPDATA%\Doubao` | `~/Library/Application Support/Doubao` | Doubao |
| kimi | Kimi Desktop | `%APPDATA%\kimi-desktop` | `~/Library/Application Support/kimi-desktop` | Kimi |
| ollama | Ollama 模型 | `%USERPROFILE%\.ollama` | `~/.ollama` | ollama |
| lm-studio | LM Studio | `%USERPROFILE%\.cache\lm-studio` | `~/Library/Application Support/LM Studio` | LM Studio |
| comfyui | ComfyUI | `%LOCALAPPDATA%\@comfyorgcomfyui-electron-updater` | `~/Library/Application Support/ComfyUI` | ComfyUI |
| openai-codex | OpenAI Codex | `%LOCALAPPDATA%\OpenAI` | `~/Library/Containers/com.openai.chat` | Codex |

### 5.6 设计/创作

| ID | 名称 | Windows 路径 | macOS 路径 | 需停止进程 |
|---|---|---|---|---|
| adobe-cache | Adobe 缓存 | `%APPDATA%\Adobe`, `%LOCALAPPDATA%\Adobe` | `~/Library/Application Support/Adobe`, `~/Library/Caches/Adobe` | Adobe Premiere, Photoshop, AfterFX |
| davinci | DaVinci Resolve | `%APPDATA%\Blackmagic Design` | `~/Library/Application Support/Blackmagic Design` | Resolve |
| obs | OBS Studio | `%APPDATA%\obs-studio` | `~/Library/Application Support/obs-studio` | obs64 |
| final-cut | Final Cut Pro | - | `~/Movies/Final Cut Pro` | FCPX |
| blender | Blender 缓存 | `%APPDATA%\Blender Foundation` | `~/Library/Application Support/Blender` | blender |

### 5.7 容器/虚拟机

| ID |名称 | Windows 路径 | macOS 路径 | 需停止进程 |
|---|---|---|---|---|
| wsl-ubuntu | WSL Ubuntu | `%LOCALAPPDATA%\Packages\CanonicalGroupLimited.*` | - | wslservice |
| orbstack | OrbStack | - | `~/.orbstack` | OrbStack |
| utm | UTM 虚拟机 | - | `~/Library/Containers/com.utmapp.UTM` | UTM |
| parallels | Parallels VM | - | `~/Parallels` | Parallels |

### 5.8 系统工具

| ID | 名称 | Windows 路径 | macOS 路径 | 需停止进程 |
|---|---|---|---|---|
| crash-dumps | 崩溃转储 | `C:\CrashDumps` | `~/Library/Logs/DiagnosticReports` | - |
| windows-temp | Windows 临时文件 | `C:\Windows\Temp`, `%TEMP%` | - | - |
| playwright | Playwright 浏览器 | `%LOCALAPPDATA%\ms-playwright` | `~/Library/Caches/ms-playwright` | - |
| cypress | Cypress | `%LOCALAPPDATA%\Cypress` | `~/Library/Caches/Cypress` | - |
| pipx | pipx | `%USERPROFILE%\pipx` | `~/.local/pipx` | - |

### 5.9 游戏平台

| ID | 名称 | Windows 路径 | macOS 路径 | 需停止进程 |
|---|---|---|---|---|
| steam | Steam | `C:\Program Files (x86)\Steam\steamapps` | `~/Library/Application Support/Steam` | steam |
| epic | Epic Games | `C:\Program Files\Epic Games` | - | EpicGamesLauncher |
| wegame | WeGame | `%ProgramFiles%\Tencent\WeGame` | - | WeGame |

### 5.10 网盘/下载

| ID | 名称 | Windows 路径 | macOS 路径 | 需停止进程 |
|---|---|---|---|---|
| baidu-netdisk | 百度网盘 | `%APPDATA%\baidunetdisk` | `~/Library/Application Support/baidunetdisk` | baidunetdisk |
| aliyun-drive | 阿里云盘 | `%APPDATA%\aDrive` | `~/Library/Application Support/aDrive` | aDrive |
| thunder | 迅雷下载 | `%USERPROFILE%\迅雷下载` | `~/Downloads/迅雷下载` | Thunder |
| nutstore | 坚果云 | `%APPDATA%\NutstoreClient` | `~/Library/Application Support/Nutstore` | NutstoreClient |

### 5.11 其他

| ID | 名称 | Windows 路径 | macOS 路开发路径 | 需停止进程 |
|---|---|---|---|---|
| spotify | Spotify 缓存 | `%APPDATA%\Spotify` | `~/Library/Application Support/Spotify` | Spotify |
| netease-music | 网易云音乐 | `%APPDATA%\CloudMusic` | `~/Library/Containers/com.netease.163music` | cloudmusic |
| foxit-pdf | Foxit PDF | - | `~/Library/Application Support/FoxitPDFEditor` | FoxitPDFEditor |
| logitech | Logitech Options | `%LOCALAPPDATA%\LogiOptionsPlus` 或 `%PROGRAMDATA%\LogiOptionsPlus` | - | logioptionsplus |
| ima-copilot | IMA Copilot | `%LOCALAPPDATA%\ima.copilot` | - | ima.copilot |
| apifox | Apifox | `%APPDATA%\apifox` | `~/Library/Application Support/apifox` | Apifox |

---

## 6 技术实现要点

### 6.1 项目结构

```
linkmover/
├── src-tauri/                 # Rust 后端
│   ├── src/
│   │   ├── main.rs            # 入口
│   │   ├── commands.rs        # Tauri 命令（前端调用的接口）
│   │   ├── scanner.rs         # 扫描引擎
│   │   ├── migrator.rs        # 迁移引擎
│   │   ├── linker.rs          # 链接创建（mklink / ln -s）
│   │   ├── process_check.rs   # 进程检测
│   │   ├── models.rs          # 数据结构
│   │   └── platform.rs        # 平台适配
│   ├── rules/                 # 规则库
│   │   └── rules.json         # 预置规则（编译时嵌入）
│   ├── Cargo.toml
│   └── tauri.conf.json
├── src/                       # Vue 前端
│   ├── App.vue
│   ├── main.ts
│   ├── views/
│   │   ├── Dashboard.vue      # 首页仪表盘
│   │   ├── Migrated.vue       # 已迁移管理
│   │   └── Settings.vue       # 设置
│   ├── components/
│   │   ├── DiskCard.vue       # 磁盘卡片
│   │   ├── ScanList.vue       # 扫描结果列表
│   │   ├── MigrateDialog.vue  # 迁移确认弹窗
│   │   ├── ProgressPanel.vue  # 进度面板
│   │   └── SoftwareIcon.vue   # 软件图标
│   ├── stores/                # Pinia 状态管理
│   │   ├── scan.ts
│   │   └── migrate.ts
│   ├── composables/
│   │   ├── useScan.ts
│   │   └── useMigrate.ts
│   ├── styles/
│   │   └── theme.css          # 主题变量
│   └── types/
│       └── index.ts
├── package.json
├── vite.config.ts
└── tailwind.config.js
```

### 6.2 Rust 后端核心命令

```rust
#[tauri::command]
async fn scan_directories() -> Result<Vec<ScanResult>, String>;

#[tauri::command]
async fn migrate_directory(
    source: String,
    target: String,
    rule_id: Option<String>,
) -> Result<MigrationResult, String>;

#[tauri::command]
async fn check_processes(rule_id: String) -> Result<Vec<ProcessInfo>, String>;

#[tauri::command]
async fn stop_processes(rule_id: String) -> Result<(), String>;

#[tauri::command]
async fn restore_link(link_path: String) -> Result<(), String>;

#[tauri::command]
async fn get_disk_info() -> Result<Vec<DiskInfo>, String>;

#[tauri::command]
async fn verify_link(path: String) -> Result<bool, String>;

#[tauri::command]
async fn get_migrated_list() -> Result<Vec<MigratedItem>, String>;
```

### 6.3 扫描引擎实现要点

```rust
// 多线程并行计算目录大小
fn calculate_dir_size_parallel(path: &Path) -> u64 {
    use std::thread;
    use rayon::prelude::*;

    // 用 rayon 并行遍历
    let total_size: u64 = walkdir::WalkDir::new(path)
        .into_iter()
        .par_bridge()
        .filter_map(|e| e.ok())
        .filter(|e| e.file_type().is_file())
        .map(|e| e.metadata().map(|m| m.len()).unwrap_or(0))
        .sum();

    total_size
}
```

### 6.4 迁移引擎实现要点

```rust
// Windows: 调用 robocopy
fn robocopy_move(source: &str, target: &str) -> Result<(), MigrationError> {
    let output = std::process::Command::new("robocopy")
        .args(&[source, target, "/E", "/COPYALL", "/R:1", "/W:1", "/XJ", "/NFL", "/NDL"])
        .output();

    // robocopy 返回码 0-7 均为成功
    match output {
        Ok(o) if o.status.code().unwrap_or(1) <= 7 => Ok(()),
        _ => Err(MigrationError::CopyFailed),
    }
}

// Windows: 创建 Junction
fn create_junction(link: &str, target: &str) -> Result<(), MigrationError> {
    let output = std::process::Command::new("cmd")
        .args(&["/C", "mklink", "/J", link, target])
        .output();

    match output {
        Ok(o) if o.status.success() => Ok(()),
        _ => Err(MigrationError::LinkFailed),
    }
}

// macOS: 调用 ditto
fn ditto_move(source: &str, target: &str) -> Result<(), MigrationError> {
    let output = std::process::Command::new("ditto")
        .args(&[source, target])
        .output();

    match output {
        Ok(o) if o.status.success() => Ok(()),
        _ => Err(MigrationError::CopyFailed),
    }
}

// macOS: 创建 Symbolic Link
fn create_symlink(link: &str, target: &str) -> Result<(), MigrationError> {
    std::os::unix::fs::symlink(target, link)
        .map_err(|_| MigrationError::LinkFailed)
}
```

### 6.5 进程检测实现要点

```rust
// Windows: 用 sysinfo crate
fn check_running_processes(names: &[String]) -> Vec<ProcessInfo> {
    use sysinfo::{System, ProcessRefreshKind};

    let mut sys = System::new();
    sys.refresh_processes(ProcessRefreshKind::new());

    names.iter()
        .filter_map(|name| {
            sys.processes_by_name(name).next().map(|p| ProcessInfo {
                name: name.clone(),
                pid: p.pid().as_u32(),
            })
        })
        .collect()
}

// macOS: 用 pgrep 或 sysinfo
// macOS 还需要检查 TCC 权限（Full Disk Access）
fn check_full_disk_access() -> bool {
    // 尝试读取 ~/Library/Application Support 目录
    // 如果失败说明没有 Full Disk Access
    std::path::Path::new(&dirs::home_dir().unwrap())
        .join("Library/Application Support")
        .read_dir()
        .is_ok()
}
```

### 6.6 前端关键交互实现

```typescript
// 前端调用 Tauri 命令进行扫描
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'

// 扫描
async function scan() {
  loading.value = true
  results.value = await invoke('scan_directories')
  loading.value = false
}

// 迁移（监听实时进度事件）
async function migrate(items: MigrateItem[]) {
  // 监听进度事件
  const unlisten = await listen<ProgressEvent>('migrate-progress', (event) => {
    currentProgress.value = event.payload
  })

  // 执行迁移
  await invoke('migrate_directory_batch', { items })
  unlisten()
}
```

---

## 7 数据结构定义

### 7.1 ScanResult

```typescript
interface ScanResult {
  id: string                    // 规则 ID 或自定义 ID
  name: string                  // 显示名称
  icon: string                  // 图标标识符
  category: string              // 分类
  sourcePath: string            // 原始路径
  sizeBytes: number             // 目录大小（字节）
  sizeFormatted: string         // 格式化大小 "10.04 GB"
  status: 'pending' | 'migrated' | 'occupied' | 'incompatible'
  isLink: boolean               // 是否已是链接
  linkTarget?: string           // 如果是链接，指向哪里
  ruleId?: string               // 关联的规则 ID
  needStopProcesses: string[]   // 需要先停止的进程名
  safeToMove: boolean           // 是否安全迁移
}
```

### 7.2 MigrationTask

```typescript
interface MigrationTask {
  id: string
  scanResultId: string
  sourcePath: string
  targetPath: string
  sizeBytes: number
  status: 'queued' | 'copying' | 'verifying' | 'linking' | 'done' | 'failed' | 'rolled-back'
  progress: number              // 0-100
  copiedBytes: number
  speedBytesPerSec: number
  startedAt: string             // ISO timestamp
  completedAt?: string
  logs: LogEntry[]
}
```

### 7.3 MigratedItem

```typescript
interface MigratedItem {
  id: string
  name: string
  sourcePath: string            // 原路径（现在是链接）
  targetPath: string            // 实际数据所在路径
  sizeBytes: number
  linkType: 'junction' | 'symlink'
  migratedAt: string            // ISO timestamp
}
```

---

## 8 异常处理

### 8.1 常见异常与处理策略

| 异常场景 | 处理策略 | 用户提示 |
|---|---|---|
| 拷贝中文件被占用 | 重试 1 次，仍失败则回滚 | "文件被占用，已回滚。请关闭 XXX 后重试" |
| 目标盘空间不足 | 迁移前拦截 | "目标盘剩余空间不足，请选择其他盘" |
| 删除原目录失败 | 回滚：删目标目录，恢复原目录 | "删除原目录失败（可能被占用），已回滚" |
| 创建链接失败 | 回滚：把目标数据搬回原路径 | "链接创建失败，已将数据恢复到原位置" |
| 断电/崩溃中断 | 启动时检测残留 | "检测到上次迁移中断，是否清理残留文件？" |
| macOS 权限不足 | 提示授权 | "请在系统设置中授予完全磁盘访问权限" |
| 链接已存在 | 跳过，标记"已迁移" | "该目录已迁移，无需重复操作" |
| 网络驱动器 | 拒绝迁移 | "不支持迁移到网络驱动器" |

### 8.2 回滚流程

```
触发条件：迁移任何步骤失败

回滚步骤：
1. 如果原目录已删除：
   a. 删除已创建的链接（如果有）
   b. robocopy 目标 → 原路径（恢复数据）
   c. 校验原路径数据完整性
   d. 删除目标目录

2. 如果原目录未删除（拷贝阶段失败）：
   a. 删除目标目录
   b. 原目录不受影响

3. 记录回滚日志
4. 通知前端更新状态为 'rolled-back'
```

---

## 9 版本规划

### v1.0（MVP）

- 预置规则库 50 条（覆盖最常用软件）
- 自动扫描 + 列表展示
- 单项/批量迁移
- 进程检测 + 提示
- 失败回滚
- 已迁移列表 + 还原
- 深色/浅色主题
- Windows + macOS 双平台

### v1.1

- 规则库在线更新
- 自定义目录扫描
- 迁移日志查看器
- 磁盘大目录深度扫描（非规则库目录）

### v1.2

- 规则库扩展至 100+ 条
- 定时自动扫描 + 通知
- 命令行模式（CLI）
- 国际化（English）

### v2.0

- 缓存清理（不同于迁移，直接删缓存）
- 磁盘空间可视化分析（类似 DaisyDisk）
- 迁移建议引擎（基于使用习惯推荐迁移项）
- 规则库社区贡献（用户提交规则）

---

## 10 验收标准

| 验收项 | 标准 |
|---|---|
| 首次启动扫描 | 100 条规则 < 5 秒出结果 |
| 单项迁移 | Docker（10GB）迁移+链接全流程 < 3 分钟 |
| 批量迁移 | 5 项共 50GB 串行迁移，全部成功，可回滚 |
| 进程检测 | 准确识别 Docker/飞书/微信等运行状态 |
| 失败回滚 | 人为中断拷贝 → 数据完好恢复到原位置 |
| 还原功能 | 已迁移项还原后，原软件正常启动 |
| 链接验证 | 迁移完成 100% 通过读写验证 |
| 跨平台 | Windows 10/11 + macOS 12+ 均可正常运行 |
| UI 响应 | 扫描/迁移期间 UI 无卡顿（60fps） |
| 内存占用 | 常驻 < 100MB，迁移时 < 200MB |
| 安装包 | Windows .msi < 8MB / macOS .dmg < 10MB |

---

## 11 附录

### 11.1 竞品对比

| 特性 | LinkMover | SymMover | Steam Mover | FolderMove | 傲梅分区助手 |
|---|---|---|---|---|---|
| 自动扫描 | ✅ | ❌ | ❌ | ❌ | ❌ |
| 预置规则库 | ✅ 100+ | ❌ | ❌ | ❌ | ❌ |
| 跨平台 | ✅ Win+Mac | ❌ Win | ❌ Win | ❌ Win | ❌ Win |
| 进程检测 | ✅ | ❌ | ❌ | ❌ | ❌ |
| 失败回滚 | ✅ | ❌ | ❌ | ❌ | 部分 |
| 还原功能 | ✅ | ✅ | ❌ | ❌ | ❌ |
| 深色模式 | ✅ | ❌ | ❌ | ❌ | ❌ |
| 包体大小 | < 10MB | 2MB | 1MB | 5MB | 50MB+ |

### 11.2 参考资源

- Tauri 2.0 文档：https://v2.tauri.app/
- Vue 3 文档：https://vuejs.org/
- Tailwind CSS：https://tailwindcss.com/
- Rust sysinfo crate：https://docs.rs/sysinfo
- Windows mklink 文档：https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/mklink
- macOS ln 手册：https://ss64.com/mac/ln.html

---

> 本文档用于指导 AI 进行 LinkMover 软件开发，开发时应严格遵循本文档的功能定义、接口设计和数据结构。UI 实现应参考 Linear / Raycast 风格，确保界面美观、操作流畅、性能优秀。