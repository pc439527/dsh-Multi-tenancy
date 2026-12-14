import type { MultiTenancyConfig } from '../config.ts'
import type { TenantStore } from '../store/tenant-store.ts'
import { isUserExpired, type TenantPrincipal, type TenantUser } from '../store/types.ts'

/** 普通子用户在 global 资源上允许调用的基础只读/会话入口动作 */
export const USER_GLOBAL_ACTIONS: readonly string[] = [
  'remoteAccess/follow',
  'settings/describe',
  'session/list',
  'session/search',
  'session/create',
  'session/control',
  'session/modelCatalog',
  'session/initializeDefaultModel',
  'sessionStatus/follow',
  'sessionStatus/mark',
  'sessionAutoResume/watch',
  'sessionAutoResume/decide',
  'sessionFeedback/record',
  'sessionReferenceResolver/candidates',
  'models/catalog',
  'models/initializeDefaultModel',
  'session/canOpenWorkspacePath',
  'session/workspacePathApplications',
  'workspace/follow',
  'workspace/list',
  'workspace/initializeDefault',
  'workspace/create',
  'directoryPicker/list',
  'directoryPicker/createDirectory',
  'commands/list',
  'commands/execute',
  'skills/list',
  'fileReferences/list',
  'fileUploads/upload',
  'agentPreset/list',
  'agentPresets/list',
  'agentPresets/composed',
  'agentPresets/read',
  'agentPresets/select',
  'permissionPresets/list',
  'permissionPresets/catalog',
  'permissionPresets/set',
  'userQuestions/answer',
  'userQuestions/attachWait',
  'actionCards/act',
  'toolResults/watch',
  'pluginEvents/follow',
  'messageFeedback/submit',
  'messageFeedback/list',
  'messageFeedback/put',
  'messageFeedback/delete',
]

/** 管理员在以 tenant-user 身份登录（开启侧边栏会话隔离）时额外允许的管理动作 */
export const ADMIN_EXTRA_GLOBAL_ACTIONS: readonly string[] = [
  'settings/describe',
  'settings/update',
  'settings/replace',
  'settings/mutate',
  'settings/openSettingsDocument',
  'credentials/list',
  'credentials/set',
  'credentials/delete',
  'credentials/status',
  'pluginManager/list',
  'pluginManager/listBundles',
  'pluginManager/listPlugins',
  'pluginManager/readBundleDetail',
  'pluginManager/install',
  'pluginManager/installBundle',
  'pluginManager/uninstall',
  'pluginManager/uninstallBundle',
  'pluginManager/enable',
  'pluginManager/disable',
  'pluginManager/enableBundle',
  'pluginManager/disableBundle',
  'pluginManager/setPluginEnabled',
  'pluginManager/updatePluginConfig',
  'pluginManager/listVersionExemptions',
  'pluginManager/setVersionExemption',
  'pluginInventory/list',
  'pluginMarket/search',
  'pluginMarket/list',
  'account/status',
  'account/login',
  'account/logout',
  'directoryPicker/pick',
  'directoryPicker/list',
  'directoryPicker/createDirectory',
  'workspace/create',
  'workspace/delete',
  'workspace/rename',
  'workspace/insertBefore',
  'workspace/insertSessionBefore',
  'workspace/initializeDefault',
  'workspace/remove',
  'workspace/reorder',
  'session/initializeDefaultModel',
  'models/catalog',
  'models/initializeDefaultModel',
  'session/canOpenWorkspacePath',
  'session/workspaceDesktop',
  'session/openWorkspacePath',
  'session/workspacePathApplications',
]

/** 用户对自己拥有的单个 Session 允许调用的全部动作 */
export const OWNED_SESSION_ACTIONS: readonly string[] = [
  'session/list',
  'session/search',
  'session/control',
  'session/inspect',
  'session/resume',
  'session/rename',
  'session/fork',
  'session/prompt',
  'session/attachment',
  'session/updateQueue',
  'session/cancel',
  'session/page',
  'session/follow',
  'session/projections',
  'session/observeProjections',
  'session/state',
  'session/observeState',
  'session/events',
  'session/observeEvent',
  'session/wait',
  'session/selectModel',
  'session/fileReferences',
  'session/skillCatalog',
  'session/canOpenWorkspacePath',
  'session/workspacePathApplications',
  'session/delete',
  'workspace/follow',
  'workspace/insertSessionBefore',
  'workspace/archiveAllSessions',
  'workspace/archiveSession',
  'workspace/unarchiveSession',
  'workspace/pinSession',
  'workspace/unpinSession',
  'workspaceFiles/list',
  'workspaceFiles/read',
  'workspaceFiles/readBytes',
  'workspaceFiles/changes',
  'workspaceFiles/search',
  'workspaceFiles/stat',
  'userQuestions/answer',
  'userQuestions/follow',
  'userQuestions/attachWait',
  'actionCards/act',
  'sessionStatus/follow',
  'sessionStatus/mark',
  'sessionFeedback/record',
  'subagent/follow',
  'subagent/list',
  'subagents/interruptByUser',
  'subagents/prompt',
  'subagents/selectModelByUser',
  'goal/follow',
  'schedule/list',
  'schedule/create',
  'schedule/delete',
]

