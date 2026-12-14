export type TenantRole = 'admin' | 'user'

export interface UserQuota {
  /** 每日最大请求次数；0 表示不限制 */
  dailyRequests: number
  /** 每日最大 Token 消耗（input + output）；0 表示不限制 */
  dailyTokens: number
  /** 每月最大 Token 消耗（input + output）；0 表示不限制 */
  monthlyTokens: number
}

export interface TenantUser {
  id: string
  username: string
  displayName: string
  passwordHash: string
  role: TenantRole
  disabled: boolean
  /** 每次改密或管理员强制下线时递增，立即吊销旧 Cookie 与活跃 WS 连接 */
  tokenVersion: number
  /** 允许使用的模型 ID 列表（格式 `provider/model` 或 `model`）；空数组表示允许全部已配置模型 */
  allowedModels: string[]
  /** 默认推荐模型（可选） */
  defaultModel?: string
  /** 允许使用的插件/工具分组 ID 列表；null 表示继承默认策略 */
  allowedPlugins: string[]
  /** 允许访问的 WeKnora 知识库空间 ID 白名单（仅普通子用户生效；空数组表示默认无权访问任何知识库） */
  allowedKnowledgeBases?: string[]
  /** 是否允许在已授权的 WeKnora 知识库中执行写入/上传/删除操作（需同时开启 WeKnora 插件全局写入） */
  weknoraAllowWrite?: boolean
  /** 允许调用的工具白名单（为空时按 allowShell + deniedTools 决定） */
  allowedTools: string[]
  /** 显式禁止的工具黑名单 */
  deniedTools: string[]
  /** 是否允许使用高危本地 Shell 工具（bash/pwsh/terminal）；普通用户默认 false */
  allowShell: boolean
  /** 绑定的专属工作区 ID 与目录 */
  workspaceId?: string
  workspaceDir?: string
  /** 可选账号过期时间戳（毫秒）；未设置表示永久有效 */
  expiresAt?: number
  quota: UserQuota
  createdAt: number
  updatedAt: number
}

export type TenantUserPublic = Omit<TenantUser, 'passwordHash'>

export interface UsageBucket {
  requests: number
  inputTokens: number
  outputTokens: number
  totalTokens: number
}

export interface UsageTrendPoint {
  /** YYYY-MM-DD */
  date: string
  requests: number
  totalTokens: number
}

export type AuditAction =
  | 'bootstrap'
  | 'login_success'
  | 'login_failed'
  | 'logout'
  | 'change_password'
  | 'user_created'
  | 'user_updated'
  | 'user_deleted'
  | 'user_revoked'
  | 'config_changed'
  | 'login_page_updated'

export interface AuditLogEntry {
  id: string
  timestamp: number
  action: AuditAction
  actorUsername: string
  targetUsername?: string
  detail?: string
  ip?: string
  ok: boolean
}

export type LoginPageTheme = 'obsidian' | 'minimal-light' | 'auto'

export interface LoginPageConfig {
  /** 左上角品牌名称（如 LEOCH CRM） */
  brandName: string
  /** 右侧登录区主标题（如 CRM / 工作台名称） */
  title: string
  /** 右侧登录区副标题 */
  subtitle: string
  /** 左侧视觉区英文眉标 */
  heroKicker: string
  /** 左侧视觉区大标题（支持换行） */
  heroTitle: string
  /** 左侧视觉区描述文案 */
  heroDesc: string
  /** 左侧视觉区自定义背景图地址（可选，支持 https://、http://、/ 或 data:image/...） */
  backgroundImageUrl: string
  /** 登录按钮文案 */
  submitLabel: string
  /** 底部提示或版权文案 */
  footerHint: string
  /** 自定义 Logo 图片地址（支持 https://、http://、/ 或 data:image/...） */
  logoUrl: string
  /** 预设主题 */
  theme: LoginPageTheme
  /** 自定义 CSS（注入在默认样式之后） */
  customCss: string
}

