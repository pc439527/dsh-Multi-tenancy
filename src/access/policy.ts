import type { MultiTenancyConfig } from '../config.ts'
import type { TenantStore } from '../store/tenant-store.ts'
import type { TenantPrincipal } from '../store/types.ts'

/** 普通子用户在 global 资源上允许调用的基础只读/会话入口动作 */
export const USER_GLOBAL_ACTIONS: readonly string[] = [
  'remoteAccess/follow',
  'session/list',
  'session/search',
  'session/create',
  'session/control',
  'session/modelCatalog',
  'workspace/follow',
  'workspace/list',
  'commands/list',
  'agentPreset/list',
  'permissionPresets/list',
  'userQuestions/answer',
  'messageFeedback/submit',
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
  'pluginManager/install',
  'pluginManager/uninstall',
  'pluginManager/enable',
  'pluginManager/disable',
  'pluginManager/listVersionExemptions',
  'pluginManager/setVersionExemption',
  'pluginInventory/list',
  'pluginMarket/search',
  'pluginMarket/list',
  'account/status',
  'account/login',
  'account/logout',
  'workspace/create',
  'workspace/remove',
  'workspace/reorder',
  'session/initializeDefaultModel',
  'session/canOpenWorkspacePath',
  'session/workspaceDesktop',
  'session/openWorkspacePath',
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
  'session/selectModel',
  'session/fileReferences',
  'session/skillCatalog',
  'session/delete',
  'workspace/follow',
  'workspace/archiveSession',
  'workspace/unarchiveSession',
  'workspace/pinSession',
  'workspace/unpinSession',
  'workspaceFiles/list',
  'workspaceFiles/read',
  'userQuestions/answer',
  'userQuestions/follow',
  'subagent/follow',
  'subagent/list',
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
  'workspace/archiveSession',
  'workspace/unarchiveSession',
  'workspace/pinSession',
  'workspace/unpinSession',
  'workspaceFiles/list',
  'workspaceFiles/read',
  'session/create',
]

/** 受限系统管理前缀（普通子用户绝对禁止） */
const ADMIN_ONLY_PREFIXES = [
  'settings/',
  'credentials/',
  'pluginManager/',
  'pluginMarket/',
  'account/',
  'cordisHostRunner/',
]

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
      if (!user || user.disabled) {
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
          ? Object.keys(store.listUsers().reduce<Record<string, true>>((acc) => acc, {}))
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
