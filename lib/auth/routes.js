import { toPublicUser } from "../store/types.js";
import { resolveClientIp } from "./client-ip.js";
import { encodeSessionCookie, formatClearCookie, formatSetCookie } from "./cookie.js";
import { renderLoginPageHtml } from "./login-page.js";
export const AUTH_BASE_PATH = '/plugins/dsh-multi-tenancy/auth';
export const DESKTOP_AUTH_ROUTE = '/api/dsh-multi-tenancy/auth';
const MAX_ATTEMPTS = 10;
const WINDOW_MS = 5 * 60 * 1000;
const MAX_JSON_BODY = 512 * 1024;
export async function readJsonBody(req) {
    const chunks = [];
    let total = 0;
    for await (const chunk of req) {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        total += buf.byteLength;
        if (total > MAX_JSON_BODY) {
            throw new Error('请求体过大');
        }
        chunks.push(buf);
    }
    const text = Buffer.concat(chunks).toString('utf8').trim();
    if (!text)
        return {};
    return JSON.parse(text);
}
export function sendJson(res, status, payload, extraHeaders) {
    res.writeHead(status, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
        ...extraHeaders,
    });
    res.end(JSON.stringify(payload));
}
export function fetchJsonResponse(status, payload, extraHeaders) {
    return new Response(JSON.stringify(payload), {
        status,
        headers: {
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store',
            ...(extraHeaders ?? {}),
        },
    });
}
async function readFetchJsonBody(request) {
    const text = (await request.text()).trim();
    if (Buffer.byteLength(text, 'utf8') > MAX_JSON_BODY) {
        throw new Error('请求体过大');
    }
    if (!text)
        return {};
    return JSON.parse(text);
}
export function createAuthHandlers(deps) {
    const attempts = new Map();
    function clientKey(req) {
        return resolveClientIp(req);
    }
    function checkRateLimit(key) {
        const now = Date.now();
        const state = attempts.get(key);
        if (!state || state.resetAt <= now)
            return true;
        return state.count < MAX_ATTEMPTS;
    }
    function recordFailure(key) {
        const now = Date.now();
        const state = attempts.get(key);
        if (!state || state.resetAt <= now) {
            attempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
        }
        else {
            state.count += 1;
        }
    }
    function clearFailures(key) {
        attempts.delete(key);
    }
    const handleLoginPage = async (req, res) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
            res.writeHead(405);
            res.end();
            return;
        }
        const url = new URL(req.url ?? '/login', 'http://dsh.internal');
        const isPreview = url.searchParams.get('preview') === '1';
        const currentUser = deps.authenticateRequest(req);
        // 已登录用户访问 /login 直接跳回主页（管理员带 ?preview=1 时允许预览登录页效果）
        if (currentUser && !(isPreview && currentUser.role === 'admin')) {
            res.writeHead(302, { location: '/', 'cache-control': 'no-store' });
            res.end();
            return;
        }
        const html = renderLoginPageHtml({
            needsBootstrap: !deps.store.hasAnyAdmin(),
            loginPage: deps.store.getLoginPageConfig(),
            preview: isPreview,
        });
        res.writeHead(200, {
            'content-type': 'text/html; charset=utf-8',
            'cache-control': 'no-store',
        });
        res.end(req.method === 'HEAD' ? undefined : html);
    };
    function enrichSelfUser(user) {
        const summary = deps.store.getUsageSummary(user.id);
        return {
            ...toPublicUser(user),
            sessionCount: deps.store.listSessionIdsForUser(user.id).length,
            usage: {
                ...summary,
                trend: deps.store.getUsageTrend(14, user.id),
            },
        };
    }
    const handleAuthPrefix = async (req, res) => {
        const pathname = new URL(req.url ?? '/', 'http://dsh.internal').pathname;
        const subPath = pathname.slice(AUTH_BASE_PATH.length);
        if (subPath === '/status' && req.method === 'GET') {
            const cfg = deps.getConfig();
            const needsBootstrap = !deps.store.hasAnyAdmin();
            const user = deps.authenticateRequest(req);
            sendJson(res, 200, {
                ok: true,
                enabled: cfg.enabled,
                needsBootstrap,
                authenticated: Boolean(user),
                user: user ? enrichSelfUser(user) : null,
            });
            return;
        }
        if (subPath === '/me' && req.method === 'GET') {
            const user = deps.authenticateRequest(req);
            if (!user) {
                sendJson(res, 401, { ok: false, error: '未登录' });
                return;
            }
            sendJson(res, 200, { ok: true, user: enrichSelfUser(user) });
            return;
        }
        if (subPath === '/bootstrap' && req.method === 'POST') {
            if (deps.store.hasAnyAdmin()) {
                sendJson(res, 409, { ok: false, error: '系统管理员已初始化，请直接登录' });
                return;
            }
            try {
                const body = await readJsonBody(req);
                const user = await deps.store.createUser({
                    username: body.username ?? '',
                    password: body.password ?? '',
                    displayName: body.displayName || '系统管理员',
                    role: 'admin',
                    allowShell: true,
                });
                if (deps.onUserCreated) {
                    await deps.onUserCreated(user);
                }
                await deps.store.appendAuditLog({
                    action: 'bootstrap',
                    actorUsername: user.username,
                    targetUsername: user.username,
                    detail: '初始化首位系统管理员',
                    ip: clientKey(req),
                    ok: true,
                });
                const cfg = deps.getConfig();
                const token = encodeSessionCookie(user.id, user.tokenVersion, deps.store.getSigningSecret(), cfg.cookieMaxAgeDays);
                sendJson(res, 200, { ok: true, user: toPublicUser(user) }, { 'set-cookie': formatSetCookie(token.value, token.expiresAt, token.maxAgeSeconds, deps.isSecure()) });
            }
            catch (error) {
                sendJson(res, 400, { ok: false, error: error instanceof Error ? error.message : '初始化失败' });
            }
            return;
        }
        if (subPath === '/login' && req.method === 'POST') {
            const key = clientKey(req);
            if (!checkRateLimit(key)) {
                sendJson(res, 429, { ok: false, error: '登录尝试过于频繁，请 5 分钟后再试' });
                return;
            }
            try {
                const body = await readJsonBody(req);
                const user = deps.store.authenticate(body.username ?? '', body.password ?? '');
                if (!user) {
                    recordFailure(key);
                    await deps.store.appendAuditLog({
                        action: 'login_failed',
                        actorUsername: (body.username ?? '').trim() || 'unknown',
                        detail: '用户名或密码错误、账号已禁用或已过期',
                        ip: key,
                        ok: false,
                    });
                    sendJson(res, 401, { ok: false, error: '用户名或密码错误，或账号已被禁用/过期' });
                    return;
                }
                clearFailures(key);
                await deps.store.appendAuditLog({
                    action: 'login_success',
                    actorUsername: user.username,
                    detail: 'Web 登录成功',
                    ip: key,
                    ok: true,
                });
                const cfg = deps.getConfig();
                const token = encodeSessionCookie(user.id, user.tokenVersion, deps.store.getSigningSecret(), cfg.cookieMaxAgeDays);
                sendJson(res, 200, { ok: true, user: toPublicUser(user) }, { 'set-cookie': formatSetCookie(token.value, token.expiresAt, token.maxAgeSeconds, deps.isSecure()) });
            }
            catch (error) {
                sendJson(res, 400, { ok: false, error: error instanceof Error ? error.message : '请求格式错误' });
            }
            return;
        }
        if (subPath === '/logout' && req.method === 'POST') {
            const current = deps.authenticateRequest(req);
            if (current) {
                await deps.store.appendAuditLog({
                    action: 'logout',
                    actorUsername: current.username,
                    detail: '主动退出登录',
                    ip: clientKey(req),
                    ok: true,
                });
            }
            sendJson(res, 200, { ok: true }, { 'set-cookie': formatClearCookie(deps.isSecure()) });
            return;
        }
        if (subPath === '/change-password' && req.method === 'POST') {
            const current = deps.authenticateRequest(req);
            if (!current) {
                sendJson(res, 401, { ok: false, error: '请先登录' });
                return;
            }
            try {
                const body = await readJsonBody(req);
                if (!deps.store.authenticate(current.username, body.currentPassword ?? '')) {
                    sendJson(res, 400, { ok: false, error: '当前密码不正确' });
                    return;
                }
                const updated = await deps.store.updateUser(current.id, { password: body.newPassword ?? '' });
                deps.onUserRevoked(updated.id);
                await deps.store.appendAuditLog({
                    action: 'change_password',
                    actorUsername: current.username,
                    targetUsername: current.username,
                    detail: '自助修改登录密码并吊销旧会话',
                    ip: clientKey(req),
                    ok: true,
                });
                const cfg = deps.getConfig();
                const token = encodeSessionCookie(updated.id, updated.tokenVersion, deps.store.getSigningSecret(), cfg.cookieMaxAgeDays);
                sendJson(res, 200, { ok: true }, { 'set-cookie': formatSetCookie(token.value, token.expiresAt, token.maxAgeSeconds, deps.isSecure()) });
            }
            catch (error) {
                sendJson(res, 400, { ok: false, error: error instanceof Error ? error.message : '修改密码失败' });
            }
            return;
        }
        sendJson(res, 404, { ok: false, error: 'Not Found' });
    };
    /**
     * 传输层无关的 WHATWG Fetch 认证处理器，挂载在 `ctx.connection.fetch.register('/api/dsh-multi-tenancy/auth')`，
     * 用于 DSH Desktop（Electron IPC）及无 `webServer` 场景下的登录、初始化、改密与退出。
     */
    const handleDesktopAuthFetch = async (request) => {
        const authFetch = (req) => deps.authenticateFetchRequest?.(req);
        const url = new URL(request.url, 'http://dsh.internal');
        if (request.method === 'GET') {
            const action = url.searchParams.get('action') ?? 'status';
            if (action === 'status') {
                const cfg = deps.getConfig();
                const needsBootstrap = !deps.store.hasAnyAdmin();
                const user = authFetch(request);
                return fetchJsonResponse(200, {
                    ok: true,
                    enabled: cfg.enabled,
                    needsBootstrap,
                    authenticated: Boolean(user),
                    user: user ? enrichSelfUser(user) : null,
                    mode: 'desktop',
                });
            }
            if (action === 'me') {
                const user = authFetch(request);
                if (!user) {
                    return fetchJsonResponse(401, { ok: false, error: '未登录' });
                }
                return fetchJsonResponse(200, { ok: true, user: enrichSelfUser(user), mode: 'desktop' });
            }
            return fetchJsonResponse(404, { ok: false, error: 'Not Found' });
        }
        if (request.method === 'POST') {
            let body;
            try {
                body = await readFetchJsonBody(request);
            }
            catch (error) {
                return fetchJsonResponse(400, { ok: false, error: error instanceof Error ? error.message : '请求格式错误' });
            }
            const action = typeof body.action === 'string' ? body.action : url.searchParams.get('action') ?? '';
            if (action === 'bootstrap') {
                if (deps.store.hasAnyAdmin()) {
                    return fetchJsonResponse(409, { ok: false, error: '系统管理员已初始化，请直接登录' });
                }
                try {
                    const user = await deps.store.createUser({
                        username: typeof body.username === 'string' ? body.username : '',
                        password: typeof body.password === 'string' ? body.password : '',
                        displayName: typeof body.displayName === 'string' && body.displayName ? body.displayName : '系统管理员',
                        role: 'admin',
                        allowShell: true,
                    });
                    if (deps.onUserCreated) {
                        await deps.onUserCreated(user);
                    }
                    const cfg = deps.getConfig();
                    const token = encodeSessionCookie(user.id, user.tokenVersion, deps.store.getSigningSecret(), cfg.cookieMaxAgeDays);
                    deps.onDesktopSessionChange?.(token.value);
                    return fetchJsonResponse(200, { ok: true, user: toPublicUser(user), token: token.value, mode: 'desktop' }, { 'set-cookie': formatSetCookie(token.value, token.expiresAt, token.maxAgeSeconds, deps.isSecure()) });
                }
                catch (error) {
                    return fetchJsonResponse(400, { ok: false, error: error instanceof Error ? error.message : '初始化失败' });
                }
            }
            if (action === 'login') {
                const key = 'desktop-local';
                if (!checkRateLimit(key)) {
                    return fetchJsonResponse(429, { ok: false, error: '登录尝试过于频繁，请 5 分钟后再试' });
                }
                const username = typeof body.username === 'string' ? body.username : '';
                const password = typeof body.password === 'string' ? body.password : '';
                const user = deps.store.authenticate(username, password);
                if (!user) {
                    recordFailure(key);
                    await deps.store.appendAuditLog({
                        action: 'login_failed',
                        actorUsername: username.trim() || 'unknown',
                        detail: 'Desktop 登录失败：凭证无效或账号已禁用/过期',
                        ip: 'desktop-local',
                        ok: false,
                    });
                    return fetchJsonResponse(401, { ok: false, error: '用户名或密码错误，或账号已被禁用/过期' });
                }
                clearFailures(key);
                await deps.store.appendAuditLog({
                    action: 'login_success',
                    actorUsername: user.username,
                    detail: 'Desktop 登录成功',
                    ip: 'desktop-local',
                    ok: true,
                });
                const cfg = deps.getConfig();
                const token = encodeSessionCookie(user.id, user.tokenVersion, deps.store.getSigningSecret(), cfg.cookieMaxAgeDays);
                deps.onDesktopSessionChange?.(token.value);
                return fetchJsonResponse(200, { ok: true, user: toPublicUser(user), token: token.value, mode: 'desktop' }, { 'set-cookie': formatSetCookie(token.value, token.expiresAt, token.maxAgeSeconds, deps.isSecure()) });
            }
            if (action === 'logout') {
                deps.onDesktopSessionChange?.(undefined);
                return fetchJsonResponse(200, { ok: true, mode: 'desktop' }, { 'set-cookie': formatClearCookie(deps.isSecure()) });
            }
            if (action === 'change-password') {
                const current = authFetch(request);
                if (!current) {
                    return fetchJsonResponse(401, { ok: false, error: '请先登录' });
                }
                try {
                    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
                    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
                    if (!deps.store.authenticate(current.username, currentPassword)) {
                        return fetchJsonResponse(400, { ok: false, error: '当前密码不正确' });
                    }
                    const updated = await deps.store.updateUser(current.id, { password: newPassword });
                    deps.onUserRevoked(updated.id);
                    const cfg = deps.getConfig();
                    const token = encodeSessionCookie(updated.id, updated.tokenVersion, deps.store.getSigningSecret(), cfg.cookieMaxAgeDays);
                    deps.onDesktopSessionChange?.(token.value);
                    return fetchJsonResponse(200, { ok: true, token: token.value, mode: 'desktop' }, { 'set-cookie': formatSetCookie(token.value, token.expiresAt, token.maxAgeSeconds, deps.isSecure()) });
                }
                catch (error) {
                    return fetchJsonResponse(400, { ok: false, error: error instanceof Error ? error.message : '修改密码失败' });
                }
            }
            return fetchJsonResponse(404, { ok: false, error: 'Not Found' });
        }
        return fetchJsonResponse(405, { ok: false, error: 'Method Not Allowed' });
    };
    return { handleLoginPage, handleAuthPrefix, handleDesktopAuthFetch };
}
