import { AsyncLocalStorage } from 'node:async_hooks'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { isPluginAllowedForUser } from '../access/policy.ts'
import type { MultiTenancyConfig } from '../config.ts'
import type { TenantStore } from '../store/tenant-store.ts'
import { toPublicUser, type TenantPrincipal, type TenantUser } from '../store/types.ts'
import { decodeSessionCookie, extractCookie } from './cookie.ts'

export interface PeerLike {
  readonly id: string
  readonly principal: unknown
  dispose(): Promise<void>
}

export interface ConnectionLike {
  readonly browserPeer?: PeerLike
  readonly fetchRoutes?: ReadonlyMap<string, unknown>
  authorizeIndex(req: IncomingMessage, res: ServerResponse): boolean
  admit(req: IncomingMessage): { peer: PeerLike } | { rejection: number }
  admitConnection(req: IncomingMessage): { peer: PeerLike; release: () => Promise<void> } | { rejection: number }
  isTrusted(req: IncomingMessage): boolean
  createPeer(options: { principal: unknown; interactions?: 'answer' | 'none' }): PeerLike
}

export interface RemoteAccessLike {
  snapshotFor(principal: unknown): unknown
  invalidate(principal?: unknown): void
}

export const TENANT_USER_GLOBAL_KEY = '__DSH_TENANT_USER__'
export const TENANT_TOKEN_HEADER = 'x-dsh-tenant-token'
const REMOTE_ACCESS_SNAPSHOT_KEY = '__DSH_REMOTE_ACCESS__'

/**
 * 负责解析多租户 Cookie / Desktop 令牌、管理每用户 Peer 生命周期，并安全包装 `ctx.connection` 的入口方法。
 */
export class TenantConnectionGuard {
  private readonly peersByUserId = new Map<string, PeerLike>()
  private readonly indexUserStorage = new AsyncLocalStorage<TenantUser>()
  private lastAuthorizedUser: TenantUser | undefined
  private desktopSessionToken: string | undefined

  constructor(
    private readonly store: TenantStore,
    private readonly getConfig: () => MultiTenancyConfig,
  ) {}

  authenticateToken(rawToken: string | undefined): TenantUser | undefined {
    if (!rawToken) return undefined
    const payload = decodeSessionCookie(rawToken, this.store.getSigningSecret())
    if (!payload) return undefined
    const user = this.store.getUserById(payload.uid)
    if (!user || user.disabled) return undefined
    if (user.tokenVersion !== payload.tv) return undefined
    return user
  }

  authenticateRequest(req: IncomingMessage): TenantUser | undefined {
    const headers = req.headers as unknown
    const cookieHeader =
      headers instanceof Headers
        ? (headers.get('cookie') ?? undefined)
        : typeof (headers as Record<string, unknown> | undefined)?.cookie === 'string'
          ? ((headers as Record<string, unknown>).cookie as string)
          : undefined
    const rawCookie = extractCookie(cookieHeader)
    return this.authenticateToken(rawCookie)
  }

