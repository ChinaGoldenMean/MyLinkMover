/**
 * 打开文件资源管理器到指定目录
 * Tauri 环境下调用后端 open_in_explorer 命令，浏览器环境下使用 window.open 作为 fallback
 * @author litiewang
 */

/**
 * 打开目录路径
 * @param path 要打开的目录路径
 */
export async function openDirectory(path: string): Promise<void> {
  if (!path) {
    console.warn('openDirectory: path is empty')
    return
  }

  try {
    // Tauri 环境：调用后端 open_in_explorer 命令
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const g = globalThis as any
    if (g.__TAURI_INTERNALS__ || g.__TAURI__) {
      const { invoke } = await import('@tauri-apps/api/core')
      await invoke('open_in_explorer', { path })
      return
    }
  } catch (err) {
    console.warn('Tauri open_in_explorer failed:', err)
  }

  // 浏览器环境 fallback: 尝试 window.open
  try {
    const fileUrl = path.replace(/\\/g, '/')
    const url = path.startsWith('file://') ? path : `file:///${fileUrl}`
    const popup = window.open(url, '_blank')
    if (!popup) {
      console.info(`[LinkMover] 在浏览器环境下无法直接打开资源管理器，路径: ${path}。在 Tauri 桌面应用中将自动打开。`)
    }
  } catch (err) {
    console.warn('window.open failed:', err)
  }
}
