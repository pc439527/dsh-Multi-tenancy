import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import {
  createMultiTenancyPolicy,
  installSessionCreateAccessGuard,
  installSettingsDescribeGuard,
  isPluginAllowedForUser,
  type RemoteAccessDeciderLike,
  type SettingsControllerLike,
} from './access/policy.ts'
import { installSessionOwnershipHook, type SessionControllerLike } from './access/session-owner.ts'
import {
  ensureUserWorkspace,
  installDirectoryPickerGuard,
  installWorkspaceCreationGuard,
  type DirectoryPickerControllerLike,
  type WorkspaceControllerLike,
  type WorkspaceRegistryLike,
} from './access/workspace-isolator.ts'
import {
  ADMIN_API_BASE_PATH,
  DESKTOP_ADMIN_ROUTE,
  createAdminApiHandler,
  createDesktopAdminFetchHandler,
} from './api/admin-routes.ts'
import { FEEDBACK_API_BASE_PATH, createFeedbackApiHandler } from './api/feedback-routes.ts'
import { TenantConnectionGuard, type ConnectionLike, type RemoteAccessLike } from './auth/connection-guard.ts'
import { AUTH_BASE_PATH, DESKTOP_AUTH_ROUTE, createAuthHandlers } from './auth/routes.ts'
import { Config, resolveConfig, type MultiTenancyConfig } from './config.ts'
import {
  installModelGovernanceHook,
  type ModelCatalogValue,
  type ModelControllerLike,
} from './llm/model-governor.ts'
import { createLlmQuotaInterceptor } from './llm/quota-tracker.ts'
import {
  collectToolCatalog,
  discoverInstalledPlugins,
  type PluginManagerServiceLike,
  type ToolsServiceLike,
} from './plugins/catalog.ts'
import { installGlobalToolGuard } from './plugins/tool-governor.ts'
import { detectDesktopHost } from './runtime-env.ts'
import { FeedbackStore } from './store/feedback-store.ts'
import { TenantStore } from './store/tenant-store.ts'
import {
  PLUGIN_BRIDGE_SYMBOL,
  isUserExpired,
  type MultiTenancyBridge,
  type MultiTenancyKnowledgePolicy,
  type TenantUser,
  type WeKnoraCatalogBridge,
} from './store/types.ts'

export const name = 'multi-tenancy'
export const inject: string[] = []
export { Config }

interface LooseContext {
  get(service: string): unknown
  on(
    event: string,
    listener: (...args: unknown[]) => unknown,
    options?: boolean | { prepend?: boolean; global?: boolean },
  ): () => void
  inject(services: string[], callback: (ctx: LooseContext) => void): void
  effect(callback: () => (() => void | Promise<void>) | void, label?: string): () => void
  logger?: { info(...args: unknown[]): void; warn(...args: unknown[]): void; error(...args: unknown[]): void }
}

function resolveDshDataRoot(ctx: LooseContext): string {
  const homePaths = ctx.get('homePaths') as { home?: string; storagesDir?: string } | undefined
  if (homePaths?.home) return homePaths.home
  return join(homedir(), '.dsh')
}

function collectRegisteredPluginNames(rawCtx: Context): string[] {
  const rootSymbol = (Context as unknown as { root?: symbol }).root
  const rootCtx = rootSymbol
    ? (rawCtx as unknown as Record<symbol, { registry?: Iterable<[unknown, { name?: string }]> }>)[rootSymbol]
    : (rawCtx as unknown as { root?: { registry?: Iterable<[unknown, { name?: string }]> } }).root
  const names: string[] = []
  if (rootCtx?.registry) {
    for (const [plugin, state] of rootCtx.registry) {
      if (typeof state?.name === 'string' && state.name) names.push(state.name)
      const pluginName = (plugin as { name?: unknown } | undefined)?.name
      if (typeof pluginName === 'string' && pluginName) names.push(pluginName)
    }
  }
  return names
}

function createInactiveKnowledgePolicy(): MultiTenancyKnowledgePolicy {
  return {
    active: false,
    authenticated: true,
    userId: '',
    username: '',
    role: 'none',
    isAdmin: true,
    pluginAllowed: true,
    allowedKnowledgeBases: null,
    allowWrite: true,
  }
}

