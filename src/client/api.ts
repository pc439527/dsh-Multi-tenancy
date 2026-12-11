export interface ClientTenantUser {
  id: string
  username: string
  displayName: string
  role: 'admin' | 'user'
  disabled: boolean
  tokenVersion: number
  allowedModels: string[]
  defaultModel?: string
  allowedPlugins: string[]
  allowedTools: string[]
  deniedTools: string[]
  allowShell: boolean
  workspaceId?: string
  workspaceDir?: string
  quota: {
    dailyRequests: number
    dailyTokens: number
    monthlyTokens: number
  }
  sessionCount?: number
  usage?: {
    daily: { requests: number; inputTokens: number; outputTokens: number; totalTokens: number }
    monthlyTokens: number
  }
}

export interface AdminOverviewPayload {
  config: {
    enabled: boolean
    allowLaunchTokenBypass: boolean
    cookieMaxAgeDays: number
    allowAdminViewAllSessions: boolean
    tenantWorkspaceRoot: string
  }
  users: ClientTenantUser[]
  tools: Array<{ name: string; description: string; category: string; highRisk: boolean }>
  models: Array<{ id: string; provider: string; model: string; label: string }>
  plugins: Array<{ id: string; name: string; enabled: boolean }>
}

const AUTH_BASE = '/plugins/dsh-multi-tenancy/auth'
const API_BASE = '/plugins/dsh-multi-tenancy/api'

export function readInjectedUser(): ClientTenantUser | null {
  const raw = (globalThis as Record<string, unknown>).__DSH_TENANT_USER__
  if (raw && typeof raw === 'object' && 'id' in raw && 'username' in raw) {
    return raw as ClientTenantUser
  }
  return null
}

async function jsonRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  })
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string } & T
  if (!res.ok || data.ok === false) {
    throw new Error(data.error ?? `请求失败 (${res.status})`)
  }
  return data
}

export interface AuthStatusPayload {
  enabled: boolean
  needsBootstrap: boolean
  authenticated: boolean
  user: ClientTenantUser | null
}

export async function fetchAuthStatus(): Promise<AuthStatusPayload> {
  return jsonRequest<AuthStatusPayload>(`${AUTH_BASE}/status`, { method: 'GET' })
}

export async function bootstrapAdmin(input: {
  username: string
  password: string
  displayName?: string
}): Promise<ClientTenantUser> {
  const data = await jsonRequest<{ user: ClientTenantUser }>(`${AUTH_BASE}/bootstrap`, {
    method: 'POST',
    body: JSON.stringify(input),
  })
  return data.user
}

export async function loginWithPassword(username: string, password: string): Promise<ClientTenantUser> {
  const data = await jsonRequest<{ user: ClientTenantUser }>(`${AUTH_BASE}/login`, {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  })
  return data.user
}

export async function fetchCurrentUser(): Promise<ClientTenantUser | null> {
  try {
    const data = await jsonRequest<{ user: ClientTenantUser }>(`${AUTH_BASE}/me`, { method: 'GET' })
    return data.user
  } catch {
    return readInjectedUser()
  }
}

export async function logoutCurrentUser(): Promise<void> {
  await fetch(`${AUTH_BASE}/logout`, { method: 'POST', credentials: 'same-origin' })
  window.location.replace('/login')
}

export async function changeMyPassword(currentPassword: string, newPassword: string): Promise<void> {
  await jsonRequest(`${AUTH_BASE}/change-password`, {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
  })
}

export async function fetchAdminOverview(): Promise<AdminOverviewPayload> {
  return jsonRequest<AdminOverviewPayload>(`${API_BASE}/overview`, { method: 'GET' })
}

export async function setMultiTenancyEnabled(enabled: boolean): Promise<{ enabled: boolean }> {
  return jsonRequest<{ enabled: boolean }>(`${API_BASE}/config`, {
    method: 'POST',
    body: JSON.stringify({ enabled }),
  })
}

export async function createTenantUser(input: {
  username: string
  password: string
  displayName?: string
  role: 'admin' | 'user'
  allowShell: boolean
  allowedModels: string[]
  allowedPlugins: string[]
  allowedTools: string[]
  deniedTools: string[]
  quota: { dailyRequests: number; dailyTokens: number; monthlyTokens: number }
}): Promise<ClientTenantUser> {
  const data = await jsonRequest<{ user: ClientTenantUser }>(`${API_BASE}/users`, {
    method: 'POST',
    body: JSON.stringify(input),
  })
  return data.user
}

export async function updateTenantUser(
  userId: string,
  patch: Partial<{
    displayName: string
    role: 'admin' | 'user'
    disabled: boolean
    password: string
    allowShell: boolean
    allowedModels: string[]
    allowedPlugins: string[]
    allowedTools: string[]
    deniedTools: string[]
    quota: { dailyRequests: number; dailyTokens: number; monthlyTokens: number }
  }>,
): Promise<ClientTenantUser> {
  const data = await jsonRequest<{ user: ClientTenantUser }>(`${API_BASE}/users/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  })
  return data.user
}

export async function revokeTenantUser(userId: string): Promise<void> {
  await jsonRequest(`${API_BASE}/users/${encodeURIComponent(userId)}/revoke`, { method: 'POST' })
}

export async function deleteTenantUser(userId: string): Promise<void> {
  await jsonRequest(`${API_BASE}/users/${encodeURIComponent(userId)}`, { method: 'DELETE' })
}
