/**
 * Mock 后端实现 — 模拟 Tauri invoke 命令的返回数据
 * 在非 Tauri 环境 (纯浏览器 / Node.js) 下提供真实合理的模拟数据
 * @author litiewang
 */
import type {
  ScanResult,
  DiskInfo,
  MigrationResult,
  MigratedItem,
  ProcessInfo,
  ProgressEvent,
  BatchMigrationItem,
  LogEntry,
  VerifyResult,
} from '@/types'

// ─── 工具函数 ──────────────────────────────────────────

/**
 * 展开 Windows 环境变量路径
 * 将 %LOCALAPPDATA% / %APPDATA% / %USERPROFILE% / %TEMP% / %ProgramFiles% 等替换为真实路径
 * 在浏览器环境下无法访问 process.env，直接使用当前用户的 fallback 路径
 * 当前用户: litiewang, 主目录: C:\Users\litiewang
 */
function expandPath(path: string): string {
  // 尝试通过全局 process 获取环境变量（Node.js / Tauri 环境可用）
  const getEnv = (key: string): string | undefined => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const g = globalThis as any
      if (g.process && g.process.env) {
        return g.process.env[key]
      }
    } catch {
      // 浏览器环境下忽略
    }
    return undefined
  }

  const localAppData = getEnv('LOCALAPPDATA') || `C:\\Users\\litiewang\\AppData\\Local`
  const appData = getEnv('APPDATA') || `C:\\Users\\litiewang\\AppData\\Roaming`
  const userProfile = getEnv('USERPROFILE') || `C:\\Users\\litiewang`
  const temp = getEnv('TEMP') || `${localAppData}\\Temp`
  const programFiles = getEnv('ProgramFiles') || `C:\\Program Files`
  const programFilesX86 = getEnv('ProgramFiles(x86)') || `C:\\Program Files (x86)`

  const envMap: Record<string, string> = {
    '%LOCALAPPDATA%': localAppData,
    '%APPDATA%': appData,
    '%USERPROFILE%': userProfile,
    '%TEMP%': temp,
    '%TMP%': temp,
    '%ProgramFiles%': programFiles,
    '%ProgramFiles(x86)%': programFilesX86,
  }
  let result = path
  for (const [envVar, realPath] of Object.entries(envMap)) {
    result = result.replaceAll(envVar, realPath)
  }
  return result
}

/** 格式化字节大小为人类可读字符串 */
function formatSize(bytes: number): string {
  const gb = bytes / (1024 * 1024 * 1024)
  if (gb >= 1) {
    return `${gb.toFixed(1)} GB`
  }
  const mb = bytes / (1024 * 1024)
  if (mb >= 1) {
    return `${mb.toFixed(0)} MB`
  }
  const kb = bytes / 1024
  return `${kb.toFixed(1)} KB`
}

/** 生成当前时间戳 ISO 字符串 */
function now(): string {
  return new Date().toISOString()
}

/** 模拟异步延迟 */
function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** 生成日志条目 */
function makeLog(level: LogEntry['level'], message: string): LogEntry {
  return { timestamp: now(), level, message }
}

// ─── Mock: scan_directories ───────────────────────────

/**
 * 模拟扫描目录结果
 * 返回 15+ 项，包含 Docker / pip / 飞书 / JetBrains / npm 等
 * 大小随机但合理，符合需求说明书示例
 */