export async function apply(rawCtx: Context, rawConfig?: Partial<MultiTenancyConfig>): Promise<void> {
  const ctx = rawCtx as unknown as LooseContext
  const homePaths = ctx.get('homePaths') as
    | { home?: string; storagesDir?: string; profile?: string; profileDir?: string }
    | undefined

  const hostDetection = detectDesktopHost({
    argv: process.argv,
    cwd: process.cwd(),
    env: process.env,
    baseDir: (rawCtx as unknown as { baseDir?: string }).baseDir,
    homePaths,
    registeredPluginNames: collectRegisteredPluginNames(rawCtx),
    hasDesktopService: Boolean(ctx.get('desktop') || ctx.get('desktopHost') || ctx.get('electron')),
  })

  type SharedPluginBridge = {
    multiTenancy?: MultiTenancyBridge
    weknoraCatalog?: WeKnoraCatalogBridge
  }
  const getSharedBridge = (): SharedPluginBridge => {
    const holder = globalThis as unknown as Record<symbol, SharedPluginBridge | undefined>
    if (!holder[PLUGIN_BRIDGE_SYMBOL]) holder[PLUGIN_BRIDGE_SYMBOL] = {}
    return holder[PLUGIN_BRIDGE_SYMBOL]!
  }

  // DSH Desktop 单机模式安全休眠：不挂载任何鉴权/会话/工作区/工具/模型拦截，避免阻断 Desktop 启动
  if (hostDetection.isDesktop) {
    ctx.logger?.warn(
      `[multi-tenancy] 检测到 DSH Desktop 单机环境（${hostDetection.reason}），多租户权限管控已自动休眠（不会拦截任何连接）。本插件仅适用于 dsh web 服务端部署。`,
    )

    const inactiveBridge: MultiTenancyBridge = {
      isEnabled: () => false,
      resolveUserFromRequest: () => undefined,
      resolveUserForSession: () => undefined,
      getKnowledgePolicyForUser: () => createInactiveKnowledgePolicy(),
      getKnowledgePolicyForRequest: () => createInactiveKnowledgePolicy(),
      getKnowledgePolicyForSession: () => createInactiveKnowledgePolicy(),
    }

    ctx.effect(() => {
      const bridge = getSharedBridge()
      bridge.multiTenancy = inactiveBridge
      return () => {
        if (bridge.multiTenancy === inactiveBridge) {
          delete bridge.multiTenancy
        }
      }
    }, 'multi-tenancy: desktop inactive bridge')

    const desktopStatusBody = {
      ok: true,
      enabled: false,
      needsBootstrap: false,
      authenticated: false,
      user: null,
      mode: 'desktop' as const,
      desktopUnsupported: true,
      reason: hostDetection.reason,
    }
    const desktopUnsupportedErrorBody = {
      ok: false,
      desktopUnsupported: true,
      error: '当前为 DSH Desktop 单机模式，多租户功能已自动休眠。本插件仅适用于 dsh web 服务端部署。',
    }

    ctx.inject(['connection'], (connCtx) => {
      const connection = connCtx.get('connection') as {
        fetch?: {
          register(route: {
            path: string
            methods: readonly ('GET' | 'HEAD' | 'POST')[]
            requestBody: 'buffered' | 'streaming'
            fetch: (request: Request) => Promise<Response>
          }): () => Promise<void>
        }
      }
      if (!connection.fetch?.register) return
      connCtx.effect(
        () =>
          connection.fetch!.register({
            path: DESKTOP_AUTH_ROUTE,
            methods: ['GET', 'POST'],
            requestBody: 'buffered',
            fetch: async (request: Request) => {
              const url = new URL(request.url, 'http://dsh.internal')
              const action = url.searchParams.get('action')
              if (request.method === 'GET' && (!action || action === 'status')) {
                return new Response(JSON.stringify(desktopStatusBody), {
                  status: 200,
                  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
                })
              }
              return new Response(JSON.stringify(desktopUnsupportedErrorBody), {
                status: 400,
                headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
              })
            },
          }),
        'multi-tenancy: desktop sleep auth status route',
      )
      connCtx.effect(
        () =>
          connection.fetch!.register({
            path: DESKTOP_ADMIN_ROUTE,
            methods: ['GET', 'POST'],
            requestBody: 'buffered',
            fetch: async () =>
              new Response(JSON.stringify(desktopUnsupportedErrorBody), {
                status: 400,
                headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
              }),
          }),
        'multi-tenancy: desktop sleep admin route',
      )
    })

    ctx.inject(['webServer'], (webCtx) => {
      const webServer = webCtx.get('webServer') as {
        register(route: {
          kind: 'exact' | 'prefix'
          path: string
          handler: (req: { url?: string; method?: string }, res: { writeHead: (code: number, headers: Record<string, string>) => void; end: (body: string) => void }) => Promise<void>
          auth?: 'anonymous' | 'required' | 'deny'
        }): () => void
      }
      webCtx.effect(
        () =>
          webServer.register({
            kind: 'prefix',
            path: AUTH_BASE_PATH,
            auth: 'anonymous',
            handler: async (req, res) => {
              const pathname = (req.url ?? '').split('?')[0] ?? ''
              if (req.method === 'GET' && pathname.endsWith('/status')) {
                res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
                res.end(JSON.stringify(desktopStatusBody))
                return
              }
              res.writeHead(400, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
              res.end(JSON.stringify(desktopUnsupportedErrorBody))
            },
          }),
        'multi-tenancy: desktop sleep web auth status route',
      )
    })

    return
  }

  const dataRoot = resolveDshDataRoot(ctx)
  const storePath = join(dataRoot, 'storages', 'multi-tenancy.json')
  const store = new TenantStore(storePath)
  await store.load()
  const feedbackStore = new FeedbackStore(storePath)
  await feedbackStore.load()

  const getConfig = (): MultiTenancyConfig => {
    const base = resolveConfig(rawConfig)
    const override = store.getEnabledOverride()
    return override === undefined ? base : { ...base, enabled: override }
  }

  const cfg = getConfig()
  const workspaceRoot = cfg.tenantWorkspaceRoot
    ? resolve(cfg.tenantWorkspaceRoot)
    : join(dataRoot, 'tenants')

  // 如果插件设置里填了初始管理员账号密码且尚无管理员，自动初始化
  if (cfg.initialAdminUsername && cfg.initialAdminPassword) {
    try {
      const bootstrapped = await store.ensureBootstrapAdmin(cfg.initialAdminUsername, cfg.initialAdminPassword)
      if (bootstrapped) {
        ctx.logger?.info(`[multi-tenancy] 已从插件配置初始化管理员账号: ${bootstrapped.username}`)
      }
    } catch (error) {
      ctx.logger?.warn('[multi-tenancy] 从配置初始化管理员失败:', error)
    }
  }

  const guard = new TenantConnectionGuard(store, getConfig)
  let remoteAccessRef: RemoteAccessLike | undefined
  let workspaceRegistryRef: WorkspaceRegistryLike | undefined
  let toolsRef: ToolsServiceLike | undefined
  let sessionControllerRef: (SessionControllerLike & ModelControllerLike) | undefined
  let modelControllerRef: { catalog(): Promise<ModelCatalogValue> } | undefined
  let webServerRef: { protocol?: string } | undefined
  let connectionRef: ConnectionLike | undefined

  const getDesktopActiveUser = () => (webServerRef ? undefined : guard.getDesktopActiveUser())

  const isMultiTenancyActive = () => getConfig().enabled && store.hasAnyAdmin()

  const getKnowledgePolicyForUser = (user: TenantUser | undefined): MultiTenancyKnowledgePolicy => {
    if (!isMultiTenancyActive()) {
      return {
        active: false,
        authenticated: true,
        userId: '',
        username: '',
        role: 'none',
        isAdmin: true,
        pluginAllowed: true,
        allowedKnowledgeBases: null,
        allowWrite: true,
      }
    }
    if (!user || user.disabled || isUserExpired(user)) {
      return {
        active: true,
        authenticated: false,
        userId: '',
        username: '',
        role: 'none',
        isAdmin: false,
        pluginAllowed: false,
        allowedKnowledgeBases: [],
        allowWrite: false,
      }
    }
    if (user.role === 'admin') {
      return {
        active: true,
        authenticated: true,
        userId: user.id,
        username: user.username,
        role: 'admin',
        isAdmin: true,
        pluginAllowed: true,
        allowedKnowledgeBases: null,
        allowWrite: true,
      }
    }
    const pluginAllowed = isPluginAllowedForUser(user, 'weknora-visual')
    const allowedKbs = Array.isArray(user.allowedKnowledgeBases)
      ? [...new Set(user.allowedKnowledgeBases.map((s) => String(s ?? '').trim()).filter(Boolean))]
      : []
    return {
      active: true,
      authenticated: true,
      userId: user.id,
      username: user.username,
      role: 'user',
      isAdmin: false,
      pluginAllowed,
      allowedKnowledgeBases: pluginAllowed ? allowedKbs : [],
      allowWrite: pluginAllowed && Boolean(user.weknoraAllowWrite),
    }
  }

  const resolveUserForSession = (sessionId: string): TenantUser | undefined => {
    const cleanId = typeof sessionId === 'string' ? sessionId.trim() : ''
    if (cleanId) {
      const ownerId = store.getSessionOwner(cleanId)
      if (ownerId) return store.getUserById(ownerId)
    }
    return getDesktopActiveUser()
  }

  const multiTenancyBridge: MultiTenancyBridge = {
    isEnabled: isMultiTenancyActive,
    resolveUserFromRequest: (request: Request) => guard.authenticateFetchRequest(request),
    resolveUserForSession,
    getKnowledgePolicyForUser,
    getKnowledgePolicyForRequest: (request: Request) =>
      getKnowledgePolicyForUser(guard.authenticateFetchRequest(request)),
    getKnowledgePolicyForSession: (sessionId: string) =>
      getKnowledgePolicyForUser(resolveUserForSession(sessionId)),
  }

  ctx.effect(() => {
    const bridge = getSharedBridge()
    bridge.multiTenancy = multiTenancyBridge
    return () => {
      if (bridge.multiTenancy === multiTenancyBridge) {
        delete bridge.multiTenancy
      }
    }
  }, 'multi-tenancy: cross-plugin bridge')

  const provisionUserWorkspace = async (user: NonNullable<ReturnType<TenantStore['getUserById']>>) => {
    try {
      await ensureUserWorkspace(user, workspaceRoot, store, workspaceRegistryRef)
    } catch (error) {
      ctx.logger?.warn(`[multi-tenancy] 为用户 ${user.username} 创建隔离工作区失败:`, error)
    }
  }

  // 确保已有用户都已初始化隔离工作区
  for (const user of store.listUsers()) {
    if (!user.workspaceDir) {
      void provisionUserWorkspace(user)
    }
  }

  const isSecure = () => webServerRef?.protocol === 'https:'
  const authHandlers = createAuthHandlers({
    store,
    getConfig,
    isSecure,
    authenticateRequest: (req) => guard.authenticateRequest(req),
    authenticateFetchRequest: (req) => guard.authenticateFetchRequest(req),
    onDesktopSessionChange: (token) => guard.setDesktopSessionToken(token),
    onUserRevoked: (userId) => guard.revokeUser(userId),
    onUserCreated: provisionUserWorkspace,
  })

  const adminDeps = {
    store,
    getConfig,
    authenticateRequest: (req: Parameters<typeof guard.authenticateRequest>[0]) => guard.authenticateRequest(req),
    authenticateFetchRequest: (req: Request) => guard.authenticateFetchRequest(req),
    onUserRevoked: (userId: string) => guard.revokeUser(userId),
    onPolicyChanged: () => remoteAccessRef?.invalidate(),
    onUserCreated: provisionUserWorkspace,
    listTools: () => collectToolCatalog(toolsRef),
    listModels: async () => {
      let catalog: ModelCatalogValue | undefined
      if (modelControllerRef) {
        try {
          catalog = await modelControllerRef.catalog()
        } catch {
          catalog = undefined
        }
      }
      if (!catalog && sessionControllerRef && typeof sessionControllerRef.modelCatalog === 'function') {
        try {
          catalog = await sessionControllerRef.modelCatalog()
        } catch {
          catalog = undefined
        }
      }
      if (!catalog) return []
      const rows: Array<{ id: string; provider: string; model: string; label: string }> = []
      for (const group of catalog.groups) {
        const groupLabel = group.label ?? (group as { name?: string }).name ?? group.id
        for (const m of group.models) {
          const modelLabel = m.label ?? (m as { name?: string }).name ?? m.id
          rows.push({
            id: `${group.id}/${m.id}`,
            provider: group.id,
            model: m.id,
            label: `${groupLabel} / ${modelLabel}`,
          })
        }
      }
      return rows
    },
    listPlugins: () => {
      const rootSymbol = (Context as unknown as { root?: symbol }).root
      const rootCtx = rootSymbol
        ? ((rawCtx as unknown as Record<symbol, { registry?: Iterable<[unknown, { name?: string }]> }>)[rootSymbol])
        : (rawCtx as unknown as { root?: { registry?: Iterable<[unknown, { name?: string }]> } }).root
      return discoverInstalledPlugins({
        services: [
          ctx.get('pluginManager') as PluginManagerServiceLike | undefined,
          ctx.get('pluginInventory') as PluginManagerServiceLike | undefined,
        ],
        fetchRoutes: connectionRef?.fetchRoutes,
        registry: rootCtx?.registry,
        pluginDirs: [join(dataRoot, 'plugins'), join(dataRoot, 'local-plugins')],
      })
    },
    listKnowledgeBases: async () => {
      const catalog = getSharedBridge().weknoraCatalog
      if (!catalog || typeof catalog.listKnowledgeBases !== 'function') {
        return { available: false, items: [] }
      }
      try {
        const items = await catalog.listKnowledgeBases()
        return { available: true, items: Array.isArray(items) ? items : [] }
      } catch {
        return { available: true, items: [] }
      }
    },
  }
  const adminHandler = createAdminApiHandler(adminDeps)
  const desktopAdminHandler = createDesktopAdminFetchHandler(adminDeps)
  const feedbackHandler = createFeedbackApiHandler({
    feedbackStore,
    authenticateRequest: (req) => guard.authenticateRequest(req),
  })

  // 1. 注册 remoteAccess RBAC 策略 & session/create 新会话放行守卫
  ctx.inject(['remoteAccess'], (raCtx) => {
    const remoteAccess = raCtx.get('remoteAccess') as RemoteAccessLike &
      RemoteAccessDeciderLike & {
        registerPolicy(kind: string, policy: unknown): () => void
      }
    remoteAccessRef = remoteAccess
    const policy = createMultiTenancyPolicy(store, getConfig)
    raCtx.effect(() => remoteAccess.registerPolicy('tenant-user', policy), 'multi-tenancy: remoteAccess policy')
    raCtx.effect(
      () => installSessionCreateAccessGuard(remoteAccess, store, getConfig),
      'multi-tenancy: session/create access guard',
    )
  })

  // 2. 包装 connection 鉴权网关，并注册传输层无关的 Fetch 路由（兼容 DSH Desktop / Electron IPC）
  ctx.inject(['connection'], (connCtx) => {
    const connection = connCtx.get('connection') as ConnectionLike & {
      fetch?: {
        register(route: {
          path: string
          methods: readonly ('GET' | 'HEAD' | 'POST')[]
          requestBody: 'buffered' | 'streaming'
          fetch: (request: Request) => Promise<Response>
        }): () => Promise<void>
      }
    }
    connectionRef = connection
    connCtx.effect(() => () => {
      if (connectionRef === connection) connectionRef = undefined
    })
    // 0.3.0+ 新架构：优先包装 connection.authentication.authenticate（同时覆盖根页面 readRoot、
    // HTTP API 与 WebSocket /api/remote.mux），若未暴露则回退到旧版 installOnConnection。
    if (!connection.authentication?.authenticate && !connection.authentication?.register) {
      connCtx.effect(() => guard.installOnConnection(connection), 'multi-tenancy: connection guard')
    }
    connCtx.effect(() => () => guard.disposeAll(), 'multi-tenancy: peer pool cleanup')

    if (connection.fetch?.register) {
      connCtx.effect(
        () =>
          connection.fetch!.register({
            path: DESKTOP_AUTH_ROUTE,
            methods: ['GET', 'POST'],
            requestBody: 'buffered',
            fetch: authHandlers.handleDesktopAuthFetch,
          }),
        'multi-tenancy: desktop auth fetch route',
      )
      connCtx.effect(
        () =>
          connection.fetch!.register({
            path: DESKTOP_ADMIN_ROUTE,
            methods: ['GET', 'POST'],
            requestBody: 'buffered',
            fetch: desktopAdminHandler,
          }),
        'multi-tenancy: desktop admin fetch route',
      )
    }
  })

  // 2b. 显式注入 connection.authentication（独立嵌套服务），优先拦截所有认证入口
  ctx.inject(['connection', 'connection.authentication'], (authCtx) => {
    const connection = authCtx.get('connection') as ConnectionLike
    const authService = authCtx.get('connection.authentication') as ConnectionLike['authentication']
    if (authService?.authenticate) {
      authCtx.effect(
        () => guard.installOnAuthentication(connection, authService),
        'multi-tenancy: authentication priority guard',
      )
      ctx.logger?.info('[multi-tenancy] 已挂载 connection.authentication 优先鉴权守卫')
    } else if (authService?.register) {
      const provider = guard.createAuthenticationProvider(connection)
      const dispose = authService.register(provider)
      authCtx.effect(() => () => {
        void dispose()
      }, 'multi-tenancy: authentication provider')
    }
  })

  // 3. Web 模式下挂载登录页、认证路由与管理员 API 路由 + index 注入
  ctx.inject(['webServer'], (webCtx) => {
    const webServer = webCtx.get('webServer') as {
      protocol?: string
      register(route: {
        kind: 'exact' | 'prefix'
        path: string
        handler: (req: never, res: never) => Promise<void>
        auth?: 'anonymous' | 'required' | 'deny'
      }): () => void
    }
    webServerRef = webServer
    webCtx.effect(() => () => {
      if (webServerRef === webServer) webServerRef = undefined
    })

    // 0.2.2-rc.2+：webServer.register 默认 auth: 'required'，
    // 登录页与未登录即可访问的认证端点必须显式声明 anonymous。
    webCtx.effect(
      () =>
        webServer.register({
          kind: 'exact',
          path: '/login',
          auth: 'anonymous',
          handler: authHandlers.handleLoginPage as never,
        }),
      'multi-tenancy: /login route',
    )
    webCtx.effect(
      () =>
        webServer.register({
          kind: 'prefix',
          path: AUTH_BASE_PATH,
          auth: 'anonymous',
          handler: authHandlers.handleAuthPrefix as never,
        }),
      'multi-tenancy: auth routes',
    )
    webCtx.effect(
      () =>
        webServer.register({
          kind: 'prefix',
          path: ADMIN_API_BASE_PATH,
          auth: 'anonymous',
          handler: adminHandler as never,
        }),
      'multi-tenancy: admin api routes',
    )
    webCtx.effect(
      () =>
        webServer.register({
          kind: 'prefix',
          path: FEEDBACK_API_BASE_PATH,
          auth: 'anonymous',
          handler: feedbackHandler as never,
        }),
      'multi-tenancy: feedback api routes',
    )

    // 优先于 DSH 内置 token 认证执行 webserver/authorize（必须传 global: true 跨插件 isolation 生效）：
    // 1. 已登录多租户用户（含 HTTP 与 WebSocket /api/remote.mux）强制返回 tenant-user Peer，防止原生 owner Cookie 穿透隔离；
    // 2. 未登录且关闭 launchToken 旁路时直接返回 401（页面访问已由下方 webserver/request 优先 302 到 /login）。
    webCtx.effect(
      () =>
        webCtx.on(
          'webserver/authorize',
          guard.createWebAuthorizeHandler(() => connectionRef) as (...args: unknown[]) => unknown,
          { prepend: true, global: true },
        ),
      'multi-tenancy: webserver authorize priority guard',
    )
    webCtx.effect(() =>
      guard.installWebAuthRedirect((evt, listener) => webCtx.on(evt, listener, { prepend: true, global: true }) as never),
    )

    webCtx.on(
      'webserver/index-inject',
      (table, peer) => {
        if (Array.isArray(table)) {
          guard.appendIndexInjections(
            table as Array<{ kind: string; name: string; value: unknown }>,
            remoteAccessRef,
            peer as never,
          )
        }
      },
      { global: true },
    )
  })

  // 4. 捕获工作区注册表引用，并为所有尚未绑定 workspaceId 的用户自动注册隔离工作区
  ctx.inject(['workspaceRegistry'], (wsCtx) => {
    workspaceRegistryRef = wsCtx.get('workspaceRegistry') as WorkspaceRegistryLike
    for (const user of store.listUsers()) {
      if (!user.workspaceId) {
        void provisionUserWorkspace(user).then(() => remoteAccessRef?.invalidate())
      }
    }
  })

  // 4b. 目录选择与新建目录守卫（管理员全放行，普通子用户限制在个人隔离目录内）
  ctx.inject(['directoryPickerController'], (dpCtx) => {
    const controller = dpCtx.get('directoryPickerController') as DirectoryPickerControllerLike
    dpCtx.effect(
      () => installDirectoryPickerGuard(controller, store, getDesktopActiveUser),
      'multi-tenancy: directoryPicker guard',
    )
  })

  // 4c. 工作区创建守卫与归属自动绑定
  ctx.inject(['workspaceController'], (wcCtx) => {
    const controller = wcCtx.get('workspaceController') as WorkspaceControllerLike
    wcCtx.effect(
      () =>
        installWorkspaceCreationGuard(
          controller,
          store,
          () => remoteAccessRef?.invalidate(),
          getDesktopActiveUser,
        ),
      'multi-tenancy: workspace creation guard',
    )
  })

  // 5. 会话归属自动绑定 & 模型白名单过滤
  ctx.inject(['sessionController'], (scCtx) => {
    const controller = scCtx.get('sessionController') as SessionControllerLike & ModelControllerLike
    sessionControllerRef = controller
    scCtx.effect(
      () => installSessionOwnershipHook(controller, store, remoteAccessRef, getDesktopActiveUser),
      'multi-tenancy: session ownership hook',
    )
    scCtx.effect(
      () => installModelGovernanceHook(controller, store, getDesktopActiveUser),
      'multi-tenancy: model governance hook',
    )
  })

  // 5b. 0.3.0+：模型目录由 ModelController 提供（models/catalog Remote），必须挂载模型白名单过滤
  ctx.inject(['modelController'], (mcCtx) => {
    const controller = mcCtx.get('modelController') as ModelControllerLike & { catalog(): Promise<ModelCatalogValue> }
    modelControllerRef = controller
    mcCtx.effect(
      () => installModelGovernanceHook(controller, store, getDesktopActiveUser),
      'multi-tenancy: modelController catalog hook',
    )
    mcCtx.effect(() => () => {
      if (modelControllerRef === controller) modelControllerRef = undefined
    })
  })

  // 5c. 0.3.0+：允许子用户只读读取 SettingsController.describe（继承管理员的皮肤/插件设置），强制 writable: false 并脱敏
  ctx.inject(['settingsController'], (setCtx) => {
    const controller = setCtx.get('settingsController') as SettingsControllerLike
    setCtx.effect(
      () => installSettingsDescribeGuard(controller, store, getDesktopActiveUser),
      'multi-tenancy: settingsController describe guard',
    )
  })

  // 6. 工具权限强制守卫
  ctx.inject(['tools'], (toolCtx) => {
    const tools = toolCtx.get('tools') as ToolsServiceLike
    toolsRef = tools
    toolCtx.effect(
      () => installGlobalToolGuard(tools, store, getDesktopActiveUser),
      'multi-tenancy: global tool guard',
    )
  })

  // 7. LLM 流式推理配额与模型守卫
  ctx.inject(['llm'], (llmCtx) => {
    const interceptor = createLlmQuotaInterceptor(store, getDesktopActiveUser)
    llmCtx.on('llm/stream', interceptor as (...args: unknown[]) => unknown)
  })
}
