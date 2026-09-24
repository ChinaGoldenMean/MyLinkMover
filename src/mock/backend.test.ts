/**
 * mock backend 单元测试
 * 验证 mock 数据结构正确、类型完整
 * @author litiewang
 */
import { describe, it, expect } from 'vitest'
import {
  mockScanDirectories,
  mockGetDiskInfo,
  mockCheckProcesses,
  mockGetMigratedList,
  mockVerifyLink,
} from '@/mock/backend'
import type { ScanResult, DiskInfo, MigratedItem } from '@/types'

// ─── 测试用例 ──────────────────────────────────────────

describe('mock backend', () => {
  describe('mockScanDirectories', () => {
    it('应返回 ScanResult 数组', () => {
      const results = mockScanDirectories()
      expect(Array.isArray(results)).toBe(true)
      expect(results.length).toBeGreaterThan(10)
    })

    it('每项应包含完整的 ScanResult 字段', () => {
      const results = mockScanDirectories()
      for (const item of results) {
        expect(item.id).toBeTruthy()
        expect(item.name).toBeTruthy()
        expect(item.icon).toBeTruthy()
        expect(item.category).toBeTruthy()
        expect(item.source_path).toBeTruthy()
        expect(item.size_bytes).toBeGreaterThan(0)
        expect(item.size_formatted).toBeTruthy()
        expect(['pending', 'migrated', 'occupied', 'incompatible']).toContain(item.status)
        expect(typeof item.is_link).toBe('boolean')
        expect(Array.isArray(item.need_stop_processes)).toBe(true)
        expect(typeof item.safe_to_move).toBe('boolean')
      }
    })

    it('应包含 Docker 和 pip 等已知软件', () => {
      const results = mockScanDirectories()
      const names = results.map((r) => r.name)
      expect(names.some((n) => n.includes('Docker'))).toBe(true)
      expect(names.some((n) => n.includes('pip'))).toBe(true)
    })

    it('至少有一项 status 为 pending', () => {
      const results = mockScanDirectories()
      const pending = results.filter((r) => r.status === 'pending')
      expect(pending.length).toBeGreaterThan(0)
    })

    it('所有项 status 应为 pending（未迁移）', () => {
      const results = mockScanDirectories()
      // Mock 数据中所有项均为 pending — 已迁移记录通过 mockGetMigratedList() 单独管理
      for (const item of results) {
        expect(item.status).toBe('pending')
        expect(item.is_link).toBe(false)
      }
    })
  })

  describe('mockGetDiskInfo', () => {
    it('应返回 DiskInfo 数组', () => {
      const disks = mockGetDiskInfo()
      expect(Array.isArray(disks)).toBe(true)
      expect(disks.length).toBeGreaterThanOrEqual(2)
    })

    it('应包含系统盘 (is_system: true)', () => {
      const disks = mockGetDiskInfo()
      const systemDisks = disks.filter((d) => d.is_system)
      expect(systemDisks.length).toBeGreaterThan(0)
    })

    it('每项应包含完整的 DiskInfo 字段', () => {
      const disks = mockGetDiskInfo()
      for (const disk of disks) {
        expect(disk.drive_letter).toBeTruthy()
        expect(disk.label).toBeTruthy()
        expect(disk.total_bytes).toBeGreaterThan(0)
        expect(disk.free_bytes).toBeGreaterThan(0)
        expect(disk.free_bytes).toBeLessThanOrEqual(disk.total_bytes)
        expect(disk.used_bytes).toBeGreaterThan(0)
        expect(disk.used_bytes).toBeLessThanOrEqual(disk.total_bytes)
        expect(disk.disk_type).toBeTruthy()
      }
    })

    it('used_bytes + free_bytes 应约等于 total_bytes', () => {
      const disks = mockGetDiskInfo()
      for (const disk of disks) {
        const sum = disk.used_bytes + disk.free_bytes
        expect(Math.abs(sum - disk.total_bytes)).toBeLessThan(1024) // 容差 1KB
      }
    })
  })

  describe('mockCheckProcesses', () => {
    it('应返回 ProcessInfo 数组', async () => {
      const processes = await mockCheckProcesses(['Docker Desktop', 'Feishu'])
      expect(Array.isArray(processes)).toBe(true)
    })

    it('返回的进程名应在请求列表中', async () => {
      const requestNames = ['Docker Desktop', 'Feishu']
      const processes = await mockCheckProcesses(requestNames)
      for (const p of processes) {
        expect(requestNames).toContain(p.name)
        expect(p.pid).toBeGreaterThan(0)
      }
    })
  })

  describe('mockGetMigratedList', () => {
    it('应返回 MigratedItem 数组', () => {
      const items = mockGetMigratedList()
      expect(Array.isArray(items)).toBe(true)
      // 已迁移列表默认为空 — 仅包含通过本软件迁移的记录
      expect(items.length).toBe(0)
    })

    it('每项应包含完整的 MigratedItem 字段', () => {
      const items = mockGetMigratedList()
      // 空数组时跳过字段检查
      for (const item of items) {
        expect(item.id).toBeTruthy()
        expect(item.name).toBeTruthy()
        expect(item.source_path).toBeTruthy()
        expect(item.target_path).toBeTruthy()
        expect(item.size_bytes).toBeGreaterThan(0)
        expect(['junction', 'symlink']).toContain(item.link_type)
        expect(item.migrated_at).toBeTruthy()
      }
    })
  })

  describe('mockVerifyLink', () => {
    it('应返回验证结果对象', async () => {
      const result = await mockVerifyLink('C:\\test\\link')
      expect(result).toHaveProperty('is_valid')
      expect(result).toHaveProperty('target_path')
      expect(typeof result.is_valid).toBe('boolean')
    })
  })
})