  authenticateFetchRequest(request: Request): TenantUser | undefined {
    const headerToken = request.headers.get(TENANT_TOKEN_HEADER)?.trim()
    if (headerToken) {
      const user = this.authenticateToken(headerToken)
      if (!user && this.desktopSessionToken === headerToken) {
        this.desktopSessionToken = undefined
      }
      return user
    }
    const authHeader = request.headers.get('authorization')?.trim()
    if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
      const bearer = authHeader.slice(7).trim()
      const user = this.authenticateToken(bearer)
      if (!user && this.desktopSessionToken === bearer) {
        this.desktopSessionToken = undefined
      }
      return user
    }
    const cookieToken = extractCookie(request.headers.get('cookie') ?? undefined)
    if (cookieToken) {
      return this.authenticateToken(cookieToken)
    }
    if (this.desktopSessionToken) {
      const user = this.authenticateToken(this.desktopSessionToken)
      if (!user) {
        this.desktopSessionToken = undefined
      }
      return user
    }
    return undefined
  }

  setDesktopSessionToken(token: string | undefined): void {
    this.desktopSessionToken = token
  }

  getDesktopActiveUser(): TenantUser | undefined {
    if (!this.desktopSessionToken) return undefined
    const user = this.authenticateToken(this.desktopSessionToken)
    if (!user) {
      this.desktopSessionToken = undefined
      return undefined
    }
    return user
  }

  principalForUser(user: TenantUser): TenantPrincipal | { readonly kind: 'owner'; readonly userId: string } {
    const cfg = this.getConfig()
    if (user.role === 'admin' && cfg.allowAdminViewAllSessions) {
      return { kind: 'owner', userId: user.id }
    }
    return {
      kind: 'tenant-user',
      userId: user.id,
      username: user.username,
      role: user.role,
    }
  }

  getOrCreatePeer(connection: ConnectionLike, user: TenantUser): PeerLike {
    const existing = this.peersByUserId.get(user.id)
    if (existing) return existing
    const peer = connection.createPeer({
      principal: this.principalForUser(user),
      interactions: 'answer',
    })
    this.peersByUserId.set(user.id, peer)
    return peer
  }

  /** 吊销指定用户的活跃 Peer（踢下线/改密/禁用/角色变更时调用） */
  revokeUser(userId: string): void {
    if (this.desktopSessionToken) {
      const active = this.authenticateToken(this.desktopSessionToken)
      if (!active || active.id === userId) {
        this.desktopSessionToken = undefined
      }
    }
    const peer = this.peersByUserId.get(userId)
    if (!peer) return
    this.peersByUserId.delete(userId)
    void peer.dispose()
  }

  /** 释放全部 Peer（插件卸载时调用） */
  async disposeAll(): Promise<void> {
    this.desktopSessionToken = undefined
    const peers = [...this.peersByUserId.values()]
    this.peersByUserId.clear()
    await Promise.allSettled(peers.map((p) => p.dispose()))
  }

  /** 读取当前正在渲染 index.html 的用户 */
  getCurrentIndexUser(): TenantUser | undefined {
    return this.indexUserStorage.getStore() ?? this.lastAuthorizedUser
  }

  /**
   * 包装 `ctx.connection`，返回 disposer 用于卸载时无痕还原。
   */
  installOnConnection(connection: ConnectionLike): () => void {
    const origAuthorizeIndex = connection.authorizeIndex.bind(connection)
    const origAdmit = connection.admit.bind(connection)
    const origAdmitConnection = connection.admitConnection.bind(connection)

    connection.authorizeIndex = (req: IncomingMessage, res: ServerResponse): boolean => {
      const cfg = this.getConfig()
      if (!cfg.enabled) {
        return origAuthorizeIndex(req, res)
      }

      if (!this.store.hasAnyAdmin()) {
        // 尚未初始化管理员时：
        // - 携带原生 launchToken 或已通过原生 Cookie 认证的请求继续走原逻辑，避免锁死当前会话
        // - 未认证的直接访问自动跳转 /login 引导首次初始化，避免显示原生 401 黑屏提示
        if (req.url?.includes('token=') || 'peer' in origAdmit(req)) {
          return origAuthorizeIndex(req, res)
        }
        res.writeHead(302, {
          location: '/login',
          'cache-control': 'no-store',
        })
        res.end()
        return false
      }

      const user = this.authenticateRequest(req)
      if (user) {
        this.lastAuthorizedUser = user
        return true
      }

      // 若显式开启兼容原生 launchToken，且 URL 带 token 参数，则回退给原逻辑
      if (cfg.allowLaunchTokenBypass && req.url?.includes('token=')) {
        return origAuthorizeIndex(req, res)
      }

      res.writeHead(302, {
        location: '/login',
        'cache-control': 'no-store',
      })
      res.end()
      return false
    }

    connection.admit = (req: IncomingMessage) => {
      const cfg = this.getConfig()
      if (!cfg.enabled || !this.store.hasAnyAdmin()) {
        return origAdmit(req)
      }
      if (!connection.isTrusted(req)) {
        return { rejection: 403 }
      }
      const user = this.authenticateRequest(req)
      if (user) {
        // DSH 的 connection.fetch.register 精确路由（如 WeKnora /api/weknora-visual/*、DSH 运维面板 /dsh-service/*）
        // 在核心层硬编码要求 peer.principal.kind === 'owner'，否则直接返回纯文本 403 "forbidden"。
        // 对管理员以及在 allowedPlugins 白名单中已授权的子用户，放行对应插件的精确 Fetch 路由。
        const reqUrl = (req as { url?: string }).url
        if (reqUrl && connection.browserPeer && connection.fetchRoutes) {
          try {
            const pathname = new URL(reqUrl, 'http://dsh.internal').pathname
            const normalizedKey = pathname.replace(/^\/+/, '')
            const isRegisteredFetchRoute =
              connection.fetchRoutes.has(pathname) || connection.fetchRoutes.has(normalizedKey)
            if (
              isRegisteredFetchRoute &&
              !pathname.startsWith('/api/dsh-multi-tenancy/') &&
              pathname !== '/api/remote.mux'
            ) {
              const pluginSegment = pathname.startsWith('/api/')
                ? (pathname.slice('/api/'.length).split('/')[0] ?? '')
                : (normalizedKey.split('/')[0] ?? '')
              if (user.role === 'admin' || (pluginSegment && isPluginAllowedForUser(user, pluginSegment))) {
                return { peer: connection.browserPeer }
              }
            }
          } catch {
            // 忽略非法 URL，继续走默认租户 Peer
          }
        }
        return { peer: this.getOrCreatePeer(connection, user) }
      }
      if (cfg.allowLaunchTokenBypass) {
        return origAdmit(req)
      }
      return { rejection: 401 }
    }

    connection.admitConnection = (req: IncomingMessage) => {
      const cfg = this.getConfig()
      if (!cfg.enabled || !this.store.hasAnyAdmin()) {
        return origAdmitConnection(req)
      }
      if (!connection.isTrusted(req)) {
        return { rejection: 403 }
      }
      const user = this.authenticateRequest(req)
      if (user) {
        const peer = this.getOrCreatePeer(connection, user)
        return {
          peer,
          release: () => Promise.resolve(),
        }
      }
      if (cfg.allowLaunchTokenBypass) {
        return origAdmitConnection(req)
      }
      return { rejection: 401 }
    }

    return () => {
      connection.authorizeIndex = origAuthorizeIndex
      connection.admit = origAdmit
      connection.admitConnection = origAdmitConnection
    }
  }

  /**
   * 构造 index.html 注入行：把当前登录用户的脱敏信息与权限快照写入页面全局。
   */
  appendIndexInjections(
    table: Array<{ kind: string; name: string; value: unknown }>,
    remoteAccess?: RemoteAccessLike,
  ): void {
    const cfg = this.getConfig()
    if (!cfg.enabled) return
    const user = this.getCurrentIndexUser()
    if (!user) return

    table.push({
      kind: 'global',
      name: TENANT_USER_GLOBAL_KEY,
      value: toPublicUser(user),
    })

    if (remoteAccess) {
      const principal = this.principalForUser(user)
      table.push({
        kind: 'global',
        name: REMOTE_ACCESS_SNAPSHOT_KEY,
        value: remoteAccess.snapshotFor(principal),
      })
    }
  }
}
