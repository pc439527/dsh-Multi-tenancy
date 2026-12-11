const AUTH_BASE = '/plugins/dsh-multi-tenancy/auth';
const API_BASE = '/plugins/dsh-multi-tenancy/api';
export function readInjectedUser() {
    const raw = globalThis.__DSH_TENANT_USER__;
    if (raw && typeof raw === 'object' && 'id' in raw && 'username' in raw) {
        return raw;
    }
    return null;
}
async function jsonRequest(url, init) {
    const res = await fetch(url, {
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
        ...init,
    });
    const data = (await res.json().catch(() => ({})));
    if (!res.ok || data.ok === false) {
        throw new Error(data.error ?? `请求失败 (${res.status})`);
    }
    return data;
}
export async function fetchAuthStatus() {
    return jsonRequest(`${AUTH_BASE}/status`, { method: 'GET' });
}
export async function bootstrapAdmin(input) {
    const data = await jsonRequest(`${AUTH_BASE}/bootstrap`, {
        method: 'POST',
        body: JSON.stringify(input),
    });
    return data.user;
}
export async function loginWithPassword(username, password) {
    const data = await jsonRequest(`${AUTH_BASE}/login`, {
        method: 'POST',
        body: JSON.stringify({ username, password }),
    });
    return data.user;
}
export async function fetchCurrentUser() {
    try {
        const data = await jsonRequest(`${AUTH_BASE}/me`, { method: 'GET' });
        return data.user;
    }
    catch {
        return readInjectedUser();
    }
}
export async function logoutCurrentUser() {
    await fetch(`${AUTH_BASE}/logout`, { method: 'POST', credentials: 'same-origin' });
    window.location.replace('/login');
}
export async function changeMyPassword(currentPassword, newPassword) {
    await jsonRequest(`${AUTH_BASE}/change-password`, {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
    });
}
export async function fetchAdminOverview() {
    return jsonRequest(`${API_BASE}/overview`, { method: 'GET' });
}
export async function setMultiTenancyEnabled(enabled) {
    return jsonRequest(`${API_BASE}/config`, {
        method: 'POST',
        body: JSON.stringify({ enabled }),
    });
}
export async function createTenantUser(input) {
    const data = await jsonRequest(`${API_BASE}/users`, {
        method: 'POST',
        body: JSON.stringify(input),
    });
    return data.user;
}
export async function updateTenantUser(userId, patch) {
    const data = await jsonRequest(`${API_BASE}/users/${encodeURIComponent(userId)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
    });
    return data.user;
}
export async function revokeTenantUser(userId) {
    await jsonRequest(`${API_BASE}/users/${encodeURIComponent(userId)}/revoke`, { method: 'POST' });
}
export async function deleteTenantUser(userId) {
    await jsonRequest(`${API_BASE}/users/${encodeURIComponent(userId)}`, { method: 'DELETE' });
}