/** 用户对自己拥有的 Workspace 允许调用的动作 */
export const OWNED_WORKSPACE_ACTIONS: readonly string[] = [
  'workspace/follow',
  'workspace/list',
  'workspace/rename',
  'workspace/delete',
  'workspace/insertBefore',
  'workspace/insertSessionBefore',
  'workspace/archiveAllSessions',
  'workspace/archiveSession',
  'workspace/unarchiveSession',
  'workspace/pinSession',
  'workspace/unpinSession',
  'workspaceFiles/list',
  'workspaceFiles/read',
  'workspaceFiles/readBytes',
  'workspaceFiles/changes',
  'workspaceFiles/search',
  'workspaceFiles/stat',
  'session/create',
  'session/list',
  'session/control',
  'session/follow',
  'session/state',
  'session/observeState',
  'session/prompt',
  'session/selectModel',
  'session/skillCatalog',
  'session/fileReferences',
]

/** 受限系统管理前缀（普通子用户绝对禁止；`settings/describe` 为只读脱敏配置，允许子用户读取以继承皮肤与插件设置） */
const ADMIN_ONLY_PREFIXES = [
  'settings/update',
  'settings/replace',
  'settings/mutate',
  'settings/openSettingsDocument',
  'credentials/',
  'pluginManager/',
  'pluginMarket/',
  'account/',
  'cordisHostRunner/',
]

/** 标准化插件/命名空间名称用于白名单匹配（例如 `@local/dsh-weknora-visual` <-> `weknora-visual`） */
function extractPluginNamespace(raw: string): string {
  if (raw.startsWith('@')) {
    const firstSlash = raw.indexOf('/')
    if (firstSlash === -1) return raw
    const secondSlash = raw.indexOf('/', firstSlash + 1)
    return secondSlash === -1 ? raw : raw.slice(0, secondSlash)
  }
  const slash = raw.indexOf('/')
  return slash === -1 ? raw : raw.slice(0, slash)
}

function normalizePluginToken(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^@[^/]+\//, '')
    .replace(/^dsh-/, '')
}

/**
 * 判断用户是否被授权访问指定的插件命名空间或动作（如 `weknora`、`@local/dsh-weknora-visual` 或 `weknora/query`）。
 */
export function isPluginAllowedForUser(user: TenantUser, namespaceOrAction: string): boolean {
  if (user.disabled) return false
  if (user.role === 'admin') return true

  const target = namespaceOrAction.trim().toLowerCase()
  if (!target) return false
  if (ADMIN_ONLY_PREFIXES.some((prefix) => target.startsWith(prefix.toLowerCase()))) {
    return false
  }
  const targetNs = extractPluginNamespace(target)
  const targetNorm = normalizePluginToken(targetNs)

  for (const rawEntry of user.allowedPlugins) {
    const entry = rawEntry.trim().toLowerCase()
    if (!entry) continue
    if (entry === '*') return true
    if (entry === target) return true
    if (entry.endsWith('/*') && target.startsWith(entry.slice(0, -1))) return true
    if (entry.endsWith('/') && target.startsWith(entry)) return true
    const entryNorm = normalizePluginToken(extractPluginNamespace(entry))
    if (
      entryNorm &&
      targetNorm &&
      (entryNorm === targetNorm ||
        entryNorm.startsWith(`${targetNorm}-`) ||
        targetNorm.startsWith(`${entryNorm}-`) ||
        entryNorm.startsWith(`${targetNorm}_`) ||
        targetNorm.startsWith(`${entryNorm}_`))
    ) {
      return true
    }
  }
  return false
}

export interface RemoteAccessBindingLike {
  readonly role: {
    readonly name: string
    readonly resource: 'global' | 'session' | 'workspace'
    readonly actions: readonly string[]
  }
  readonly resource: { readonly kind: 'global' } | { readonly kind: 'session'; readonly id: string } | { readonly kind: 'workspace'; readonly id: string }
  readonly condition?: (request: {
    readonly action: string
    readonly resource: unknown
    readonly args?: Readonly<Record<string, unknown>>
  }) => { readonly kind: 'allow' } | { readonly kind: 'deny'; readonly reason: string }
}

export interface RemoteAccessPolicyLike {
  bindings(principal: TenantPrincipal): readonly RemoteAccessBindingLike[]
  explain?(request: { principal: TenantPrincipal; action: string }): string | undefined
}

