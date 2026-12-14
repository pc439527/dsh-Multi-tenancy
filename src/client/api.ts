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
  allowedKnowledgeBases?: string[]
  weknoraAllowWrite?: boolean
  allowedTools: string[]
  deniedTools: string[]
  allowShell: boolean
  workspaceId?: string
  workspaceDir?: string
  expiresAt?: number
  quota: {
    dailyRequests: number
    dailyTokens: number
    monthlyTokens: number
  }
  sessionCount?: number
  usage?: {
    daily: { requests: number; inputTokens: number; outputTokens: number; totalTokens: number }
    monthlyTokens: number
    trend?: Array<{ date: string; requests: number; totalTokens: number }>
  }
}

export interface ClientAuditLogEntry {
  id: string
  timestamp: number
  action: string
  actorUsername: string
  targetUsername?: string
  detail?: string
  ip?: string
  ok: boolean
}

export type LoginPageTheme = 'obsidian' | 'minimal-light' | 'auto'

export interface LoginPageConfig {
  brandName: string
  title: string
  subtitle: string
  heroKicker: string
  heroTitle: string
  heroDesc: string
  backgroundImageUrl: string
  submitLabel: string
  footerHint: string
  logoUrl: string
  theme: LoginPageTheme
  customCss: string
}

export interface AdminOverviewPayload {
  config: {
    enabled: boolean
    allowLaunchTokenBypass: boolean
    cookieMaxAgeDays: number
    allowAdminViewAllSessions: boolean
    tenantWorkspaceRoot: string
  }
  loginPage: LoginPageConfig
  usageTrend?: Array<{ date: string; requests: number; totalTokens: number }>
  auditLogs?: ClientAuditLogEntry[]
  users: ClientTenantUser[]
  tools: Array<{ name: string; description: string; category: string; highRisk: boolean }>
  models: Array<{ id: string; provider: string; model: string; label: string }>
  plugins: Array<{ id: string; name: string; enabled: boolean }>
  weknoraAvailable?: boolean
  knowledgeBases?: Array<{ id: string; name: string; description?: string; type?: string; knowledgeCount?: number }>
}

export interface AuthStatusPayload {
  enabled: boolean
  needsBootstrap: boolean
  authenticated: boolean
  user: ClientTenantUser | null
  mode?: 'web' | 'desktop'
  desktopUnsupported?: boolean
  reason?: string
}

export type FeedbackCategory = 'bug' | 'feature' | 'permission' | 'other'
export type FeedbackStatus = 'open' | 'replied' | 'closed'

export interface ClientFeedbackImage {
  id: string
  filename: string
  mimeType: string
  size: number
  url: string
}

export interface ClientFeedbackItem {
  id: string
  userId: string
  username: string
  displayName: string
  category: FeedbackCategory
  title: string
  content: string
  images: ClientFeedbackImage[]
  status: FeedbackStatus
  adminReply?: string
  adminReplyBy?: string
  adminReplyAt?: number
  closedBy?: string
  closedAt?: number
  createdAt: number
  updatedAt: number
}

const WEB_AUTH_BASE = '/plugins/dsh-multi-tenancy/auth'
const WEB_API_BASE = '/plugins/dsh-multi-tenancy/api'
const WEB_FEEDBACK_BASE = '/plugins/dsh-multi-tenancy/feedback'
const DESKTOP_AUTH_URL = 'api/dsh-multi-tenancy/auth'
const DESKTOP_ADMIN_URL = 'api/dsh-multi-tenancy/admin'
const TENANT_TOKEN_HEADER = 'x-dsh-tenant-token'
const DESKTOP_TOKEN_STORAGE_KEY = 'dsh-multi-tenancy:desktop-token'

export const AUTH_CHANGED_EVENT = 'dsh-multi-tenancy:auth-changed'

type TransportMode = 'web' | 'desktop'

function isNonHttpOrigin(): boolean {
  if (typeof window === 'undefined') return false
  const proto = window.location?.protocol
  return proto !== 'http:' && proto !== 'https:'
}

let resolvedTransport: TransportMode | null = isNonHttpOrigin() ? 'desktop' : null
let transportProbePromise: Promise<TransportMode> | null = null

