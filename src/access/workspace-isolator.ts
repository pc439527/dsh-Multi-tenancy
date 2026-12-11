import { mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import type { TenantStore } from '../store/tenant-store.ts'
import type { TenantUser } from '../store/types.ts'

export interface WorkspaceRecordLike {
  readonly id?: string
  readonly workspaceId?: string
  setTitle?(title: string): Promise<void>
}

export interface WorkspaceRegistryLike {
  resolveByPath?(path: string): Promise<WorkspaceRecordLike | undefined>
  create?(path: string): Promise<WorkspaceRecordLike>
  ensureWorkspace?(path: string): Promise<WorkspaceRecordLike>
}

/**
 * 为指定用户准备独立的隔离工作区目录 `<workspaceRoot>/<username>`，
 * 并在 DSH WorkspaceRegistry 可用时自动注册并绑定归属。
 */
export async function ensureUserWorkspace(
  user: TenantUser,
  workspaceRoot: string,
  store: TenantStore,
  workspaceRegistry?: WorkspaceRegistryLike,
): Promise<{ workspaceDir: string; workspaceId?: string }> {
  const safeName = user.username.replaceAll(/[^a-zA-Z0-9._-]/g, '_')
  const workspaceDir = user.workspaceDir ? resolve(user.workspaceDir) : resolve(join(workspaceRoot, safeName))
  await mkdir(workspaceDir, { recursive: true })

  let workspaceId = user.workspaceId
  if (!workspaceId && workspaceRegistry) {
    try {
      const existing = await workspaceRegistry.resolveByPath?.(workspaceDir)
      const record =
        existing ??
        (await workspaceRegistry.ensureWorkspace?.(workspaceDir)) ??
        (await workspaceRegistry.create?.(workspaceDir))
      workspaceId = record?.id ?? record?.workspaceId
      if (!existing && record?.setTitle) {
        try {
          await record.setTitle(`${user.displayName} (${user.username})`)
        } catch {
          // 忽略重名冲突，保留默认目录名
        }
      }
    } catch {
      // 某些无工作区注册表的精简运行模式下忽略自动注册，保留目录路径隔离
    }
  }

  if (workspaceDir !== user.workspaceDir || workspaceId !== user.workspaceId) {
    await store.updateUser(user.id, {
      workspaceDir,
      ...(workspaceId ? { workspaceId } : {}),
    })
  }
  return { workspaceDir, workspaceId }
}