/**
 * 构建注册到 `ctx.remoteAccess.registerPolicy('tenant-user', ...)` 的多租户 RBAC 策略。
 */
export function createMultiTenancyPolicy(
  store: TenantStore,
  getConfig: () => MultiTenancyConfig,
): RemoteAccessPolicyLike {
  return {
    bindings(principal: TenantPrincipal): readonly RemoteAccessBindingLike[] {
      const user = store.getUserById(principal.userId)
      if (!user || user.disabled || isUserExpired(user)) {
        return []
      }

      const bindings: RemoteAccessBindingLike[] = []
      const isAdmin = user.role === 'admin'
      const cfg = getConfig()

      // 1. Global 资源权限
      const globalActions = new Set<string>(USER_GLOBAL_ACTIONS)
      if (isAdmin) {
        for (const a of ADMIN_EXTRA_GLOBAL_ACTIONS) globalActions.add(a)
      }
      if (user.allowShell) {
        globalActions.add('terminal/create')
        globalActions.add('terminal/list')
        globalActions.add('terminal/follow')
        globalActions.add('terminal/write')
        globalActions.add('terminal/resize')
        globalActions.add('terminal/close')
      }
      // 允许的第三方插件 Remote 动作（格式 `pluginNs/method` 或在 allowedPlugins 中声明）
      for (const pluginId of user.allowedPlugins) {
        if (pluginId.includes('/')) {
          globalActions.add(pluginId)
        }
      }

      bindings.push({
        role: {
          name: isAdmin ? 'tenant-admin-global' : 'tenant-user-global',
          resource: 'global',
          actions: [...globalActions],
        },
        resource: { kind: 'global' },
        condition: ({ action }) => {
          if (!isAdmin && ADMIN_ONLY_PREFIXES.some((prefix) => action.startsWith(prefix))) {
            return { kind: 'deny', reason: '仅管理员可执行系统配置与插件管理操作' }
          }
          return { kind: 'allow' }
        },
      })

      // 2. Session 资源权限（严格按归属隔离）
      const sessionIds =
        isAdmin && cfg.allowAdminViewAllSessions
          ? [...new Set(store.listUsers().flatMap((u) => store.listSessionIdsForUser(u.id)))]
          : store.listSessionIdsForUser(user.id)

      const sessionRole = {
        name: 'tenant-session-owner',
        resource: 'session' as const,
        actions: OWNED_SESSION_ACTIONS,
      }
      for (const sessionId of sessionIds) {
        bindings.push({
          role: sessionRole,
          resource: { kind: 'session', id: sessionId },
        })
      }

      // 3. Workspace 资源权限（严格按归属隔离）
      const workspaceRole = {
        name: 'tenant-workspace-owner',
        resource: 'workspace' as const,
        actions: OWNED_WORKSPACE_ACTIONS,
      }
      for (const workspaceId of store.listWorkspaceIdsForUser(user.id)) {
        bindings.push({
          role: workspaceRole,
          resource: { kind: 'workspace', id: workspaceId },
        })
      }

      return bindings
    },

    explain({ principal, action }) {
      const user = store.getUserById(principal.userId)
      if (!user || user.disabled) {
        return '账号不存在或已被禁用'
      }
      if (user.role !== 'admin' && ADMIN_ONLY_PREFIXES.some((prefix) => action.startsWith(prefix))) {
        return '权限不足：该操作仅限管理员执行'
      }
      if (action.startsWith('session/')) {
        return '无权访问该会话（会话按用户隔离）'
      }
      if (action.startsWith('workspace/')) {
        return '无权访问该工作区（工作区按用户隔离）'
      }
      if (action.startsWith('terminal/')) {
        return '当前账号未获授权使用本地终端工具'
      }
      return '权限不足'
    },
  }
}

export interface RemoteAccessDecideRequestLike {
  readonly principal: { readonly kind: string; readonly userId?: string }
  readonly action: string
  readonly resources: readonly { readonly kind: string; readonly id?: string }[]
  readonly args?: Readonly<Record<string, unknown>>
}

export interface RemoteAccessDeciderLike {
  decide?(request: RemoteAccessDecideRequestLike): { readonly kind: 'allow' } | { readonly kind: 'deny'; readonly reason: string }
}

/**
 * 包装 `remoteAccess.decide`，解决 `session/create` 的两类合法请求被静态绑定误拒的问题：
 * 1. 前端调用 `session/create` 时可能预先携带客户端生成的新 `sessionId`（尚未落盘归属任何用户）；
 * 2. 管理员以 `tenant-user` 身份登录时允许在任意工作区创建会话。
 */
