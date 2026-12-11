import { mkdir } from 'node:fs/promises'
import { isAbsolute, join, relative, resolve } from 'node:path'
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

export interface DirectoryPickerControllerLike {
  ctx?: { invocation?: { peer?: { principal?: unknown } } }
  list(path?: string, signal?: AbortSignal): Promise<unknown>
  createDirectory(path: string, name: string): Promise<unknown>
}

export interface WorkspaceControllerLike {
  ctx?: { invocation?: { peer?: { principal?: unknown } } }
  create(request: { path?: string } & Record<string, unknown>): Promise<{ workspace?: { workspaceId?: string; id?: string } } & Record<string, unknown>>
}

function isPathInsideRoot(rootDir: string, candidatePath: string): boolean {
  const absRoot = resolve(rootDir)
  const absCandidate = resolve(candidatePath)
  const rel = relative(absRoot, absCandidate)
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

function extractCallerUser(
  controller: { ctx?: { invocation?: { peer?: { principal?: unknown } } } },
  store: TenantStore,
  getDesktopActiveUser?: () => TenantUser | undefined,
): TenantUser | undefined {
  const principal = controller.ctx?.invocation?.peer?.principal as
    | { kind?: string; userId?: string }
    | undefined
  if (principal?.kind === 'tenant-user' && typeof principal.userId === 'string') {
    return store.getUserById(principal.userId)
  }
  return getDesktopActiveUser?.()
}

/**
 * 限制普通子用户的目录浏览与新建目录在个人隔离工作区 `user.workspaceDir` 范围内；
 * 管理员不受路径限制。
 */
export function installDirectoryPickerGuard(
  controller: DirectoryPickerControllerLike,
  store: TenantStore,
  getDesktopActiveUser?: () => TenantUser | undefined,
): () => void {
  const origList = controller.list.bind(controller)
  const origCreateDir = controller.createDirectory.bind(controller)

  controller.list = async function wrappedList(path?: string, signal?: AbortSignal) {
    const user = extractCallerUser(this as DirectoryPickerControllerLike, store, getDesktopActiveUser)
    if (user && user.role !== 'admin' && user.workspaceDir) {
      const target = path && path.trim() ? path : user.workspaceDir
      if (!isPathInsideRoot(user.workspaceDir, target)) {
        throw new Error('仅允许在个人隔离工作区目录内浏览')
      }
      return origList(target, signal)
    }
    return origList(path, signal)
  }

  controller.createDirectory = async function wrappedCreateDirectory(path: string, name: string) {
    const user = extractCallerUser(this as DirectoryPickerControllerLike, store, getDesktopActiveUser)
    if (user && user.role !== 'admin' && user.workspaceDir) {
      if (!isPathInsideRoot(user.workspaceDir, path)) {
        throw new Error('仅允许在个人隔离工作区目录内新建文件夹')
      }
    }
    return origCreateDir(path, name)
  }

  return () => {
    controller.list = origList
    controller.createDirectory = origCreateDir
  }
}

/**
 * 包装 `workspaceController.create`：
 * 1. 普通子用户仅允许在个人隔离目录内添加工作区；
 * 2. 创建成功后自动将新 `workspaceId` 绑定给当前用户并刷新 `remoteAccess`，使侧边栏立即可见。
 */
export function installWorkspaceCreationGuard(
  controller: WorkspaceControllerLike,
  store: TenantStore,
  onWorkspaceBound?: () => void,
  getDesktopActiveUser?: () => TenantUser | undefined,
): () => void {
  const origCreate = controller.create.bind(controller)

  controller.create = async function wrappedCreate(request: { path?: string } & Record<string, unknown>) {
    const user = extractCallerUser(this as WorkspaceControllerLike, store, getDesktopActiveUser)
    if (user && user.role !== 'admin' && user.workspaceDir) {
      const targetPath = typeof request.path === 'string' ? request.path : ''
      if (!targetPath || !isPathInsideRoot(user.workspaceDir, targetPath)) {
        throw new Error('仅允许在个人隔离工作区目录内添加工作区')
      }
    }
    const result = await origCreate(request)
    const createdId = result?.workspace?.workspaceId ?? result?.workspace?.id
    if (user && typeof createdId === 'string' && createdId) {
      await store.bindWorkspaceOwner(createdId, user.id)
      onWorkspaceBound?.()
    }
    return result
  }

  return () => {
    controller.create = origCreate
  }
}