export const DEFAULT_LOGIN_PAGE_CONFIG: LoginPageConfig = {
  brandName: 'DeepSeek Harness',
  title: '工作台',
  subtitle: '登录账户以继续访问业务工作台',
  heroKicker: 'ENTERPRISE AI WORKSPACE',
  heroTitle: '让每一次智能协作\n更清晰、更高效',
  heroDesc: '统一模型接入、知识库权限与团队工作区，让业务决策建立在安全、可控的数据之上。',
  backgroundImageUrl: '',
  submitLabel: '登录',
  footerHint: '如需开通账号、重置密码或调整权限，请联系系统管理员。',
  logoUrl: '',
  theme: 'minimal-light',
  customCss: '',
}

export interface TenantStoreData {
  version: 1
  /** Base64url 编码的 32 字节 HMAC-SHA256 签名密钥 */
  signingSecret: string
  /** 管理员在 Web 控制台手动切换的运行时启用状态覆盖（优先于配置文件） */
  enabledOverride?: boolean
  /** 自定义登录页外观与 CSS 配置 */
  loginPage?: Partial<LoginPageConfig>
  users: Record<string, TenantUser>
  /** sessionId -> userId */
  sessionOwners: Record<string, string>
  /** workspaceId -> userId */
  workspaceOwners: Record<string, string>
  /** userId -> YYYY-MM-DD -> UsageBucket */
  dailyUsage: Record<string, Record<string, UsageBucket>>
  /** 安全审计日志（按时间倒序保留最近 500 条） */
  auditLogs?: AuditLogEntry[]
}

export interface TenantPrincipal {
  readonly kind: 'tenant-user'
  readonly userId: string
  readonly username: string
  readonly role: TenantRole
}

export const DEFAULT_USER_QUOTA: UserQuota = {
  dailyRequests: 0,
  dailyTokens: 0,
  monthlyTokens: 0,
}

export const SHELL_TOOL_NAMES = new Set<string>([
  'bash',
  'bash_persistent',
  'pwsh',
  'pwsh_persistent',
  'terminal',
  'run_command',
  'shell',
])

export function isUserExpired(user: { expiresAt?: number }, now = Date.now()): boolean {
  return typeof user.expiresAt === 'number' && Number.isFinite(user.expiresAt) && user.expiresAt > 0 && now >= user.expiresAt
}

export interface KnowledgeBaseCatalogItem {
  id: string
  name: string
  description?: string
  type?: string
  knowledgeCount?: number
}

export interface MultiTenancyKnowledgePolicy {
  /** 是否处于多租户生效管控状态；false 表示未启用多租户，完全不限制 */
  readonly active: boolean
  readonly authenticated: boolean
  readonly userId: string
  readonly username: string
  readonly role: TenantRole | 'none'
  readonly isAdmin: boolean
  /** 是否允许使用 WeKnora 插件 */
  readonly pluginAllowed: boolean
  /** null 表示不限制（未启用多租户或管理员）；string[] 表示严格白名单（空数组 = 不允许任何库） */
  readonly allowedKnowledgeBases: readonly string[] | null
  /** 是否允许执行写入/上传/删除操作（管理员默认 true；普通子用户由 weknoraAllowWrite 决定） */
  readonly allowWrite: boolean
}

export interface MultiTenancyBridge {
  isEnabled(): boolean
  resolveUserFromRequest(request: Request): TenantUser | undefined
  resolveUserForSession(sessionId: string): TenantUser | undefined
  getKnowledgePolicyForUser(user: TenantUser | undefined): MultiTenancyKnowledgePolicy
  getKnowledgePolicyForRequest(request: Request): MultiTenancyKnowledgePolicy
  getKnowledgePolicyForSession(sessionId: string): MultiTenancyKnowledgePolicy
}

export interface WeKnoraCatalogBridge {
  listKnowledgeBases(signal?: AbortSignal): Promise<KnowledgeBaseCatalogItem[]>
}

export const PLUGIN_BRIDGE_SYMBOL = Symbol.for('dsh.plugin.bridge.v1')

export function toPublicUser(user: TenantUser): TenantUserPublic {
  const { passwordHash: _passwordHash, ...rest } = user
  return rest
}