export function installSessionCreateAccessGuard(
  remoteAccess: RemoteAccessDeciderLike,
  store: TenantStore,
  getConfig: () => MultiTenancyConfig,
): () => void {
  if (typeof remoteAccess.decide !== 'function') return () => {}
  const origDecide = remoteAccess.decide.bind(remoteAccess)

  remoteAccess.decide = (request: RemoteAccessDecideRequestLike) => {
    const baseDecision = origDecide(request)
    if (baseDecision.kind === 'allow') return baseDecision
    if (request.principal.kind !== 'tenant-user' || !request.principal.userId) {
      return baseDecision
    }

    const user = store.getUserById(request.principal.userId)
    if (!user || user.disabled || isUserExpired(user)) return baseDecision

    const cfg = getConfig()
    const isAdmin = user.role === 'admin'
    const allGlobalResources = request.resources.every((r) => r.kind === 'global')

    // 1. 管理员允许执行任意 global 动作（包括第三方插件 Remote 动作与目录选择）
    if (isAdmin && allGlobalResources) {
      return { kind: 'allow' }
    }

    // 2. 普通子用户按 allowedPlugins 白名单放行第三方插件的 global Remote 动作
    if (!isAdmin && allGlobalResources && isPluginAllowedForUser(user, request.action)) {
      return { kind: 'allow' }
    }

    // 3. session/create：放行客户端预生成的未归属 sessionId 以及归属当前用户的 workspaceId
    if (request.action !== 'session/create') {
      return baseDecision
    }

    const ownedWorkspaces = new Set(store.listWorkspaceIdsForUser(user.id))

    for (const resource of request.resources) {
      if (resource.kind === 'global') continue
      if (resource.kind === 'session') {
        const sid = resource.id
        if (!sid) continue
        const ownerId = store.getSessionOwner(sid)
        if (!ownerId || ownerId === user.id || (isAdmin && cfg.allowAdminViewAllSessions)) {
          continue
        }
        return baseDecision
      }
      if (resource.kind === 'workspace') {
        const wid = resource.id
        if (isAdmin || !wid || ownedWorkspaces.has(wid)) {
          continue
        }
        return baseDecision
      }
      return baseDecision
    }

    return { kind: 'allow' }
  }

  return () => {
    remoteAccess.decide = origDecide
  }
}

export interface SettingsDescribeResultLike {
  writable?: boolean
  hasDocument?: boolean
  namespaces?: Array<{ ns?: string; [k: string]: unknown }>
  [k: string]: unknown
}

export interface SettingsControllerLike {
  ctx?: {
    invocation?: {
      peer?: { principal?: { kind?: string; userId?: string } }
    }
  }
  describe(): SettingsDescribeResultLike | Promise<SettingsDescribeResultLike>
}

const SUBUSER_HIDDEN_SETTINGS_NAMESPACES = new Set(['multi-tenancy', 'dsh-multi-tenancy'])

function sanitizeSettingsDescribeForSubUser(result: SettingsDescribeResultLike): SettingsDescribeResultLike {
  if (!result || typeof result !== 'object') return result
  return {
    ...result,
    writable: false,
    ...(Array.isArray(result.namespaces)
      ? {
          namespaces: result.namespaces.filter((item) => {
            const ns = typeof item?.ns === 'string' ? item.ns.trim().toLowerCase() : ''
            return !SUBUSER_HIDDEN_SETTINGS_NAMESPACES.has(ns)
          }),
        }
      : {}),
  }
}

/**
 * 包装 `SettingsController.describe`：
 * 允许子用户只读读取管理员配置好的插件与皮肤设置（如 `dsh-claude-style`），
 * 同时强制返回 `writable: false` 并隐藏多租户自身配置命名空间。
 */
export function installSettingsDescribeGuard(
  controller: SettingsControllerLike,
  store: TenantStore,
  getDesktopActiveUser?: () => TenantUser | undefined,
): () => void {
  if (typeof controller.describe !== 'function') return () => {}
  const origDescribe = controller.describe

  controller.describe = function wrappedDescribe(this: SettingsControllerLike) {
    const principal = this?.ctx?.invocation?.peer?.principal
    const user =
      principal && typeof principal.userId === 'string' && principal.userId
        ? store.getUserById(principal.userId)
        : getDesktopActiveUser?.()
    const raw = origDescribe.call(this ?? controller)
    if (!user || user.role === 'admin') {
      return raw
    }
    if (raw && typeof (raw as Promise<SettingsDescribeResultLike>).then === 'function') {
      return (raw as Promise<SettingsDescribeResultLike>).then(sanitizeSettingsDescribeForSubUser)
    }
    return sanitizeSettingsDescribeForSubUser(raw as SettingsDescribeResultLike)
  }

  return () => {
    controller.describe = origDescribe
  }
}