export function mockScanDirectories(): ScanResult[] {
  const items: ScanResult[] = [
    {
      id: 'pip-cache',
      name: 'pip 缓存',
      icon: 'python',
      category: 'runtime',
      source_path: expandPath('%LOCALAPPDATA%\\pip'),
      size_bytes: 12425110751, // 11.57 GB
      size_formatted: '11.6 GB',
      status: 'pending',
      is_link: false,
      link_target: null,
      rule_id: 'pip-cache',
      need_stop_processes: [],
      safe_to_move: true,
    },
    {
      id: 'jetbrains-cache',
      name: 'JetBrains 缓存',
      icon: 'jetbrains',
      category: 'development',
      source_path: expandPath('%LOCALAPPDATA%\\JetBrains'),
      size_bytes: 8987594575, // 8.37 GB
      size_formatted: '8.4 GB',
      status: 'pending',
      is_link: false,
      link_target: null,
      rule_id: 'jetbrains-cache',
      need_stop_processes: ['idea64', 'pycharm64', 'webstorm64'],
      safe_to_move: true,
    },
    {
      id: 'npm-cache',
      name: 'npm 缓存',
      icon: 'npm',
      category: 'runtime',
      source_path: expandPath('%LOCALAPPDATA%\\npm-cache'),
      size_bytes: 4132501794, // 3.85 GB
      size_formatted: '3.9 GB',
      status: 'pending',
      is_link: false,
      link_target: null,
      rule_id: 'npm-cache',
      need_stop_processes: [],
      safe_to_move: true,
    },
    {
      id: 'edge',
      name: 'Edge 用户数据',
      icon: 'edge',
      category: 'browser',
      source_path: expandPath('%LOCALAPPDATA%\\Microsoft\\Edge\\User Data'),
      size_bytes: 3813693065, // 3.55 GB
      size_formatted: '3.6 GB',
      status: 'pending',
      is_link: false,
      link_target: null,
      rule_id: 'edge',
      need_stop_processes: ['msedge'],
      safe_to_move: true,
    },
    {
      id: 'rustup',
      name: 'Rustup 工具链',
      icon: 'rust',
      category: 'runtime',
      source_path: expandPath('%USERPROFILE%\\.rustup'),
      size_bytes: 2800985099, // 2.61 GB
      size_formatted: '2.6 GB',
      status: 'pending',
      is_link: false,
      link_target: null,
      rule_id: 'rustup',
      need_stop_processes: [],
      safe_to_move: true,
    },
    {
      id: 'vscode',
      name: 'VS Code',
      icon: 'vscode',
      category: 'development',
      source_path: expandPath('%APPDATA%\\Code'),
      size_bytes: 1560320941, // 1.45 GB
      size_formatted: '1.5 GB',
      status: 'pending',
      is_link: false,
      link_target: null,
      rule_id: 'vscode',
      need_stop_processes: ['Code'],
      safe_to_move: true,
    },
    {
      id: 'chrome',
      name: 'Chrome 用户数据',
      icon: 'chrome',
      category: 'browser',
      source_path: expandPath('%LOCALAPPDATA%\\Google\\Chrome\\User Data'),
      size_bytes: 1542772169, // 1.44 GB
      size_formatted: '1.4 GB',
      status: 'pending',
      is_link: false,
      link_target: null,
      rule_id: 'chrome',
      need_stop_processes: ['chrome'],
      safe_to_move: true,
    },
    {
      id: 'codefree',
      name: 'CodeFree 数据',
      icon: 'codefree',
      category: 'development',
      source_path: expandPath('%APPDATA%\\CodeFree'),
      size_bytes: 1084129351, // 1.01 GB
      size_formatted: '1.0 GB',
      status: 'pending',
      is_link: false,
      link_target: null,
      rule_id: 'codefree',
      need_stop_processes: [],
      safe_to_move: true,
    },
    {
      id: 'gradle',
      name: 'Gradle 缓存',
      icon: 'gradle',
      category: 'runtime',
      source_path: expandPath('%USERPROFILE%\\.gradle'),
      size_bytes: 1208228921, // 1.13 GB
      size_formatted: '1.1 GB',
      status: 'pending',
      is_link: false,
      link_target: null,
      rule_id: 'gradle',
      need_stop_processes: [],
      safe_to_move: true,
    },
    {
      id: 'vscode-extensions',
      name: 'VS Code 扩展',
      icon: 'vscode',
      category: 'development',
      source_path: expandPath('%USERPROFILE%\\.vscode'),
      size_bytes: 1911950064, // 1.78 GB
      size_formatted: '1.8 GB',
      status: 'pending',
      is_link: false,
      link_target: null,
      rule_id: 'vscode-extensions',
      need_stop_processes: [],
      safe_to_move: true,
    },
    {
      id: 'temp',
      name: '临时文件',
      icon: 'temp',
      category: 'system',
      source_path: expandPath('%LOCALAPPDATA%\\Temp'),
      size_bytes: 657167156, // 626.7 MB
      size_formatted: '627 MB',
      status: 'pending',
      is_link: false,
      link_target: null,
      rule_id: 'temp',
      need_stop_processes: [],
      safe_to_move: true,
    },
    {
      id: 'cargo',
      name: 'Cargo 缓存',
      icon: 'rust',
      category: 'runtime',
      source_path: expandPath('%USERPROFILE%\\.cargo'),
      size_bytes: 563959518, // 537.8 MB
      size_formatted: '538 MB',
      status: 'pending',
      is_link: false,
      link_target: null,
      rule_id: 'cargo',
      need_stop_processes: [],
      safe_to_move: true,
    },
    {
      id: 'pnpm',
      name: 'pnpm 存储',
      icon: 'pnpm',
      category: 'runtime',
      source_path: expandPath('%LOCALAPPDATA%\\pnpm'),
      size_bytes: 282204956, // 269.1 MB
      size_formatted: '269 MB',
      status: 'pending',
      is_link: false,
      link_target: null,
      rule_id: 'pnpm',
      need_stop_processes: [],
      safe_to_move: true,
    },
    {
      id: 'pnpm-cache',
      name: 'pnpm 缓存',
      icon: 'pnpm',
      category: 'runtime',
      source_path: expandPath('%LOCALAPPDATA%\\pnpm-cache'),
      size_bytes: 193482083, // 184.5 MB
      size_formatted: '185 MB',
      status: 'pending',
      is_link: false,
      link_target: null,
      rule_id: 'pnpm-cache',
      need_stop_processes: [],
      safe_to_move: true,
    },
    {
      id: 'explorer-cache',
      name: '资源管理器缓存',
      icon: 'windows',
      category: 'system',
      source_path: expandPath('%LOCALAPPDATA%\\Microsoft\\Windows\\Explorer'),
      size_bytes: 136716320, // 130.4 MB
      size_formatted: '130 MB',
      status: 'pending',
      is_link: false,
      link_target: null,
      rule_id: 'explorer-cache',
      need_stop_processes: ['explorer'],
      safe_to_move: true,
    },
    {
      id: 'docker',
      name: 'Docker',
      icon: 'docker',
      category: 'development',
      source_path: expandPath('%LOCALAPPDATA%\\Docker'),
      size_bytes: 64041486, // 61.1 MB
      size_formatted: '61 MB',
      status: 'pending',
      is_link: false,
      link_target: null,
      rule_id: 'docker',
      need_stop_processes: ['Docker Desktop', 'com.docker.service', 'wslservice'],
      safe_to_move: true,
    },
    {
      id: 'yarn-cache',
      name: 'Yarn 缓存',
      icon: 'yarn',
      category: 'runtime',
      source_path: expandPath('%LOCALAPPDATA%\\Yarn'),
      size_bytes: 20474132, // 19.5 MB
      size_formatted: '20 MB',
      status: 'pending',
      is_link: false,
      link_target: null,
      rule_id: 'yarn-cache',
      need_stop_processes: [],
      safe_to_move: true,
    },
    {
      id: 'ollama',
      name: 'Ollama 模型',
      icon: 'ai',
      category: 'ai',
      source_path: expandPath('%USERPROFILE%\\.ollama'),
      size_bytes: 2463, // 2.4 KB
      size_formatted: '2.4 KB',
      status: 'pending',
      is_link: false,
      link_target: null,
      rule_id: 'ollama',
      need_stop_processes: ['ollama'],
      safe_to_move: true,
    },
  ]

  return items
}

