import { resolveClientIp } from "../auth/client-ip.js";
import { fetchJsonResponse, readJsonBody, sendJson } from "../auth/routes.js";
import { toPublicUser } from "../store/types.js";
export const ADMIN_API_BASE_PATH = '/plugins/dsh-multi-tenancy/api';
export const DESKTOP_ADMIN_ROUTE = '/api/dsh-multi-tenancy/admin';
async function buildOverviewPayload(deps) {
    const [models, plugins, kbCatalog] = await Promise.all([
        deps.listModels().catch(() => []),
        deps.listPlugins().catch(() => []),
        deps.listKnowledgeBases
            ? deps.listKnowledgeBases().catch(() => ({ available: false, items: [] }))
            : Promise.resolve({ available: false, items: [] }),
    ]);
    const users = deps.store.listUsers().map((u) => ({
        ...toPublicUser(u),
        sessionCount: deps.store.listSessionIdsForUser(u.id).length,
        usage: {
            ...deps.store.getUsageSummary(u.id),
            trend: deps.store.getUsageTrend(14, u.id),
        },
    }));
    const cfg = deps.getConfig();
    return {
        ok: true,
        config: {
            enabled: cfg.enabled,
            allowLaunchTokenBypass: cfg.allowLaunchTokenBypass,
            cookieMaxAgeDays: cfg.cookieMaxAgeDays,
            allowAdminViewAllSessions: cfg.allowAdminViewAllSessions,
            tenantWorkspaceRoot: cfg.tenantWorkspaceRoot,
        },
        loginPage: deps.store.getLoginPageConfig(),
        usageTrend: deps.store.getUsageTrend(14),
        auditLogs: deps.store.listAuditLogs(200),
        users,
        tools: deps.listTools(),
        models,
        plugins,
        weknoraAvailable: kbCatalog.available,
        knowledgeBases: kbCatalog.items,
    };
}
export function createAdminApiHandler(deps) {
    return async (req, res) => {
        const actor = deps.authenticateRequest(req);
        if (!actor) {
            sendJson(res, 401, { ok: false, error: '未登录' });
            return;
        }
        if (actor.role !== 'admin') {
            sendJson(res, 403, { ok: false, error: '仅管理员可访问多租户控制台' });
            return;
        }
        const url = new URL(req.url ?? '/', 'http://dsh.internal');
        const subPath = url.pathname.slice(ADMIN_API_BASE_PATH.length);
        // GET /overview
        if (subPath === '/overview' && req.method === 'GET') {
            sendJson(res, 200, await buildOverviewPayload(deps));
            return;
        }
        // POST /config (实时切换多租户启用状态)
        if (subPath === '/config' && req.method === 'POST') {
            try {
                const body = await readJsonBody(req);
                if (typeof body.enabled !== 'boolean') {
                    sendJson(res, 400, { ok: false, error: 'enabled 必须为布尔值' });
                    return;
                }
                await deps.store.setEnabledOverride(body.enabled);
                deps.onPolicyChanged();
                await deps.store.appendAuditLog({
                    action: 'config_changed',
                    actorUsername: actor.username,
                    detail: body.enabled ? '启用多租户全局拦截' : '临时停用多租户全局拦截',
                    ip: resolveClientIp(req),
                    ok: true,
                });
                sendJson(res, 200, { ok: true, enabled: body.enabled });
            }
            catch (error) {
                sendJson(res, 400, { ok: false, error: error instanceof Error ? error.message : '更新配置失败' });
            }
            return;
        }
        // POST /login-page (保存登录页外观与自定义 CSS 配置)
        if (subPath === '/login-page' && req.method === 'POST') {
            try {
                const body = await readJsonBody(req);
                const saved = await deps.store.setLoginPageConfig(body);
                await deps.store.appendAuditLog({
                    action: 'login_page_updated',
                    actorUsername: actor.username,
                    detail: `更新登录页配置（主题：${saved.theme}）`,
                    ip: resolveClientIp(req),
                    ok: true,
                });
                sendJson(res, 200, { ok: true, loginPage: saved });
            }
            catch (error) {
                sendJson(res, 400, { ok: false, error: error instanceof Error ? error.message : '保存登录页配置失败' });
            }
            return;
        }
        // POST /users
        if (subPath === '/users' && req.method === 'POST') {
            try {
                const body = await readJsonBody(req);
                const created = await deps.store.createUser(body);
                await deps.onUserCreated(created);
                deps.onPolicyChanged(created.id);
                await deps.store.appendAuditLog({
                    action: 'user_created',
                    actorUsername: actor.username,
                    targetUsername: created.username,
                    detail: `创建${created.role === 'admin' ? '管理员' : '子用户'}（Shell: ${created.allowShell ? '开' : '关'}）`,
                    ip: resolveClientIp(req),
                    ok: true,
                });
                sendJson(res, 201, { ok: true, user: toPublicUser(created) });
            }
            catch (error) {
                sendJson(res, 400, { ok: false, error: error instanceof Error ? error.message : '创建用户失败' });
            }
            return;
        }
        // /users/:id(/revoke)
        const userMatch = /^\/users\/([^/]+)(\/revoke)?$/.exec(subPath);
        if (userMatch) {
            const userId = decodeURIComponent(userMatch[1] ?? '');
            const isRevoke = userMatch[2] === '/revoke';
            if (isRevoke && req.method === 'POST') {
                try {
                    const updated = await deps.store.revokeUserSessions(userId);
                    deps.onUserRevoked(userId);
                    await deps.store.appendAuditLog({
                        action: 'user_revoked',
                        actorUsername: actor.username,
                        targetUsername: updated.username,
                        detail: '强制下线并吊销全部活跃会话',
                        ip: resolveClientIp(req),
                        ok: true,
                    });
                    sendJson(res, 200, { ok: true, user: toPublicUser(updated) });
                }
                catch (error) {
                    sendJson(res, 400, { ok: false, error: error instanceof Error ? error.message : '强制下线失败' });
                }
                return;
            }
            if (!isRevoke && req.method === 'PATCH') {
                try {
                    const patch = await readJsonBody(req);
                    const before = deps.store.getUserById(userId);
                    const updated = await deps.store.updateUser(userId, patch);
                    if (before && (before.tokenVersion !== updated.tokenVersion || before.role !== updated.role || updated.disabled)) {
                        deps.onUserRevoked(userId);
                    }
                    deps.onPolicyChanged(userId);
                    const changedFields = Object.keys(patch).filter((k) => k !== 'password');
                    if (patch.password)
                        changedFields.push('password(已重置)');
                    await deps.store.appendAuditLog({
                        action: 'user_updated',
                        actorUsername: actor.username,
                        targetUsername: updated.username,
                        detail: `更新字段：${changedFields.join(', ') || '无'}`,
                        ip: resolveClientIp(req),
                        ok: true,
                    });
                    sendJson(res, 200, { ok: true, user: toPublicUser(updated) });
                }
                catch (error) {
                    sendJson(res, 400, { ok: false, error: error instanceof Error ? error.message : '更新用户失败' });
                }
                return;
            }
            if (!isRevoke && req.method === 'DELETE') {
                try {
                    const target = deps.store.getUserById(userId);
                    await deps.store.deleteUser(userId);
                    deps.onUserRevoked(userId);
                    deps.onPolicyChanged();
                    await deps.store.appendAuditLog({
                        action: 'user_deleted',
                        actorUsername: actor.username,
                        targetUsername: target?.username ?? userId,
                        detail: '删除成员账号',
                        ip: resolveClientIp(req),
                        ok: true,
                    });
                    sendJson(res, 200, { ok: true });
                }
                catch (error) {
                    sendJson(res, 400, { ok: false, error: error instanceof Error ? error.message : '删除用户失败' });
                }
                return;
            }
        }
        sendJson(res, 404, { ok: false, error: 'Not Found' });
    };
}
/**
 * 传输层无关的 WHATWG Fetch 管理员处理器，挂载在 `ctx.connection.fetch.register('/api/dsh-multi-tenancy/admin')`，
 * 仅使用 GET / POST 动作分发以兼容 DSH Desktop（Electron IPC）的 `ConnectionFetchRoute` 约束。
 */
