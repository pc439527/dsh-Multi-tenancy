import { fetchJsonResponse, readJsonBody, sendJson } from "../auth/routes.js";
import { toPublicUser } from "../store/types.js";
export const ADMIN_API_BASE_PATH = '/plugins/dsh-multi-tenancy/api';
export const DESKTOP_ADMIN_ROUTE = '/api/dsh-multi-tenancy/admin';
async function buildOverviewPayload(deps) {
    const [models, plugins] = await Promise.all([
        deps.listModels().catch(() => []),
        deps.listPlugins().catch(() => []),
    ]);
    const users = deps.store.listUsers().map((u) => ({
        ...toPublicUser(u),
        sessionCount: deps.store.listSessionIdsForUser(u.id).length,
        usage: deps.store.getUsageSummary(u.id),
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
        users,
        tools: deps.listTools(),
        models,
        plugins,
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
                    sendJson(res, 200, { ok: true, user: toPublicUser(updated) });
                }
                catch (error) {
                    sendJson(res, 400, { ok: false, error: error instanceof Error ? error.message : '更新用户失败' });
                }
                return;
            }
            if (!isRevoke && req.method === 'DELETE') {
                try {
                    await deps.store.deleteUser(userId);
                    deps.onUserRevoked(userId);
                    deps.onPolicyChanged();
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
