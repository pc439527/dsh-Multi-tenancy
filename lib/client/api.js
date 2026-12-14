const WEB_AUTH_BASE = '/plugins/dsh-multi-tenancy/auth';
const WEB_API_BASE = '/plugins/dsh-multi-tenancy/api';
const WEB_FEEDBACK_BASE = '/plugins/dsh-multi-tenancy/feedback';
const DESKTOP_AUTH_URL = 'api/dsh-multi-tenancy/auth';
const DESKTOP_ADMIN_URL = 'api/dsh-multi-tenancy/admin';
const TENANT_TOKEN_HEADER = 'x-dsh-tenant-token';
const DESKTOP_TOKEN_STORAGE_KEY = 'dsh-multi-tenancy:desktop-token';
export const AUTH_CHANGED_EVENT = 'dsh-multi-tenancy:auth-changed';
function isNonHttpOrigin() {
    if (typeof window === 'undefined')
        return false;
    const proto = window.location?.protocol;
    return proto !== 'http:' && proto !== 'https:';
}
let resolvedTransport = isNonHttpOrigin() ? 'desktop' : null;
let transportProbePromise = null;
export function isDesktopClientOrigin() {
    return isNonHttpOrigin();
}
export function isDesktopTransport() {
    return resolvedTransport === 'desktop';
}
export function notifyAuthChanged() {
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(AUTH_CHANGED_EVENT));
    }
}
function readStoredDesktopToken() {
    try {
        return typeof window !== 'undefined' ? window.localStorage.getItem(DESKTOP_TOKEN_STORAGE_KEY) : null;
    }
    catch {
        return null;
    }
}
function saveStoredDesktopToken(token) {
    try {
        if (typeof window === 'undefined')
            return;
        if (token)
            window.localStorage.setItem(DESKTOP_TOKEN_STORAGE_KEY, token);
        else
            window.localStorage.removeItem(DESKTOP_TOKEN_STORAGE_KEY);
    }
    catch {
        // 忽略受限环境存储异常
    }
}
export function readInjectedUser() {
    const raw = globalThis.__DSH_TENANT_USER__;
    if (raw && typeof raw === 'object' && 'id' in raw && 'username' in raw) {
        return raw;
    }
    return null;
}
async function rawJsonRequest(url, init, includeDesktopToken = false) {
    const headers = {
        'content-type': 'application/json',
        ...(init?.headers ?? {}),
    };
    if (includeDesktopToken) {
        const token = readStoredDesktopToken();
        if (token)
            headers[TENANT_TOKEN_HEADER] = token;
    }
    const res = await fetch(url, {
        credentials: 'same-origin',
        ...init,
        headers,
    });
    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().includes('application/json')) {
        throw new Error(`非 JSON 响应 (${res.status})`);
    }
    const data = (await res.json());
    if (!res.ok || data.ok === false) {
        throw new Error(data.error ?? `请求失败 (${res.status})`);
    }
    return data;
}
async function resolveTransport() {
    if (resolvedTransport)
        return resolvedTransport;
    if (transportProbePromise)
        return transportProbePromise;
    transportProbePromise = (async () => {
        try {
            await rawJsonRequest(`${WEB_AUTH_BASE}/status`, { method: 'GET' }, false);
            resolvedTransport = 'web';
            return 'web';
        }
        catch {
            resolvedTransport = 'desktop';
            return 'desktop';
        }
        finally {
            transportProbePromise = null;
        }
    })();
    return transportProbePromise;
}
export async function fetchAuthStatus() {
    const mode = await resolveTransport();
    if (mode === 'desktop') {
        try {
            const data = await rawJsonRequest(`${DESKTOP_AUTH_URL}?action=status`, { method: 'GET' }, true);
            if (!data.authenticated) {
                saveStoredDesktopToken(undefined);
            }
            return data;
        }
        catch {
            if (isNonHttpOrigin()) {
                return {
                    enabled: false,
                    needsBootstrap: false,
                    authenticated: false,
                    user: null,
                    mode: 'desktop',
                    desktopUnsupported: true,
                };
            }
            throw new Error('无法获取多租户服务状态');
        }
    }
    return rawJsonRequest(`${WEB_AUTH_BASE}/status`, { method: 'GET' }, false);
}
export async function bootstrapAdmin(input) {
    const mode = await resolveTransport();
    if (mode === 'desktop') {
        const data = await rawJsonRequest(DESKTOP_AUTH_URL, {
            method: 'POST',
            body: JSON.stringify({ action: 'bootstrap', ...input }),
        }, true);
        if (data.token)
            saveStoredDesktopToken(data.token);
        notifyAuthChanged();
        return data.user;
    }
    const data = await rawJsonRequest(`${WEB_AUTH_BASE}/bootstrap`, {
        method: 'POST',
        body: JSON.stringify(input),
    }, false);
    return data.user;
}
export async function loginWithPassword(username, password) {
    const mode = await resolveTransport();
    if (mode === 'desktop') {
        const data = await rawJsonRequest(DESKTOP_AUTH_URL, {
            method: 'POST',
            body: JSON.stringify({ action: 'login', username, password }),
        }, true);
        if (data.token)
            saveStoredDesktopToken(data.token);
        notifyAuthChanged();
        return data.user;
    }
    const data = await rawJsonRequest(`${WEB_AUTH_BASE}/login`, {
        method: 'POST',
        body: JSON.stringify({ username, password }),
    }, false);
    return data.user;
}
export async function fetchCurrentUser() {
    try {
        const mode = await resolveTransport();
        if (mode === 'desktop') {
            const data = await rawJsonRequest(`${DESKTOP_AUTH_URL}?action=me`, { method: 'GET' }, true);
            return data.user;
        }
        const data = await rawJsonRequest(`${WEB_AUTH_BASE}/me`, { method: 'GET' }, false);
        return data.user;
    }
    catch {
        return readInjectedUser();
    }
}
export async function logoutCurrentUser() {
    const mode = await resolveTransport();
    if (mode === 'desktop') {
        try {
            await rawJsonRequest(DESKTOP_AUTH_URL, {
                method: 'POST',
                body: JSON.stringify({ action: 'logout' }),
            }, true);
        }
        finally {
            saveStoredDesktopToken(undefined);
            notifyAuthChanged();
        }
        return;
    }
    await fetch(`${WEB_AUTH_BASE}/logout`, { method: 'POST', credentials: 'same-origin' });
    window.location.replace('/login');
}
export async function changeMyPassword(currentPassword, newPassword) {
    const mode = await resolveTransport();
    if (mode === 'desktop') {
        const data = await rawJsonRequest(DESKTOP_AUTH_URL, {
            method: 'POST',
            body: JSON.stringify({ action: 'change-password', currentPassword, newPassword }),
        }, true);
        if (data.token)
            saveStoredDesktopToken(data.token);
        return;
    }
    await rawJsonRequest(`${WEB_AUTH_BASE}/change-password`, {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
    }, false);
}
export async function fetchAdminOverview() {
    const mode = await resolveTransport();
    if (mode === 'desktop') {
        return rawJsonRequest(`${DESKTOP_ADMIN_URL}?action=overview`, { method: 'GET' }, true);
    }
    return rawJsonRequest(`${WEB_API_BASE}/overview`, { method: 'GET' }, false);
}
export async function setMultiTenancyEnabled(enabled) {
    const mode = await resolveTransport();
    if (mode === 'desktop') {
        const res = await rawJsonRequest(DESKTOP_ADMIN_URL, {
            method: 'POST',
            body: JSON.stringify({ action: 'set-config', enabled }),
        }, true);
        notifyAuthChanged();
        return res;
    }
    return rawJsonRequest(`${WEB_API_BASE}/config`, {
        method: 'POST',
        body: JSON.stringify({ enabled }),
    }, false);
}
export async function saveLoginPageConfig(patch) {
    const mode = await resolveTransport();
    if (mode === 'desktop') {
        const data = await rawJsonRequest(DESKTOP_ADMIN_URL, {
            method: 'POST',
            body: JSON.stringify({ action: 'set-login-page', loginPage: patch }),
        }, true);
        return data.loginPage;
    }
    const data = await rawJsonRequest(`${WEB_API_BASE}/login-page`, {
        method: 'POST',
        body: JSON.stringify(patch),
    }, false);
    return data.loginPage;
}
export async function createTenantUser(input) {
    const mode = await resolveTransport();
    if (mode === 'desktop') {
        const data = await rawJsonRequest(DESKTOP_ADMIN_URL, {
            method: 'POST',
            body: JSON.stringify({ action: 'create-user', user: input }),
        }, true);
        return data.user;
    }
    const data = await rawJsonRequest(`${WEB_API_BASE}/users`, {
        method: 'POST',
        body: JSON.stringify(input),
    }, false);
    return data.user;
}
export async function updateTenantUser(userId, patch) {
    const mode = await resolveTransport();
    if (mode === 'desktop') {
        const data = await rawJsonRequest(DESKTOP_ADMIN_URL, {
            method: 'POST',
            body: JSON.stringify({ action: 'update-user', userId, patch }),
        }, true);
        return data.user;
    }
    const data = await rawJsonRequest(`${WEB_API_BASE}/users/${encodeURIComponent(userId)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
    }, false);
    return data.user;
}
export async function revokeTenantUser(userId) {
    const mode = await resolveTransport();
    if (mode === 'desktop') {
        await rawJsonRequest(DESKTOP_ADMIN_URL, {
            method: 'POST',
            body: JSON.stringify({ action: 'revoke-user', userId }),
        }, true);
        return;
    }
    await rawJsonRequest(`${WEB_API_BASE}/users/${encodeURIComponent(userId)}/revoke`, { method: 'POST' }, false);
}
export async function deleteTenantUser(userId) {
    const mode = await resolveTransport();
    if (mode === 'desktop') {
        await rawJsonRequest(DESKTOP_ADMIN_URL, {
            method: 'POST',
            body: JSON.stringify({ action: 'delete-user', userId }),
        }, true);
        return;
    }
    await rawJsonRequest(`${WEB_API_BASE}/users/${encodeURIComponent(userId)}`, { method: 'DELETE' }, false);
}
export async function fetchFeedbackList() {
    const data = await rawJsonRequest(WEB_FEEDBACK_BASE, { method: 'GET' }, false);
    return { items: data.items ?? [], openCount: data.openCount ?? 0 };
}
export async function submitFeedback(input) {
    const data = await rawJsonRequest(WEB_FEEDBACK_BASE, {
        method: 'POST',
        body: JSON.stringify(input),
    }, false);
    return data.item;
}
export async function replyFeedback(id, reply) {
    const data = await rawJsonRequest(`${WEB_FEEDBACK_BASE}/${encodeURIComponent(id)}/reply`, {
        method: 'POST',
        body: JSON.stringify({ reply }),
    }, false);
    return data.item;
}
export async function updateFeedbackStatus(id, status) {
    const data = await rawJsonRequest(`${WEB_FEEDBACK_BASE}/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
    }, false);
    return data.item;
}
