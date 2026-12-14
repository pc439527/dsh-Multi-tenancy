import { AsyncLocalStorage } from 'node:async_hooks'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { isPluginAllowedForUser } from '../access/policy.ts'
import type { MultiTenancyConfig } from '../config.ts'
import type { TenantStore } from '../store/tenant-store.ts'
import { isUserExpired, toPublicUser, type TenantPrincipal, type TenantUser } from '../store/types.ts'
import { decodeSessionCookie, extractCookie } from './cookie.ts'

export interface PeerLike {
  readonly id: string
  readonly principal: unknown
  dispose(): Promise<void>
}

/**
 * Connection 服务的宽松签名，同时覆盖旧版（authorizeIndex/admitConnection）与
 * 0.2.2-rc.2+ 的新版（authentication provider / admit(ConnectionTrustRequest)）。
 * 插件通过可选调用兼容两种形态。
 */
export interface ConnectionLike {
  readonly browserPeer?: PeerLike
  readonly fetchRoutes?: ReadonlyMap<string, unknown>
  readonly authentication?: {
    register(provider: { authenticate(request: ConnectionTrustRequestLike): PeerLike | undefined }): () => void | Promise<void>
    authenticate?(request: ConnectionTrustRequestLike): { peer: PeerLike } | { rejection: number }
  }
  authorizeIndex?(req: IncomingMessage, res: ServerResponse): boolean
  admit(request: IncomingMessage | ConnectionTrustRequestLike): { peer: PeerLike } | { rejection: number }
  admitConnection?(req: IncomingMessage): { peer: PeerLike; release: () => Promise<void> } | { rejection: number }
  isTrusted?(req: IncomingMessage): boolean
  isTrustedRequest?(req: ConnectionTrustRequestLike): boolean
  createPeer(options: { principal: unknown; interactions?: 'answer' | 'none' }): PeerLike
}

/** 新版 Connection 准入请求：同时兼容 node:http IncomingMessage 与 Fetch Headers。 */
export interface ConnectionTrustRequestLike {
  readonly headers: Headers | Readonly<Record<string, string | readonly string[] | undefined>>
  readonly method?: string
  readonly url?: string | URL
  readonly signal?: AbortSignal
}

/** 事件订阅函数签名（来自 ctx.on）。 */
export type OnHandler = (event: string, listener: (...args: any[]) => unknown, prepend?: boolean) => () => void

export interface RemoteAccessLike {
  snapshotFor(principal: unknown): unknown
  invalidate(principal?: unknown): void
}

export const TENANT_USER_GLOBAL_KEY = '__DSH_TENANT_USER__'
export const TENANT_TOKEN_HEADER = 'x-dsh-tenant-token'
const REMOTE_ACCESS_SNAPSHOT_KEY = '__DSH_REMOTE_ACCESS__'

/**
 * DSH 0.3+ 核心 Remote RPC 命名空间（`POST /api/<namespace>/<method>`）。
 * 这些路径必须始终使用 `tenant-user` Peer，绝不能被误判为第三方插件路由而提升为 `browserPeer`（owner），
 * 否则会绕过会话隔离（`/api/session/list`）、新建会话归属绑定（`/api/session/create`）、
 * 模型白名单过滤（`/api/models/catalog`）与只读设置守卫（`/api/settings/describe`）。
 */
