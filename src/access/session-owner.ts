import { randomUUID } from 'node:crypto'
import type { TenantStore } from '../store/tenant-store.ts'
import type { TenantPrincipal, TenantUser } from '../store/types.ts'

export interface SessionControllerLike {
  ctx?: {
    invocation?: {
      peer?: { principal?: unknown }
    }
  }
  create(request: Record<string, unknown>): Promise<{ sessionId?: string } & Record<string, unknown>>
  fork(request: Record<string, unknown>): Promise<{ sessionId?: string } & Record<string, unknown>>
}

export interface RemoteAccessInvalidator {
  invalidate(principal?: unknown): void
}

function extractTenantPrincipal(
  controller: SessionControllerLike,
  getDesktopActiveUser?: () => TenantUser | undefined,
): TenantPrincipal | undefined {
  const principal = controller.ctx?.invocation?.peer?.principal as
    | { kind?: string; userId?: string; username?: string; role?: 'admin' | 'user' }
    | undefined
  if (principal && typeof principal.userId === 'string' && principal.userId) {
    if (principal.kind === 'tenant-user') {
      return {
        kind: 'tenant-user',
        userId: principal.userId,
        username: principal.username ?? '',
        role: principal.role ?? 'user',
      }
    }
    if (principal.kind === 'owner') {
      return {
        kind: 'tenant-user',
        userId: principal.userId,
        username: principal.username ?? 'admin',
        role: 'admin',
      }
    }
  }
  const desktopUser = getDesktopActiveUser?.()
  if (desktopUser) {
    return {
      kind: 'tenant-user',
      userId: desktopUser.id,
      username: desktopUser.username,
      role: desktopUser.role,
    }
  }
  return undefined
}

/**
 * 包装 `SessionController.create` 与 `SessionController.fork`：
 * 1. 对普通子用户强制将新建会话绑定到其专属工作区目录；
 * 2. 创建或 Fork 成功后立即将 `sessionId` 归属到当前 `principal.userId` 并刷新 `remoteAccess` 快照。
 */
export function installSessionOwnershipHook(
  controller: SessionControllerLike,
  store: TenantStore,
  remoteAccess?: RemoteAccessInvalidator,
  getDesktopActiveUser?: () => TenantUser | undefined,
): () => void {
  const origCreate = controller.create.bind(controller)
  const origFork = controller.fork.bind(controller)

  controller.create = async function wrappedCreate(request: Record<string, unknown>) {
    const principal = extractTenantPrincipal(this as SessionControllerLike, getDesktopActiveUser)
    let effectiveRequest = request
    let preboundSessionId: string | undefined

    if (principal) {
      const user = store.getUserById(principal.userId)
      // 普通子用户强制落入其拥有的工作区（优先保留已归属该用户的 workspaceId，否则回落到默认隔离工作区）
      // 且严格保证 workspaceId 与 cwd 互斥（session.create 不允许同时传入两者）
      if (user && user.role !== 'admin' && (user.workspaceId || user.workspaceDir)) {
        const { workspaceId: origWorkspaceId, cwd: _origCwd, ...rest } = request
        const ownedWorkspaceIds = new Set(store.listWorkspaceIdsForUser(user.id))
        const targetWorkspaceId =
          typeof origWorkspaceId === 'string' && ownedWorkspaceIds.has(origWorkspaceId)
            ? origWorkspaceId
            : user.workspaceId
        effectiveRequest = targetWorkspaceId
          ? { ...rest, workspaceId: targetWorkspaceId }
          : { ...rest, cwd: user.workspaceDir }
      }

      // 关键时序修复：在调用 origCreate 之前预分配并预绑定 sessionId。
      // DSH 的 SessionController.create 内部在 attachSession 时会立即推送 workspace/follow 增量事件，
      // WorkspaceController.follow 会当场用 remoteAccess.allows({ kind: 'session', id }) 过滤 sessionIds；
      // 若等到 origCreate 返回后再 bindSessionOwner，该新建会话会被 workspace/follow 过滤掉，
      // 导致前端找不到 sessionWorkspace，进而一直停留在“选择一个工作区开始”。
      const requestedId =
        typeof effectiveRequest.sessionId === 'string' && effectiveRequest.sessionId.trim()
          ? effectiveRequest.sessionId.trim()
          : undefined
      if (requestedId) {
        if (!store.getSessionOwner(requestedId)) {
          await store.bindSessionOwner(requestedId, principal.userId)
          preboundSessionId = requestedId
        }
      } else {
        const mintedId = randomUUID()
        await store.bindSessionOwner(mintedId, principal.userId)
        preboundSessionId = mintedId
        effectiveRequest = { ...effectiveRequest, sessionId: mintedId }
      }
    }

    let result: { sessionId?: string } & Record<string, unknown>
    try {
      result = await origCreate(effectiveRequest)
    } catch (error) {
      if (preboundSessionId) {
        await store.unbindSessionOwner(preboundSessionId)
      }
      throw error
    }

    if (principal && result && typeof result.sessionId === 'string' && result.sessionId) {
      if (preboundSessionId && preboundSessionId !== result.sessionId) {
        await store.unbindSessionOwner(preboundSessionId)
      }
      await store.bindSessionOwner(result.sessionId, principal.userId)
      remoteAccess?.invalidate(principal)
    } else if (preboundSessionId) {
      await store.unbindSessionOwner(preboundSessionId)
    }
    return result
  }

  controller.fork = async function wrappedFork(request: Record<string, unknown>) {
    const principal = extractTenantPrincipal(this as SessionControllerLike, getDesktopActiveUser)
    const result = await origFork(request)
    if (principal && result && typeof result.sessionId === 'string' && result.sessionId) {
      await store.bindSessionOwner(result.sessionId, principal.userId)
      remoteAccess?.invalidate(principal)
    }
    return result
  }

  return () => {
    controller.create = origCreate
    controller.fork = origFork
  }
}
