import type { IncomingMessage, ServerResponse } from 'node:http'
import { readJsonBody, sendJson } from '../auth/routes.ts'
import type { MultiTenancyConfig } from '../config.ts'
import type { ToolCatalogItem } from '../plugins/catalog.ts'
import type { CreateUserInput, TenantStore, UpdateUserInput } from '../store/tenant-store.ts'
import { toPublicUser, type TenantUser } from '../store/types.ts'

export const ADMIN_API_BASE_PATH = '/plugins/dsh-multi-tenancy/api'

export interface AdminRoutesDeps {
  store: TenantStore
  getConfig: () => MultiTenancyConfig
  authenticateRequest: (req: IncomingMessage) => TenantUser | undefined
  onUserRevoked: (userId: string) => void
  onPolicyChanged: (userId?: string) => void
  onUserCreated: (user: TenantUser) => Promise<void>
  listTools: () => ToolCatalogItem[]
  listModels: () => Promise<Array<{ id: string; provider: string; model: string; label: string }>>
  listPlugins: () => Promise<Array<{ id: string; name: string; enabled: boolean }>>
}

export function createAdminApiHandler(deps: AdminRoutesDeps) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const actor = deps.authenticateRequest(req)
    if (!actor) {
      sendJson(res, 401, { ok: false, error: '未登录' })
      return
    }
    if (actor.role !== 'admin') {
      sendJson(res, 403, { ok: false, error: '仅管理员可访问多租户控制台' })
      return
    }

    const url = new URL(req.url ?? '/', 'http://dsh.internal')
    const subPath = url.pathname.slice(ADMIN_API_BASE_PATH.length)

    // GET /overview
    if (subPath === '/overview' && req.method === 'GET') {
      const [models, plugins] = await Promise.all([
        deps.listModels().catch(() => []),
        deps.listPlugins().catch(() => []),
      ])
      const users = deps.store.listUsers().map((u) => ({
        ...toPublicUser(u),
        sessionCount: deps.store.listSessionIdsForUser(u.id).length,
        usage: deps.store.getUsageSummary(u.id),
      }))
      const cfg = deps.getConfig()
      sendJson(res, 200, {
        ok: true,
        config: {
          enabled: cfg.enabled,
          allowLaunchTokenBypass: cfg.allowLaunchTokenBypass,
          cookieMaxAgeDays: cfg.cookieMaxAgeDays,
          allowAdminViewAllSessions: cfg.allowAdminViewAllSessions,
          tenantWorkspaceRoot: cfg.tenantWorkspaceRoot,
        },
        users,
        tools: deps.listTools(),
        models,
        plugins,
      })
      return
    }

    // POST /users
    if (subPath === '/users' && req.method === 'POST') {
      try {
        const body = await readJsonBody<CreateUserInput>(req)
        const created = await deps.store.createUser(body)
        await deps.onUserCreated(created)
        deps.onPolicyChanged(created.id)
        sendJson(res, 201, { ok: true, user: toPublicUser(created) })
      } catch (error) {
        sendJson(res, 400, { ok: false, error: error instanceof Error ? error.message : '创建用户失败' })
      }
      return
    }

    // /users/:id(/revoke)
    const userMatch = /^\/users\/([^/]+)(\/revoke)?$/.exec(subPath)
    if (userMatch) {
      const userId = decodeURIComponent(userMatch[1] ?? '')
      const isRevoke = userMatch[2] === '/revoke'

      if (isRevoke && req.method === 'POST') {
        try {
          const updated = await deps.store.revokeUserSessions(userId)
          deps.onUserRevoked(userId)
          sendJson(res, 200, { ok: true, user: toPublicUser(updated) })
        } catch (error) {
          sendJson(res, 400, { ok: false, error: error instanceof Error ? error.message : '强制下线失败' })
        }
        return
      }

      if (!isRevoke && req.method === 'PATCH') {
        try {
          const patch = await readJsonBody<UpdateUserInput>(req)
          const before = deps.store.getUserById(userId)
          const updated = await deps.store.updateUser(userId, patch)
          if (before && (before.tokenVersion !== updated.tokenVersion || before.role !== updated.role || updated.disabled)) {
            deps.onUserRevoked(userId)
          }
          deps.onPolicyChanged(userId)
          sendJson(res, 200, { ok: true, user: toPublicUser(updated) })
        } catch (error) {
          sendJson(res, 400, { ok: false, error: error instanceof Error ? error.message : '更新用户失败' })
        }
        return
      }

      if (!isRevoke && req.method === 'DELETE') {
        try {
          await deps.store.deleteUser(userId)
          deps.onUserRevoked(userId)
          deps.onPolicyChanged()
          sendJson(res, 200, { ok: true })
        } catch (error) {
          sendJson(res, 400, { ok: false, error: error instanceof Error ? error.message : '删除用户失败' })
        }
        return
      }
    }

    sendJson(res, 404, { ok: false, error: 'Not Found' })
  }
}