const CORE_DSH_API_NAMESPACES = new Set<string>([
  'remote',
  'remote.mux',
  'remoteaccess',
  'remoteconnection',
  'session',
  'sessionstatus',
  'sessionautoresume',
  'sessionfeedback',
  'sessionreferenceresolver',
  'workspace',
  'workspacefiles',
  'directorypicker',
  'desktopfiles',
  'models',
  'llm',
  'settings',
  'credentials',
  'pluginmanager',
  'pluginmarket',
  'plugininventory',
  'pluginevents',
  'pluginrecommendations',
  'pluginregistryprobe',
  'terminal',
  'job',
  'schedule',
  'goals',
  'subagent',
  'subagents',
  'agentpreset',
  'agentpresets',
  'agentteams',
  'permissionpresets',
  'commands',
  'skills',
  'filereferences',
  'fileuploads',
  'userquestions',
  'actioncards',
  'messagefeedback',
  'toolresults',
  'account',
  'connectors',
  'connectoraccounts',
  'mcpmanager',
  'exechostoption',
  'appcast',
  'productanalytics',
  'cuaaccess',
  'cottranslation',
  'forgepanel',
  'liveshareshares',
  'officekit',
  'officepreview',
  'frameforwarding',
  'readaloud',
  'web',
  'dynamiccordisrunner',
  'cordishostrunner',
  'dsh-multi-tenancy',
])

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
    if (!user || user.disabled || isUserExpired(user)) return undefined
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
   * 根据请求路径决定返回租户 Peer 还是 `connection.browserPeer`：
   * DSH 的 `connection.fetch.register` 精确路由（如 WeKnora `/api/weknora-visual/*`、
   * DSH 运维面板 `/dsh-service/*`）在核心层硬编码要求 `peer.principal.kind === 'owner'`，
   * 否则直接返回 403 "forbidden"。对管理员以及在 `allowedPlugins` 白名单中已授权的子用户，
   * 放行对应插件的精确 Fetch 路由。
   */
  resolvePeerForRequest(connection: ConnectionLike, user: TenantUser, reqUrl?: string | URL): PeerLike {
    if (connection.browserPeer) {
      // 第三方插件在 handler 内部直接调用 connection.admit({ headers })（不带 url）做二次鉴权时，
      // 入口层的 webserver/authorize（带 url）已经按 allowedPlugins 拦截过未授权子用户；
      // 因此此处对管理员以及已获授权插件白名单的用户返回 browserPeer（owner），避免插件二次鉴权误报 403。
      if (!reqUrl) {
        if (user.role === 'admin' || user.allowedPlugins.length > 0) {
          return connection.browserPeer
        }
        return this.getOrCreatePeer(connection, user)
      }
      try {
        const pathname =
          reqUrl instanceof URL ? reqUrl.pathname : new URL(reqUrl, 'http://dsh.internal').pathname
        const normalizedKey = pathname.replace(/^\/+/, '')
        // 核心 DSH 路由（首页、登录页、静态资源、Remote RPC、WebSocket Mux、本插件自身路由）必须始终使用 tenant-user Peer，确保工作区/会话/模型/RBAC 隔离生效
        const apiNamespace = pathname.startsWith('/api/')
          ? (pathname.slice('/api/'.length).split('/')[0] ?? '').toLowerCase()
          : ''
        const isCoreTenantPath =
          pathname === '/' ||
          pathname === '/index.html' ||
          pathname === '/login' ||
          pathname === '/favicon.ico' ||
          pathname.startsWith('/assets/') ||
          pathname.startsWith('/static/') ||
          pathname === '/api/remote' ||
          pathname.startsWith('/api/remote/') ||
          pathname === '/api/remote.mux' ||
          (apiNamespace !== '' && CORE_DSH_API_NAMESPACES.has(apiNamespace)) ||
          pathname.startsWith('/api/dsh-multi-tenancy/') ||
          pathname.startsWith('/plugins/dsh-multi-tenancy/')

        if (!isCoreTenantPath) {
          const isRegisteredFetchRoute = Boolean(
            connection.fetchRoutes &&
              (connection.fetchRoutes.has(pathname) || connection.fetchRoutes.has(normalizedKey)),
          )
          const firstSegment = normalizedKey.split('/')[0] ?? ''
          const pluginSegment = pathname.startsWith('/api/')
            ? (pathname.slice('/api/'.length).split('/')[0] ?? '')
            : pathname.startsWith('/plugins/')
              ? (pathname.slice('/plugins/'.length).split('/')[0] ?? '')
              : firstSegment
          const isPluginRoute =
            isRegisteredFetchRoute ||
            pathname.startsWith('/api/') ||
            pathname.startsWith('/plugins/') ||
            pathname.startsWith('/dsh-service/') ||
            (Boolean(firstSegment) &&
              (user.role === 'admin' || isPluginAllowedForUser(user, firstSegment)))

          if (isPluginRoute) {
            if (user.role === 'admin' || (pluginSegment && isPluginAllowedForUser(user, pluginSegment))) {
              return connection.browserPeer
            }
          }
        }
      } catch {
        // 忽略非法 URL，继续走默认租户 Peer
      }
    }
    return this.getOrCreatePeer(connection, user)
  }

  /**
   * 从新版 connection.authentication provider 收到的请求中解析租户用户。
   * 兼容原生 WHATWG Headers、跨 realm Headers-like（带 .get() 方法）以及 node:http IncomingHttpHeaders。
   */
  authenticateTrustRequest(request: ConnectionTrustRequestLike): TenantUser | undefined {
    const headers = request.headers as
      | { get?: (name: string) => string | null }
      | Record<string, string | readonly string[] | undefined>
      | undefined
    let cookieHeader: string | undefined
    if (headers && typeof (headers as { get?: unknown }).get === 'function') {
      cookieHeader = (headers as { get(name: string): string | null }).get('cookie') ?? undefined
    } else if (headers && typeof headers === 'object') {
      const raw = (headers as Record<string, unknown>).cookie ?? (headers as Record<string, unknown>).Cookie
      if (typeof raw === 'string') {
        cookieHeader = raw
      } else if (Array.isArray(raw)) {
        cookieHeader = raw.join('; ')
      }
    }
    const rawCookie = extractCookie(cookieHeader)
    return this.authenticateToken(rawCookie)
  }

  /**
   * 构造新版 `connection.authentication` 凭证校验器（DSH 0.3+）。
   * 返回已认证用户的租户 Peer（或对已授权插件 Fetch 路由返回 `browserPeer`）；未认证时返回 undefined。
   */
  createAuthenticationProvider(connection: ConnectionLike): {
    authenticate(request: ConnectionTrustRequestLike): PeerLike | undefined
  } {
    return {
      authenticate: (request) => {
        const cfg = this.getConfig()
        if (!cfg.enabled || !this.store.hasAnyAdmin()) return undefined
        const user = this.authenticateTrustRequest(request)
        if (!user) return undefined
        return this.resolvePeerForRequest(connection, user, request.url)
      },
    }
  }

  /**
   * 包装 `connection.authentication.authenticate`（DSH 0.3+ 核心统一认证入口）：
   * 同时覆盖根页面 `readRoot`、HTTP `/api/*` 以及 WebSocket `/api/remote.mux`，
   * 确保多租户 Cookie 始终优先于 DSH 内置 `dsh-host-authentication-token`（避免残留原生 owner Cookie 绕过隔离）。
   */
  installOnAuthentication(
    connection: ConnectionLike,
    authService?: ConnectionLike['authentication'],
  ): () => void {
    const auth = authService ?? connection.authentication
    if (!auth || typeof auth.authenticate !== 'function') return () => {}
    const origAuthenticate = auth.authenticate.bind(auth)

    auth.authenticate = (request: ConnectionTrustRequestLike) => {
      const cfg = this.getConfig()
      if (!cfg.enabled || !this.store.hasAnyAdmin()) {
        return origAuthenticate(request)
      }
      const user = this.authenticateTrustRequest(request)
      if (user) {
        this.lastAuthorizedUser = user
        return { peer: this.resolvePeerForRequest(connection, user, request.url) }
      }
      if (cfg.allowLaunchTokenBypass) {
        return origAuthenticate(request)
      }
      return { rejection: 401 }
    }

    return () => {
      auth.authenticate = origAuthenticate
    }
  }

  /**
   * 构造挂载在 `webserver/authorize`（prepend = true）的前置准入处理器（DSH 0.3+）。
   * 必须优先于 DSH 内置 `dsh-host-authentication-token` 执行，避免浏览器残留原生 owner Cookie
   * 将普通子用户的 HTTP / WebSocket（/api/remote.mux）请求误判为 owner 而绕过工作区与会话隔离。
   */
  createWebAuthorizeHandler(getConnection: () => ConnectionLike | undefined) {
    return (
      request: { headers: unknown; method?: string; url?: URL | string; [key: string]: unknown },
      policy: string,
    ): { kind: 'allow'; peer?: PeerLike } | { kind: 'deny'; status: number } | undefined => {
      const cfg = this.getConfig()
      if (!cfg.enabled || !this.store.hasAnyAdmin()) return undefined
      if (policy !== 'required') return undefined

      const connection = getConnection()
      if (!connection) return undefined

      const urlHref =
        typeof request.url === 'string'
          ? request.url
          : request.url instanceof URL
            ? request.url.href
            : 'http://dsh.internal/'
      const facts: ConnectionTrustRequestLike = {
        ...request,
        headers: request.headers as ConnectionTrustRequestLike['headers'],
        url: urlHref,
      }

      if (typeof connection.isTrustedRequest === 'function' && !connection.isTrustedRequest(facts)) {
        return { kind: 'deny', status: 403 }
      }

      const user = this.authenticateTrustRequest(facts)
      if (user) {
        this.lastAuthorizedUser = user
        return {
          kind: 'allow',
          peer: this.resolvePeerForRequest(connection, user, request.url),
        }
      }

      if (cfg.allowLaunchTokenBypass) {
        return undefined
      }

      return { kind: 'deny', status: 401 }
    }
  }

  /**
   * 从新版 webserver/index-inject 提供的 Peer 中解析当前登录用户。
   */
  userFromPeer(peer?: PeerLike): TenantUser | undefined {
    if (!peer) return undefined
    const principal = peer.principal as { kind?: string; userId?: string } | undefined
    if (principal?.kind === 'tenant-user' && typeof principal.userId === 'string') {
      const user = this.store.getUserById(principal.userId)
      if (user) {
        this.lastAuthorizedUser = user
        return user
      }
    }
    return undefined
  }

  /**
   * 在 WebServer 上安装页面准入拦截（替代旧版 authorizeIndex）：
   * 未登录访问根路径/受保护页面时重定向到 /login 引导认证。
   */
  installWebAuthRedirect(on: OnHandler): () => void {
    return on('webserver/request', async (req: IncomingMessage, res: ServerResponse, next: () => Promise<void>) => {
      const cfg = this.getConfig()
      if (!cfg.enabled) return next()
      const url = req.url ?? '/'
      if (url.startsWith('/login') || url.startsWith('/plugins/') || url.startsWith('/api/')) {
        return next()
      }
      if (cfg.allowLaunchTokenBypass && url.includes('token=')) {
        return next()
      }
      const pathOnly = url.split('?')[0]
      const isPagePath = pathOnly === '/' || pathOnly === '/index.html'
      const accept = (req.headers as Record<string, unknown> | undefined)?.accept
      if (!isPagePath && typeof accept === 'string' && !accept.includes('text/html')) {
        return next()
      }
      const user = this.authenticateRequest(req)
      if (user) {
        this.lastAuthorizedUser = user
        return next()
      }
      res.writeHead(302, { location: '/login', 'cache-control': 'no-store' })
      res.end()
    })
  }

  /**
   * 包装 `ctx.connection`（旧版形态），返回 disposer 用于卸载时无痕还原。
   * 0.3.0 运行时改用 createAuthenticationProvider + installWebAuthRedirect，
   * 此方法保留用于旧版兼容与其单元测试。
   */
  installOnConnection(connection: ConnectionLike): () => void {
    const origAuthorizeIndex = connection.authorizeIndex?.bind(connection)
    const origAdmit = connection.admit.bind(connection)
    const origAdmitConnection = connection.admitConnection?.bind(connection)

    if (!origAuthorizeIndex) return () => {}

    connection.authorizeIndex = (req: IncomingMessage, res: ServerResponse): boolean => {
      const cfg = this.getConfig()
      if (!cfg.enabled) {
        return origAuthorizeIndex(req, res)
      }

      if (!this.store.hasAnyAdmin()) {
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

    connection.admit = (req: IncomingMessage | ConnectionTrustRequestLike) => {
      const cfg = this.getConfig()
      if (!cfg.enabled || !this.store.hasAnyAdmin()) {
        return origAdmit(req)
      }
      if (connection.isTrusted && !connection.isTrusted(req as IncomingMessage)) {
        return { rejection: 403 }
      }
      const user = this.authenticateRequest(req as IncomingMessage)
      if (user) {
        const reqUrl = (req as { url?: string | URL }).url
        return { peer: this.resolvePeerForRequest(connection, user, reqUrl) }
      }
      if (cfg.allowLaunchTokenBypass) {
        return origAdmit(req)
      }
      return { rejection: 401 }
    }

    if (origAdmitConnection) {
      connection.admitConnection = (req: IncomingMessage) => {
        const cfg = this.getConfig()
        if (!cfg.enabled || !this.store.hasAnyAdmin()) {
          return origAdmitConnection(req)
        }
        if (connection.isTrusted && !connection.isTrusted(req)) {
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
    }

    return () => {
      connection.authorizeIndex = origAuthorizeIndex
      connection.admit = origAdmit
      if (origAdmitConnection) connection.admitConnection = origAdmitConnection
    }
  }

  /**
   * 构造 index.html 注入行：把当前登录用户的脱敏信息与权限快照写入页面全局。
   * 新版通过 webserver/index-inject 的 peer 参数识别用户；旧版回退到 AsyncLocalStorage。
   */
  appendIndexInjections(
    table: Array<{ kind: string; name: string; value: unknown }>,
    remoteAccess?: RemoteAccessLike,
    peer?: PeerLike,
  ): void {
    const cfg = this.getConfig()
    if (!cfg.enabled) return
    const user = (peer ? this.userFromPeer(peer) : undefined) ?? this.getCurrentIndexUser()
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