// ─── Mock: get_disk_info ──────────────────────────────

/**
 * 模拟磁盘信息 — 使用当前用户机器真实磁盘数据
 * C: 系统盘 349.6GB/46GB可用, D: 数据盘 214.5GB/82GB可用, E: 数据盘 1296.9GB/933GB可用
 */
export function mockGetDiskInfo(): DiskInfo[] {
  return [
    {
      drive_letter: 'C:',
      label: '系统盘',
      total_bytes: 375291996672, // 349.6 GB
      used_bytes: 375291996672 - 49416749056, // ~303.6 GB used
      free_bytes: 49416749056, // 46 GB free
      is_system: true,
      disk_type: 'SSD',
    },
    {
      drive_letter: 'D:',
      label: '数据盘',
      total_bytes: 230427521024, // 214.5 GB
      used_bytes: 230427521024 - 88046829568, // ~132.5 GB used
      free_bytes: 88046829568, // 82 GB free
      is_system: false,
      disk_type: 'SSD',
    },
    {
      drive_letter: 'E:',
      label: '扩展盘',
      total_bytes: 1392580763648, // 1296.9 GB
      used_bytes: 1392580763648 - 1001668360192, // ~363.9 GB used
      free_bytes: 1001668360192, // 933 GB free
      is_system: false,
      disk_type: 'HDD',
    },
  ]
}