export function isDesktopClientOrigin(): boolean {
  return isNonHttpOrigin()
}

export function isDesktopTransport(): boolean {
  return resolvedTransport === 'desktop'
}

export function notifyAuthChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AUTH_CHANGED_EVENT))
  }
}

function readStoredDesktopToken(): string | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage.getItem(DESKTOP_TOKEN_STORAGE_KEY) : null
  } catch {
    return null
  }
}

function saveStoredDesktopToken(token: string | undefined): void {
  try {
    if (typeof window === 'undefined') return
    if (token) window.localStorage.setItem(DESKTOP_TOKEN_STORAGE_KEY, token)
    else window.localStorage.removeItem(DESKTOP_TOKEN_STORAGE_KEY)
  } catch {
    // 忽略受限环境存储异常
  }
}

export function readInjectedUser(): ClientTenantUser | null {
  const raw = (globalThis as Record<string, unknown>).__DSH_TENANT_USER__
  if (raw && typeof raw === 'object' && 'id' in raw && 'username' in raw) {
    return raw as ClientTenantUser
  }
  return null
}

async function rawJsonRequest<T>(url: string, init?: RequestInit, includeDesktopToken = false): Promise<T> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    ...((init?.headers as Record<string, string> | undefined) ?? {}),
  }
  if (includeDesktopToken) {
    const token = readStoredDesktopToken()
    if (token) headers[TENANT_TOKEN_HEADER] = token
  }
  const res = await fetch(url, {
    credentials: 'same-origin',
    ...init,
    headers,
  })
  const contentType = res.headers.get('content-type') ?? ''
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new Error(`非 JSON 响应 (${res.status})`)
  }
  const data = (await res.json()) as { ok?: boolean; error?: string } & T
  if (!res.ok || data.ok === false) {
    throw new Error(data.error ?? `请求失败 (${res.status})`)
  }
  return data
}

async function resolveTransport(): Promise<TransportMode> {
  if (resolvedTransport) return resolvedTransport
  if (transportProbePromise) return transportProbePromise
  transportProbePromise = (async () => {
    try {
      await rawJsonRequest<AuthStatusPayload>(`${WEB_AUTH_BASE}/status`, { method: 'GET' }, false)
      resolvedTransport = 'web'
      return 'web'
    } catch {
      resolvedTransport = 'desktop'
      return 'desktop'
    } finally {
      transportProbePromise = null
    }
  })()
  return transportProbePromise
}

export async function fetchAuthStatus(): Promise<AuthStatusPayload> {
  const mode = await resolveTransport()
  if (mode === 'desktop') {
    try {
      const data = await rawJsonRequest<AuthStatusPayload>(`${DESKTOP_AUTH_URL}?action=status`, { method: 'GET' }, true)
      if (!data.authenticated) {
        saveStoredDesktopToken(undefined)
      }
      return data
    } catch {
      if (isNonHttpOrigin()) {
        return {
          enabled: false,
          needsBootstrap: false,
          authenticated: false,
          user: null,
          mode: 'desktop',
          desktopUnsupported: true,
        }
      }
      throw new Error('无法获取多租户服务状态')
    }
  }
  return rawJsonRequest<AuthStatusPayload>(`${WEB_AUTH_BASE}/status`, { method: 'GET' }, false)
}

export async function bootstrapAdmin(input: {
  username: string
  password: string
  displayName?: string
}): Promise<ClientTenantUser> {
  const mode = await resolveTransport()
  if (mode === 'desktop') {
    const data = await rawJsonRequest<{ user: ClientTenantUser; token?: string }>(
      DESKTOP_AUTH_URL,
      {
        method: 'POST',
        body: JSON.stringify({ action: 'bootstrap', ...input }),
      },
      true,
    )
    if (data.token) saveStoredDesktopToken(data.token)
    notifyAuthChanged()
    return data.user
  }
  const data = await rawJsonRequest<{ user: ClientTenantUser }>(
    `${WEB_AUTH_BASE}/bootstrap`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    false,
  )
  return data.user
}

