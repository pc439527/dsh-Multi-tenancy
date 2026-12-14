import { randomBytes, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { hashPassword, verifyPassword } from './password.ts'
import {
  DEFAULT_LOGIN_PAGE_CONFIG,
  DEFAULT_USER_QUOTA,
  isUserExpired,
  type AuditAction,
  type AuditLogEntry,
  type LoginPageConfig,
  type LoginPageTheme,
  type TenantRole,
  type TenantStoreData,
  type TenantUser,
  type UsageBucket,
  type UsageTrendPoint,
  type UserQuota,
} from './types.ts'

export interface CreateUserInput {
  username: string
  password: string
  displayName?: string
  role?: TenantRole
  allowedModels?: string[]
  defaultModel?: string
  allowedPlugins?: string[]
  allowedKnowledgeBases?: string[]
  weknoraAllowWrite?: boolean
  allowedTools?: string[]
  deniedTools?: string[]
  allowShell?: boolean
  workspaceId?: string
  workspaceDir?: string
  expiresAt?: number | null
  quota?: Partial<UserQuota>
}

export interface UpdateUserInput {
  displayName?: string
  role?: TenantRole
  disabled?: boolean
  password?: string
  allowedModels?: string[]
  defaultModel?: string
  allowedPlugins?: string[]
  allowedKnowledgeBases?: string[]
  weknoraAllowWrite?: boolean
  allowedTools?: string[]
  deniedTools?: string[]
  allowShell?: boolean
  workspaceId?: string
  workspaceDir?: string
  expiresAt?: number | null
  quota?: Partial<UserQuota>
}

const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{2,48}$/

function todayKey(now = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function monthPrefix(now = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  return `${y}-${m}-`
}

function createEmptyStore(): TenantStoreData {
  return {
    version: 1,
    signingSecret: randomBytes(32).toString('base64url'),
    users: {},
    sessionOwners: {},
    workspaceOwners: {},
    dailyUsage: {},
    auditLogs: [],
  }
}

const MAX_AUDIT_LOGS = 500

export class TenantStore {
  private readonly filePath: string
  private data: TenantStoreData = createEmptyStore()
  private writeQueue: Promise<void> = Promise.resolve()
  private loaded = false

  constructor(filePath: string) {
    this.filePath = filePath
  }

  async load(): Promise<void> {
    try {
      const raw = await readFile(this.filePath, 'utf8')
      const parsed = JSON.parse(raw) as Partial<TenantStoreData>
      if (parsed && parsed.version === 1 && typeof parsed.signingSecret === 'string' && parsed.users) {
        const normalizedUsers: Record<string, TenantUser> = {}
        for (const [uid, rawUser] of Object.entries(parsed.users)) {
          if (!rawUser || typeof rawUser !== 'object') continue
          normalizedUsers[uid] = {
            ...rawUser,
            allowedKnowledgeBases: Array.isArray(rawUser.allowedKnowledgeBases)
              ? [...new Set(rawUser.allowedKnowledgeBases.map((s) => String(s ?? '').trim()).filter(Boolean))]
              : [],
            weknoraAllowWrite:
              typeof rawUser.weknoraAllowWrite === 'boolean'
                ? rawUser.weknoraAllowWrite
                : rawUser.role === 'admin',
          }
        }
        this.data = {
          version: 1,
          signingSecret: parsed.signingSecret,
          ...(typeof parsed.enabledOverride === 'boolean' ? { enabledOverride: parsed.enabledOverride } : {}),
          ...(parsed.loginPage && typeof parsed.loginPage === 'object' ? { loginPage: parsed.loginPage } : {}),
          users: normalizedUsers,
          sessionOwners: parsed.sessionOwners ?? {},
          workspaceOwners: parsed.workspaceOwners ?? {},
          dailyUsage: parsed.dailyUsage ?? {},
          auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs.slice(0, MAX_AUDIT_LOGS) : [],
        }
      } else {
        this.data = createEmptyStore()
        await this.persist()
      }
    } catch (error) {
      const code = (error as NodeJS.ErrnoException)?.code
      if (code === 'ENOENT') {
        this.data = createEmptyStore()
        await this.persist()
      } else {
        throw error
      }
    }
    this.loaded = true
  }

  get isLoaded(): boolean {
    return this.loaded
  }

  getSigningSecret(): Buffer {
    return Buffer.from(this.data.signingSecret, 'base64url')
  }

  getEnabledOverride(): boolean | undefined {
    return this.data.enabledOverride
  }

  async setEnabledOverride(enabled: boolean): Promise<void> {
    this.data.enabledOverride = enabled
    await this.persist()
  }

  getLoginPageConfig(): LoginPageConfig {
    const raw = this.data.loginPage
    const theme: LoginPageTheme =
      raw?.theme === 'obsidian' || raw?.theme === 'minimal-light' || raw?.theme === 'auto'
        ? raw.theme
        : DEFAULT_LOGIN_PAGE_CONFIG.theme
    return {
      brandName:
        typeof raw?.brandName === 'string' && raw.brandName.trim()
          ? raw.brandName.trim()
          : DEFAULT_LOGIN_PAGE_CONFIG.brandName,
      title: typeof raw?.title === 'string' && raw.title.trim() ? raw.title.trim() : DEFAULT_LOGIN_PAGE_CONFIG.title,
      subtitle:
        typeof raw?.subtitle === 'string' ? raw.subtitle.trim() : DEFAULT_LOGIN_PAGE_CONFIG.subtitle,
      heroKicker:
        typeof raw?.heroKicker === 'string' ? raw.heroKicker.trim() : DEFAULT_LOGIN_PAGE_CONFIG.heroKicker,
      heroTitle:
        typeof raw?.heroTitle === 'string' ? raw.heroTitle.trim() : DEFAULT_LOGIN_PAGE_CONFIG.heroTitle,
      heroDesc:
        typeof raw?.heroDesc === 'string' ? raw.heroDesc.trim() : DEFAULT_LOGIN_PAGE_CONFIG.heroDesc,
      backgroundImageUrl:
        typeof raw?.backgroundImageUrl === 'string'
          ? raw.backgroundImageUrl.trim()
          : DEFAULT_LOGIN_PAGE_CONFIG.backgroundImageUrl,
      submitLabel:
        typeof raw?.submitLabel === 'string' && raw.submitLabel.trim()
          ? raw.submitLabel.trim()
          : DEFAULT_LOGIN_PAGE_CONFIG.submitLabel,
      footerHint:
        typeof raw?.footerHint === 'string' ? raw.footerHint.trim() : DEFAULT_LOGIN_PAGE_CONFIG.footerHint,
      logoUrl: typeof raw?.logoUrl === 'string' ? raw.logoUrl.trim() : DEFAULT_LOGIN_PAGE_CONFIG.logoUrl,
      theme,
      customCss: typeof raw?.customCss === 'string' ? raw.customCss : DEFAULT_LOGIN_PAGE_CONFIG.customCss,
    }
  }

  async setLoginPageConfig(patch: Partial<LoginPageConfig>): Promise<LoginPageConfig> {
    const MAX_CSS_LEN = 64 * 1024
    const MAX_IMAGE_LEN = 256 * 1024
    const next: Partial<LoginPageConfig> = { ...(this.data.loginPage ?? {}) }

    if (patch.brandName !== undefined) {
      next.brandName = String(patch.brandName).trim().slice(0, 80)
    }
    if (patch.title !== undefined) {
      next.title = String(patch.title).trim().slice(0, 80)
    }
    if (patch.subtitle !== undefined) {
      next.subtitle = String(patch.subtitle).trim().slice(0, 160)
    }
    if (patch.heroKicker !== undefined) {
      next.heroKicker = String(patch.heroKicker).trim().slice(0, 80)
    }
    if (patch.heroTitle !== undefined) {
      next.heroTitle = String(patch.heroTitle).trim().slice(0, 120)
    }
    if (patch.heroDesc !== undefined) {
      next.heroDesc = String(patch.heroDesc).trim().slice(0, 240)
    }
    if (patch.submitLabel !== undefined) {
      next.submitLabel = String(patch.submitLabel).trim().slice(0, 40)
    }
    if (patch.footerHint !== undefined) {
      next.footerHint = String(patch.footerHint).trim().slice(0, 240)
    }
    if (patch.logoUrl !== undefined) {
      const trimmed = String(patch.logoUrl).trim()
      if (trimmed.length > MAX_IMAGE_LEN) {
        throw new Error('Logo 地址或内联数据过大（上限 256KB）')
      }
      if (
        trimmed &&
        !/^(https?:\/\/|\/|data:image\/(png|jpeg|jpg|webp|svg\+xml|gif);)/i.test(trimmed)
      ) {
        throw new Error('Logo 地址仅支持 http(s)://、站内路径 / 或 data:image/*')
      }
      next.logoUrl = trimmed
    }
    if (patch.backgroundImageUrl !== undefined) {
      const trimmed = String(patch.backgroundImageUrl).trim()
      if (trimmed.length > MAX_IMAGE_LEN) {
        throw new Error('背景图地址或内联数据过大（上限 256KB）')
      }
      if (
        trimmed &&
        !/^(https?:\/\/|\/|data:image\/(png|jpeg|jpg|webp|svg\+xml|gif);)/i.test(trimmed)
      ) {
        throw new Error('背景图地址仅支持 http(s)://、站内路径 / 或 data:image/*')
      }
      next.backgroundImageUrl = trimmed
    }
    if (patch.theme !== undefined) {
      if (patch.theme !== 'obsidian' && patch.theme !== 'minimal-light' && patch.theme !== 'auto') {
        throw new Error('不支持的主题类型')
      }
      next.theme = patch.theme
    }
    if (patch.customCss !== undefined) {
      const cssText = String(patch.customCss)
      if (Buffer.byteLength(cssText, 'utf8') > MAX_CSS_LEN) {
        throw new Error('自定义 CSS 过大（上限 64KB）')
      }
      next.customCss = cssText
    }

    this.data.loginPage = next
    await this.persist()
    return this.getLoginPageConfig()
  }

  hasAnyAdmin(): boolean {
    return Object.values(this.data.users).some((u) => u.role === 'admin' && !u.disabled)
  }

  hasAnyUser(): boolean {
    return Object.keys(this.data.users).length > 0
  }

  listUsers(): TenantUser[] {
    return Object.values(this.data.users).sort((a, b) => a.createdAt - b.createdAt)
  }

  getUserById(userId: string): TenantUser | undefined {
    return this.data.users[userId]
  }

  getUserByUsername(username: string): TenantUser | undefined {
    const normalized = username.trim().toLowerCase()
    return Object.values(this.data.users).find((u) => u.username.toLowerCase() === normalized)
  }

  authenticate(username: string, password: string): TenantUser | undefined {
    const user = this.getUserByUsername(username)
    if (!user || user.disabled || isUserExpired(user)) return undefined
    if (!verifyPassword(password, user.passwordHash)) return undefined
    return user
  }

  async createUser(input: CreateUserInput): Promise<TenantUser> {
    const username = input.username.trim()
    if (!USERNAME_PATTERN.test(username)) {
      throw new Error('用户名仅支持 2-48 位字母、数字、点、下划线或短横线')
    }
    if (this.getUserByUsername(username)) {
      throw new Error(`用户名 "${username}" 已存在`)
    }
    const role: TenantRole = input.role ?? 'user'
    const now = Date.now()
    const user: TenantUser = {
      id: randomUUID(),
      username,
      displayName: (input.displayName ?? '').trim() || username,
      passwordHash: hashPassword(input.password),
      role,
      disabled: false,
      tokenVersion: 1,
      allowedModels: [...(input.allowedModels ?? [])],
      ...(input.defaultModel ? { defaultModel: input.defaultModel } : {}),
      allowedPlugins: [...(input.allowedPlugins ?? [])],
      allowedKnowledgeBases: [
        ...new Set((input.allowedKnowledgeBases ?? []).map((s) => String(s ?? '').trim()).filter(Boolean)),
      ],
      weknoraAllowWrite:
        typeof input.weknoraAllowWrite === 'boolean' ? input.weknoraAllowWrite : role === 'admin',
      allowedTools: [...(input.allowedTools ?? [])],
      deniedTools: [...(input.deniedTools ?? [])],
      allowShell: input.allowShell ?? (role === 'admin'),
      ...(input.workspaceId ? { workspaceId: input.workspaceId } : {}),
      ...(input.workspaceDir ? { workspaceDir: input.workspaceDir } : {}),
      ...(typeof input.expiresAt === 'number' && Number.isFinite(input.expiresAt) && input.expiresAt > 0
        ? { expiresAt: Math.floor(input.expiresAt) }
        : {}),
      quota: {
        dailyRequests: input.quota?.dailyRequests ?? DEFAULT_USER_QUOTA.dailyRequests,
        dailyTokens: input.quota?.dailyTokens ?? DEFAULT_USER_QUOTA.dailyTokens,
        monthlyTokens: input.quota?.monthlyTokens ?? DEFAULT_USER_QUOTA.monthlyTokens,
      },
      createdAt: now,
      updatedAt: now,
    }
    this.data.users[user.id] = user
    if (user.workspaceId) {
      this.data.workspaceOwners[user.workspaceId] = user.id
    }
    await this.persist()
    return user
  }

  async updateUser(userId: string, patch: UpdateUserInput): Promise<TenantUser> {
    const existing = this.data.users[userId]
    if (!existing) throw new Error('用户不存在')

    // 防止禁用或降级最后一个活跃管理员
    const activeAdmins = Object.values(this.data.users).filter((u) => u.role === 'admin' && !u.disabled)
    const isLastActiveAdmin = activeAdmins.length === 1 && activeAdmins[0]?.id === userId
    if (isLastActiveAdmin && (patch.disabled === true || patch.role === 'user')) {
      throw new Error('无法禁用或降级最后一个管理员账号')
    }

    let bumpTokenVersion = false
    if (patch.password !== undefined && patch.password.length > 0) {
      existing.passwordHash = hashPassword(patch.password)
      bumpTokenVersion = true
    }
    if (patch.disabled !== undefined && patch.disabled !== existing.disabled) {
      existing.disabled = patch.disabled
      if (patch.disabled) bumpTokenVersion = true
    }
    if (patch.displayName !== undefined) {
      existing.displayName = patch.displayName.trim() || existing.username
    }
    if (patch.role !== undefined) existing.role = patch.role
    if (patch.allowedModels !== undefined) existing.allowedModels = [...patch.allowedModels]
    if (patch.defaultModel !== undefined) {
      existing.defaultModel = patch.defaultModel || undefined
    }
    if (patch.allowedPlugins !== undefined) existing.allowedPlugins = [...patch.allowedPlugins]
    if (patch.allowedKnowledgeBases !== undefined) {
      existing.allowedKnowledgeBases = [
        ...new Set(patch.allowedKnowledgeBases.map((s) => String(s ?? '').trim()).filter(Boolean)),
      ]
    }
    if (patch.weknoraAllowWrite !== undefined) {
      existing.weknoraAllowWrite = Boolean(patch.weknoraAllowWrite)
    }
    if (patch.allowedTools !== undefined) existing.allowedTools = [...patch.allowedTools]
    if (patch.deniedTools !== undefined) existing.deniedTools = [...patch.deniedTools]
    if (patch.allowShell !== undefined) existing.allowShell = patch.allowShell
    if (patch.workspaceId !== undefined) {
      existing.workspaceId = patch.workspaceId || undefined
      if (existing.workspaceId) {
        this.data.workspaceOwners[existing.workspaceId] = userId
      }
    }
    if (patch.workspaceDir !== undefined) {
      existing.workspaceDir = patch.workspaceDir || undefined
    }
    if (patch.expiresAt !== undefined) {
      if (patch.expiresAt === null || patch.expiresAt <= 0 || !Number.isFinite(patch.expiresAt)) {
        delete existing.expiresAt
      } else {
        existing.expiresAt = Math.floor(patch.expiresAt)
        if (isUserExpired(existing)) {
          bumpTokenVersion = true
        }
      }
    }
    if (patch.quota !== undefined) {
      existing.quota = {
        dailyRequests: patch.quota.dailyRequests ?? existing.quota.dailyRequests,
        dailyTokens: patch.quota.dailyTokens ?? existing.quota.dailyTokens,
        monthlyTokens: patch.quota.monthlyTokens ?? existing.quota.monthlyTokens,
      }
    }
    if (bumpTokenVersion) {
      existing.tokenVersion += 1
    }
    existing.updatedAt = Date.now()
    await this.persist()
    return existing
  }

  async revokeUserSessions(userId: string): Promise<TenantUser> {
    const existing = this.data.users[userId]
    if (!existing) throw new Error('用户不存在')
    existing.tokenVersion += 1
    existing.updatedAt = Date.now()
    await this.persist()
    return existing
  }

  async deleteUser(userId: string): Promise<void> {
    const existing = this.data.users[userId]
    if (!existing) throw new Error('用户不存在')
    const activeAdmins = Object.values(this.data.users).filter((u) => u.role === 'admin' && !u.disabled)
    if (activeAdmins.length === 1 && activeAdmins[0]?.id === userId) {
      throw new Error('无法删除最后一个管理员账号')
    }
    delete this.data.users[userId]
    await this.persist()
  }

  // ---- Session & Workspace Ownership ----

  getSessionOwner(sessionId: string): string | undefined {
    return this.data.sessionOwners[sessionId]
  }

  async bindSessionOwner(sessionId: string, userId: string): Promise<void> {
    if (this.data.sessionOwners[sessionId] === userId) return
    this.data.sessionOwners[sessionId] = userId
    await this.persist()
  }

  async unbindSessionOwner(sessionId: string): Promise<void> {
    if (!(sessionId in this.data.sessionOwners)) return
    delete this.data.sessionOwners[sessionId]
    await this.persist()
  }

  listSessionIdsForUser(userId: string): string[] {
    const ids: string[] = []
    for (const [sessionId, ownerId] of Object.entries(this.data.sessionOwners)) {
      if (ownerId === userId) ids.push(sessionId)
    }
    return ids
  }

  getWorkspaceOwner(workspaceId: string): string | undefined {
    return this.data.workspaceOwners[workspaceId]
  }

  async bindWorkspaceOwner(workspaceId: string, userId: string): Promise<void> {
    if (this.data.workspaceOwners[workspaceId] === userId) return
    this.data.workspaceOwners[workspaceId] = userId
    await this.persist()
  }

  listWorkspaceIdsForUser(userId: string): string[] {
    const ids = new Set<string>()
    const user = this.data.users[userId]
    if (user?.workspaceId) ids.add(user.workspaceId)
    for (const [workspaceId, ownerId] of Object.entries(this.data.workspaceOwners)) {
      if (ownerId === userId) ids.add(workspaceId)
    }
    return [...ids]
  }

  // ---- Usage & Quota ----

  getUsageSummary(userId: string, now = new Date()): { daily: UsageBucket; monthlyTokens: number } {
    const userDaily = this.data.dailyUsage[userId] ?? {}
    const today = todayKey(now)
    const daily = userDaily[today] ?? { requests: 0, inputTokens: 0, outputTokens: 0, totalTokens: 0 }
    const prefix = monthPrefix(now)
    let monthlyTokens = 0
    for (const [day, bucket] of Object.entries(userDaily)) {
      if (day.startsWith(prefix)) {
        monthlyTokens += bucket.totalTokens
      }
    }
    return { daily, monthlyTokens }
  }

  async recordUsage(userId: string, inputTokens: number, outputTokens: number, now = new Date()): Promise<void> {
    const day = todayKey(now)
    const userDaily = (this.data.dailyUsage[userId] ??= {})
    const bucket = (userDaily[day] ??= {
      requests: 0,
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
    })
    const safeIn = Math.max(0, Math.floor(inputTokens))
    const safeOut = Math.max(0, Math.floor(outputTokens))
    bucket.requests += 1
    bucket.inputTokens += safeIn
    bucket.outputTokens += safeOut
    bucket.totalTokens += safeIn + safeOut
    await this.persist()
  }

  getUsageTrend(days = 14, userId?: string, now = new Date()): UsageTrendPoint[] {
    const safeDays = Math.max(1, Math.min(30, Math.floor(days)))
    const keys: string[] = []
    for (let i = safeDays - 1; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)
      keys.push(todayKey(d))
    }
    if (userId) {
      const userDaily = this.data.dailyUsage[userId] ?? {}
      return keys.map((date) => {
        const b = userDaily[date]
        return { date, requests: b?.requests ?? 0, totalTokens: b?.totalTokens ?? 0 }
      })
    }
    return keys.map((date) => {
      let requests = 0
      let totalTokens = 0
      for (const userDaily of Object.values(this.data.dailyUsage)) {
        const b = userDaily[date]
        if (b) {
          requests += b.requests
          totalTokens += b.totalTokens
        }
      }
      return { date, requests, totalTokens }
    })
  }

  // ---- Audit Logs ----

  listAuditLogs(limit = 200): AuditLogEntry[] {
    const list = this.data.auditLogs ?? []
    return list.slice(0, Math.max(1, Math.min(MAX_AUDIT_LOGS, limit)))
  }

  async appendAuditLog(entry: {
    action: AuditAction
    actorUsername: string
    targetUsername?: string
    detail?: string
    ip?: string
    ok: boolean
  }): Promise<AuditLogEntry> {
    const record: AuditLogEntry = {
      id: randomUUID(),
      timestamp: Date.now(),
      action: entry.action,
      actorUsername: entry.actorUsername || 'anonymous',
      ...(entry.targetUsername ? { targetUsername: entry.targetUsername } : {}),
      ...(entry.detail ? { detail: entry.detail } : {}),
      ...(entry.ip ? { ip: entry.ip } : {}),
      ok: entry.ok,
    }
    const list = (this.data.auditLogs ??= [])
    list.unshift(record)
    if (list.length > MAX_AUDIT_LOGS) {
      list.length = MAX_AUDIT_LOGS
    }
    await this.persist()
    return record
  }

  /** 确保从插件配置中初始化首个管理员（幂等，仅在尚无任何管理员时触发） */
  async ensureBootstrapAdmin(username: string, password: string): Promise<TenantUser | undefined> {
    if (this.hasAnyAdmin()) return undefined
    const cleanUser = username.trim()
    if (!cleanUser || !password) return undefined
    return this.createUser({
      username: cleanUser,
      password,
      displayName: '系统管理员',
      role: 'admin',
      allowShell: true,
    })
  }

  private persist(): Promise<void> {
    const task = this.writeQueue.then(async () => {
      await mkdir(dirname(this.filePath), { recursive: true })
      const tempPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`
      await writeFile(tempPath, JSON.stringify(this.data, null, 2), 'utf8')
      await rename(tempPath, this.filePath)
    })
    this.writeQueue = task.catch(() => {})
    return task
  }
}
