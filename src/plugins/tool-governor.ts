import type { TenantStore } from '../store/tenant-store.ts'
import { SHELL_TOOL_NAMES, type TenantUser } from '../store/types.ts'
import type { ToolsServiceLike } from './catalog.ts'

function matchesPattern(toolName: string, pattern: string): boolean {
  const trimmed = pattern.trim()
  if (!trimmed) return false
  if (trimmed === '*') return true
  if (trimmed.endsWith('*')) {
    return toolName.startsWith(trimmed.slice(0, -1))
  }
  return toolName === trimmed
}

/**
 * 判断指定用户是否有权调用某个工具。
 */
export function isToolAllowedForUser(user: TenantUser, toolName: string): { allowed: boolean; reason?: string } {
  if (user.disabled) {
    return { allowed: false, reason: '账号已被禁用，禁止调用工具' }
  }

  // 显式黑名单最高优先级
  if (user.deniedTools.some((pattern) => matchesPattern(toolName, pattern))) {
    return { allowed: false, reason: `管理员已禁用工具 "${toolName}"` }
  }

  // 管理员默认拥有全部工具权限
  if (user.role === 'admin') {
    return { allowed: true }
  }

  // 高危本地 Shell 工具必须显式开启 allowShell
  if (SHELL_TOOL_NAMES.has(toolName.toLowerCase()) && !user.allowShell) {
    return {
      allowed: false,
      reason: `当前账号未获授权使用本地 Shell 工具 "${toolName}"，请联系管理员开通`,
    }
  }

  // 若配置了白名单（allowedTools），则仅允许命中白名单的工具
  if (user.allowedTools.length > 0) {
    const matched = user.allowedTools.some((pattern) => matchesPattern(toolName, pattern))
    if (!matched) {
      return {
        allowed: false,
        reason: `当前账号未被授权使用工具 "${toolName}"`,
      }
    }
  }

  return { allowed: true }
}

/**
 * 计算对某用户在给定工具集合中应隐藏（deny）的工具列表，供 `agent.ctx.tools.restrict({ deny })` 使用。
 */
export function computeDeniedToolsForUser(user: TenantUser, allToolNames: readonly string[]): string[] {
  const denied: string[] = []
  for (const name of allToolNames) {
    if (!isToolAllowedForUser(user, name).allowed) {
      denied.push(name)
    }
  }
  return denied
}

/**
 * 在全局 `ctx.tools` 上注册单调守卫（guard）：
 * 无论通过模型直接调用、子代理还是 PTC 嵌套执行，只要该会话归属用户无权使用该工具，一律强制拒绝。
 */
export function installGlobalToolGuard(
  tools: ToolsServiceLike,
  store: TenantStore,
  getDesktopActiveUser?: () => TenantUser | undefined,
): () => void {
  if (!tools.guard) return () => {}
  return tools.guard((exec) => {
    const sessionId = exec.agent?.sessionId
    const ownerId = sessionId ? store.getSessionOwner(sessionId) : undefined
    let user: TenantUser | undefined
    if (ownerId) {
      user = store.getUserById(ownerId)
      if (!user) return '会话归属账号不存在，拒绝工具执行'
    } else {
      user = getDesktopActiveUser?.()
    }
    if (!user) return undefined
    const decision = isToolAllowedForUser(user, exec.name)
    return decision.allowed ? undefined : decision.reason ?? `无权调用工具 "${exec.name}"`
  })
}