export async function loginWithPassword(username: string, password: string): Promise<ClientTenantUser> {
  const mode = await resolveTransport()
  if (mode === 'desktop') {
    const data = await rawJsonRequest<{ user: ClientTenantUser; token?: string }>(
      DESKTOP_AUTH_URL,
      {
        method: 'POST',
        body: JSON.stringify({ action: 'login', username, password }),
      },
      true,
    )
    if (data.token) saveStoredDesktopToken(data.token)
    notifyAuthChanged()
    return data.user
  }
  const data = await rawJsonRequest<{ user: ClientTenantUser }>(
    `${WEB_AUTH_BASE}/login`,
    {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    },
    false,
  )
  return data.user
}

export async function fetchCurrentUser(): Promise<ClientTenantUser | null> {
  try {
    const mode = await resolveTransport()
    if (mode === 'desktop') {
      const data = await rawJsonRequest<{ user: ClientTenantUser }>(`${DESKTOP_AUTH_URL}?action=me`, { method: 'GET' }, true)
      return data.user
    }
    const data = await rawJsonRequest<{ user: ClientTenantUser }>(`${WEB_AUTH_BASE}/me`, { method: 'GET' }, false)
    return data.user
  } catch {
    return readInjectedUser()
  }
}

export async function logoutCurrentUser(): Promise<void> {
  const mode = await resolveTransport()
  if (mode === 'desktop') {
    try {
      await rawJsonRequest(
        DESKTOP_AUTH_URL,
        {
          method: 'POST',
          body: JSON.stringify({ action: 'logout' }),
        },
        true,
      )
    } finally {
      saveStoredDesktopToken(undefined)
      notifyAuthChanged()
    }
    return
  }
  await fetch(`${WEB_AUTH_BASE}/logout`, { method: 'POST', credentials: 'same-origin' })
  window.location.replace('/login')
}

export async function changeMyPassword(currentPassword: string, newPassword: string): Promise<void> {
  const mode = await resolveTransport()
  if (mode === 'desktop') {
    const data = await rawJsonRequest<{ token?: string }>(
      DESKTOP_AUTH_URL,
      {
        method: 'POST',
        body: JSON.stringify({ action: 'change-password', currentPassword, newPassword }),
      },
      true,
    )
    if (data.token) saveStoredDesktopToken(data.token)
    return
  }
  await rawJsonRequest(
    `${WEB_AUTH_BASE}/change-password`,
    {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    },
    false,
  )
}

export async function fetchAdminOverview(): Promise<AdminOverviewPayload> {
  const mode = await resolveTransport()
  if (mode === 'desktop') {
    return rawJsonRequest<AdminOverviewPayload>(`${DESKTOP_ADMIN_URL}?action=overview`, { method: 'GET' }, true)
  }
  return rawJsonRequest<AdminOverviewPayload>(`${WEB_API_BASE}/overview`, { method: 'GET' }, false)
}

export async function setMultiTenancyEnabled(enabled: boolean): Promise<{ enabled: boolean }> {
  const mode = await resolveTransport()
  if (mode === 'desktop') {
    const res = await rawJsonRequest<{ enabled: boolean }>(
      DESKTOP_ADMIN_URL,
      {
        method: 'POST',
        body: JSON.stringify({ action: 'set-config', enabled }),
      },
      true,
    )
    notifyAuthChanged()
    return res
  }
  return rawJsonRequest<{ enabled: boolean }>(
    `${WEB_API_BASE}/config`,
    {
      method: 'POST',
      body: JSON.stringify({ enabled }),
    },
    false,
  )
}

export async function saveLoginPageConfig(patch: Partial<LoginPageConfig>): Promise<LoginPageConfig> {
  const mode = await resolveTransport()
  if (mode === 'desktop') {
    const data = await rawJsonRequest<{ loginPage: LoginPageConfig }>(
      DESKTOP_ADMIN_URL,
      {
        method: 'POST',
        body: JSON.stringify({ action: 'set-login-page', loginPage: patch }),
      },
      true,
    )
    return data.loginPage
  }
  const data = await rawJsonRequest<{ loginPage: LoginPageConfig }>(
    `${WEB_API_BASE}/login-page`,
    {
      method: 'POST',
      body: JSON.stringify(patch),
    },
    false,
  )
  return data.loginPage
}