export function createDesktopAdminFetchHandler(deps) {
    return async (request) => {
        const actor = deps.authenticateFetchRequest?.(request);
        if (!actor) {
            return fetchJsonResponse(401, { ok: false, error: '未登录' });
        }
        if (actor.role !== 'admin') {
            return fetchJsonResponse(403, { ok: false, error: '仅管理员可访问多租户控制台' });
        }
        const url = new URL(request.url, 'http://dsh.internal');
        if (request.method === 'GET') {
            const action = url.searchParams.get('action') ?? 'overview';
            if (action === 'overview') {
                return fetchJsonResponse(200, await buildOverviewPayload(deps));
            }
            return fetchJsonResponse(404, { ok: false, error: 'Not Found' });
        }
        if (request.method === 'POST') {
            let body;
            try {
                const text = (await request.text()).trim();
                body = text ? JSON.parse(text) : {};
            }
            catch {
                return fetchJsonResponse(400, { ok: false, error: '请求体 JSON 格式错误' });
            }
            const action = typeof body.action === 'string' ? body.action : url.searchParams.get('action') ?? '';
            if (action === 'set-config') {
                try {
                    if (typeof body.enabled !== 'boolean') {
                        return fetchJsonResponse(400, { ok: false, error: 'enabled 必须为布尔值' });
                    }
                    await deps.store.setEnabledOverride(body.enabled);
                    deps.onPolicyChanged();
                    return fetchJsonResponse(200, { ok: true, enabled: body.enabled });
                }
                catch (error) {
                    return fetchJsonResponse(400, { ok: false, error: error instanceof Error ? error.message : '更新配置失败' });
                }
            }
            if (action === 'set-login-page') {
                try {
                    const patch = (body.loginPage && typeof body.loginPage === 'object' ? body.loginPage : body);
                    const saved = await deps.store.setLoginPageConfig(patch);
                    return fetchJsonResponse(200, { ok: true, loginPage: saved });
                }
                catch (error) {
                    return fetchJsonResponse(400, { ok: false, error: error instanceof Error ? error.message : '保存登录页配置失败' });
                }
            }
            if (action === 'create-user') {
                try {
                    const input = (body.user && typeof body.user === 'object' ? body.user : body);
                    const created = await deps.store.createUser(input);
                    await deps.onUserCreated(created);
                    deps.onPolicyChanged(created.id);
                    return fetchJsonResponse(201, { ok: true, user: toPublicUser(created) });
                }
                catch (error) {
                    return fetchJsonResponse(400, { ok: false, error: error instanceof Error ? error.message : '创建用户失败' });
                }
            }
            if (action === 'update-user') {
                const userId = typeof body.userId === 'string' ? body.userId : '';
                if (!userId)
                    return fetchJsonResponse(400, { ok: false, error: '缺少 userId' });
                try {
                    const patch = (body.patch && typeof body.patch === 'object' ? body.patch : {});
                    const before = deps.store.getUserById(userId);
                    const updated = await deps.store.updateUser(userId, patch);
                    if (before && (before.tokenVersion !== updated.tokenVersion || before.role !== updated.role || updated.disabled)) {
                        deps.onUserRevoked(userId);
                    }
                    deps.onPolicyChanged(userId);
                    return fetchJsonResponse(200, { ok: true, user: toPublicUser(updated) });
                }
                catch (error) {
                    return fetchJsonResponse(400, { ok: false, error: error instanceof Error ? error.message : '更新用户失败' });
                }
            }
            if (action === 'revoke-user') {
                const userId = typeof body.userId === 'string' ? body.userId : '';
                if (!userId)
                    return fetchJsonResponse(400, { ok: false, error: '缺少 userId' });
                try {
                    const updated = await deps.store.revokeUserSessions(userId);
                    deps.onUserRevoked(userId);
                    return fetchJsonResponse(200, { ok: true, user: toPublicUser(updated) });
                }
                catch (error) {
                    return fetchJsonResponse(400, { ok: false, error: error instanceof Error ? error.message : '强制下线失败' });
                }
            }
            if (action === 'delete-user') {
                const userId = typeof body.userId === 'string' ? body.userId : '';
                if (!userId)
                    return fetchJsonResponse(400, { ok: false, error: '缺少 userId' });
                try {
                    await deps.store.deleteUser(userId);
                    deps.onUserRevoked(userId);
                    deps.onPolicyChanged();
                    return fetchJsonResponse(200, { ok: true });
                }
                catch (error) {
                    return fetchJsonResponse(400, { ok: false, error: error instanceof Error ? error.message : '删除用户失败' });
                }
            }
            return fetchJsonResponse(404, { ok: false, error: 'Not Found' });
        }
        return fetchJsonResponse(405, { ok: false, error: 'Method Not Allowed' });
    };
}