// ─── Mock: migrate_directory ──────────────────────────

/**
 * 模拟单个目录迁移
 * 包含延迟和进度回调
 */
export async function mockMigrateDirectory(
  sourcePath: string,
  targetPath: string,
  onProgress?: (event: ProgressEvent) => void,
): Promise<MigrationResult> {
  const taskId = `task-${Date.now()}`
  const logs: LogEntry[] = []

  // 阶段 1: 复制中
  logs.push(makeLog('info', `开始迁移: ${sourcePath} → ${targetPath}`))
  if (onProgress) {
    onProgress({
      task_id: taskId,
      name: sourcePath.split('\\').pop() || sourcePath,
      status: 'copying',
      progress: 0,
      copied_bytes: 0,
      total_bytes: 10 * 1024 * 1024 * 1024,
      speed_bytes_per_sec: 150 * 1024 * 1024, // 150 MB/s
      current_file: sourcePath,
      log: logs[logs.length - 1],
    })
  }

  // 模拟复制进度 (5 步)
  for (let i = 1; i <= 5; i++) {
    await delay(200)
    const progress = i * 20
    if (onProgress) {
      onProgress({
        task_id: taskId,
        name: sourcePath.split('\\').pop() || sourcePath,
        status: 'copying',
        progress,
        copied_bytes: (progress / 100) * 10 * 1024 * 1024 * 1024,
        total_bytes: 10 * 1024 * 1024 * 1024,
        speed_bytes_per_sec: 120 + Math.random() * 60 * 1024 * 1024,
        current_file: `${sourcePath}\\file_${i}.dat`,
        log: null,
      })
    }
  }

  // 阶段 2: 验证
  await delay(300)
  const verifyLog = makeLog('info', '验证文件完整性...')
  logs.push(verifyLog)
  if (onProgress) {
    onProgress({
      task_id: taskId,
      name: sourcePath.split('\\').pop() || sourcePath,
      status: 'verifying',
      progress: 100,
      copied_bytes: 10 * 1024 * 1024 * 1024,
      total_bytes: 10 * 1024 * 1024 * 1024,
      speed_bytes_per_sec: 0,
      current_file: null,
      log: verifyLog,
    })
  }

  // 阶段 3: 创建链接
  await delay(200)
  const linkLog = makeLog('info', `创建 Junction 链接: ${sourcePath} → ${targetPath}`)
  logs.push(linkLog)
  if (onProgress) {
    onProgress({
      task_id: taskId,
      name: sourcePath.split('\\').pop() || sourcePath,
      status: 'linking',
      progress: 100,
      copied_bytes: 10 * 1024 * 1024 * 1024,
      total_bytes: 10 * 1024 * 1024 * 1024,
      speed_bytes_per_sec: 0,
      current_file: null,
      log: linkLog,
    })
  }

  // 阶段 4: 完成
  await delay(100)
  const doneLog = makeLog('info', '迁移完成')
  logs.push(doneLog)
  if (onProgress) {
    onProgress({
      task_id: taskId,
      name: sourcePath.split('\\').pop() || sourcePath,
      status: 'done',
      progress: 100,
      copied_bytes: 10 * 1024 * 1024 * 1024,
      total_bytes: 10 * 1024 * 1024 * 1024,
      speed_bytes_per_sec: 0,
      current_file: null,
      log: doneLog,
    })
  }

  return {
    success: true,
    source_path: sourcePath,
    target_path: targetPath,
    message: '迁移成功',
    logs,
  }
}

// ─── Mock: migrate_directory_batch ────────────────────

/**
 * 模拟批量迁移
 * 串行执行每个项目，通过 onProgress 回调报告进度
 */