export async function createTenantUser(input: {
  username: string
  password: string
  displayName?: string
  role: 'admin' | 'user'
  allowShell: boolean
  allowedModels: string[]
  allowedPlugins: string[]
  allowedKnowledgeBases?: string[]
  weknoraAllowWrite?: boolean
  allowedTools: string[]
  deniedTools: string[]
  expiresAt?: number | null
  quota: { dailyRequests: number; dailyTokens: number; monthlyTokens: number }
}): Promise<ClientTenantUser> {
  const mode = await resolveTransport()
  if (mode === 'desktop') {
    const data = await rawJsonRequest<{ user: ClientTenantUser }>(
      DESKTOP_ADMIN_URL,
      {
        method: 'POST',
        body: JSON.stringify({ action: 'create-user', user: input }),
      },
      true,
    )
    return data.user
  }
  const data = await rawJsonRequest<{ user: ClientTenantUser }>(
    `${WEB_API_BASE}/users`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    false,
  )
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
    allowedKnowledgeBases: string[]
    weknoraAllowWrite: boolean
    allowedTools: string[]
    deniedTools: string[]
    expiresAt?: number | null
    quota: { dailyRequests: number; dailyTokens: number; monthlyTokens: number }
  }>,
): Promise<ClientTenantUser> {
  const mode = await resolveTransport()
  if (mode === 'desktop') {
    const data = await rawJsonRequest<{ user: ClientTenantUser }>(
      DESKTOP_ADMIN_URL,
      {
        method: 'POST',
        body: JSON.stringify({ action: 'update-user', userId, patch }),
      },
      true,
    )
    return data.user
  }
  const data = await rawJsonRequest<{ user: ClientTenantUser }>(
    `${WEB_API_BASE}/users/${encodeURIComponent(userId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    },
    false,
  )
  return data.user
}

export async function revokeTenantUser(userId: string): Promise<void> {
  const mode = await resolveTransport()
  if (mode === 'desktop') {
    await rawJsonRequest(
      DESKTOP_ADMIN_URL,
      {
        method: 'POST',
        body: JSON.stringify({ action: 'revoke-user', userId }),
      },
      true,
    )
    return
  }
  await rawJsonRequest(`${WEB_API_BASE}/users/${encodeURIComponent(userId)}/revoke`, { method: 'POST' }, false)
}

export async function deleteTenantUser(userId: string): Promise<void> {
  const mode = await resolveTransport()
  if (mode === 'desktop') {
    await rawJsonRequest(
      DESKTOP_ADMIN_URL,
      {
        method: 'POST',
        body: JSON.stringify({ action: 'delete-user', userId }),
      },
      true,
    )
    return
  }
  await rawJsonRequest(`${WEB_API_BASE}/users/${encodeURIComponent(userId)}`, { method: 'DELETE' }, false)
}

export async function fetchFeedbackList(): Promise<{ items: ClientFeedbackItem[]; openCount: number }> {
  const data = await rawJsonRequest<{ items: ClientFeedbackItem[]; openCount?: number }>(
    WEB_FEEDBACK_BASE,
    { method: 'GET' },
    false,
  )
  return { items: data.items ?? [], openCount: data.openCount ?? 0 }
}

export async function submitFeedback(input: {
  category: FeedbackCategory
  title: string
  content: string
  images: Array<{ dataUrl: string }>
}): Promise<ClientFeedbackItem> {
  const data = await rawJsonRequest<{ item: ClientFeedbackItem }>(
    WEB_FEEDBACK_BASE,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    false,
  )
  return data.item
}

export async function replyFeedback(id: string, reply: string): Promise<ClientFeedbackItem> {
  const data = await rawJsonRequest<{ item: ClientFeedbackItem }>(
    `${WEB_FEEDBACK_BASE}/${encodeURIComponent(id)}/reply`,
    {
      method: 'POST',
      body: JSON.stringify({ reply }),
    },
    false,
  )
  return data.item
}

export async function updateFeedbackStatus(id: string, status: FeedbackStatus): Promise<ClientFeedbackItem> {
  const data = await rawJsonRequest<{ item: ClientFeedbackItem }>(
    `${WEB_FEEDBACK_BASE}/${encodeURIComponent(id)}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    },
    false,
  )
  return data.item
}