export async function mockMigrateDirectoryBatch(
  items: BatchMigrationItem[],
  targetDrive: string,
  onProgress?: (event: ProgressEvent) => void,
): Promise<MigrationResult[]> {
  const results: MigrationResult[] = []

  for (let i = 0; i < items.length; i++) {
    const item = items[i]
    const targetPath = `${targetDrive}\\LinkMover\\${item.name}`
    // 使用与 useMigrate.migrateBatch 中一致的 task_id 格式: task-${item.id}
    const taskId = `task-${item.id}`

    const result = await mockMigrateDirectory(
      item.source_path,
      targetPath,
      (event) => {
        if (onProgress) {
          // 覆盖 task_id 为 store 中实际的 task id，确保进度事件能匹配到正确的任务
          onProgress({ ...event, task_id: taskId })
        }
      },
    )

    results.push(result)

    // 项目间短暂停顿
    if (i < items.length - 1) {
      await delay(300)
    }
  }

  return results
}

// ─── Mock: check_processes ────────────────────────────

/**
 * 模拟检查进程占用
 * 返回空数组 (无进程占用)
 */
export function mockCheckProcesses(_paths: string[]): ProcessInfo[] {
  return []
}

// ─── Mock: stop_processes ─────────────────────────────

/**
 * 模拟停止进程
 */
export async function mockStopProcesses(_processes: ProcessInfo[]): Promise<boolean> {
  await delay(500)
  return true
}

// ─── Mock: get_migrated_list ──────────────────────────

/**
 * 模拟已迁移项列表
 * 返回空数组 — 已迁移项应仅包含通过本软件迁移的记录
 * 用户手动迁移的项（如 pip/npm/Docker）不应显示在此处
 */
export function mockGetMigratedList(): MigratedItem[] {
  return []
}

// ─── Mock: verify_link ────────────────────────────────

/**
 * 模拟验证链接
 * 返回验证结果对象
 */
export async function mockVerifyLink(_path: string): Promise<VerifyResult> {
  await delay(300)
  return {
    is_valid: true,
    target_path: 'D:\\LinkMover\\Steam',
    link_type: 'junction',
    message: '链接有效',
  }
}

// ─── Mock: restore_link ───────────────────────────────

/**
 * 模拟还原链接
 * 删除 junction 链接，将数据移回原位置
 */
export async function mockRestoreLink(
  sourcePath: string,
  targetPath: string,
  onProgress?: (event: ProgressEvent) => void,
): Promise<MigrationResult> {
  const taskId = `restore-${Date.now()}`
  const logs: LogEntry[] = []

  logs.push(makeLog('info', `开始还原: ${sourcePath} ← ${targetPath}`))
  if (onProgress) {
    onProgress({
      task_id: taskId,
      name: sourcePath.split('\\').pop() || sourcePath,
      status: 'copying',
      progress: 0,
      copied_bytes: 0,
      total_bytes: 6 * 1024 * 1024 * 1024,
      speed_bytes_per_sec: 100 * 1024 * 1024,
      current_file: targetPath,
      log: logs[0],
    })
  }

  // 模拟还原进度
  for (let i = 1; i <= 3; i++) {
    await delay(250)
    const progress = i * 33
    if (onProgress) {
      onProgress({
        task_id: taskId,
        name: sourcePath.split('\\').pop() || sourcePath,
        status: 'copying',
        progress,
        copied_bytes: (progress / 100) * 6 * 1024 * 1024 * 1024,
        total_bytes: 6 * 1024 * 1024 * 1024,
        speed_bytes_per_sec: 80 + Math.random() * 40 * 1024 * 1024,
        current_file: `${targetPath}\\file_${i}.dat`,
        log: null,
      })
    }
  }

  await delay(200)
  const doneLog = makeLog('info', '还原完成，链接已移除')
  logs.push(doneLog)
  if (onProgress) {
    onProgress({
      task_id: taskId,
      name: sourcePath.split('\\').pop() || sourcePath,
      status: 'done',
      progress: 100,
      copied_bytes: 6 * 1024 * 1024 * 1024,
      total_bytes: 6 * 1024 * 1024 * 1024,
      speed_bytes_per_sec: 0,
      current_file: null,
      log: doneLog,
    })
  }

  return {
    success: true,
    source_path: sourcePath,
    target_path: targetPath,
    message: '还原成功',
    logs,
  }
}
