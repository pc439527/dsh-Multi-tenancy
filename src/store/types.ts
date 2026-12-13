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
  /** 页面标题与登录卡主标题 */
  title: string
  /** 副标题 */
  subtitle: string
  /** 登录按钮文案 */
  submitLabel: string
  /** 底部提示文案 */
  footerHint: string
  /** 自定义 Logo 图片地址（支持 https://、http://、/ 或 data:image/...） */
  logoUrl: string
  /** 预设主题 */
  theme: LoginPageTheme
  /** 自定义 CSS（注入在默认样式之后） */
  customCss: string
}

export const DEFAULT_LOGIN_PAGE_CONFIG: LoginPageConfig = {
  title: 'DeepSeek Harness',
  subtitle: '企业多租户统一工作台',
  submitLabel: '登录',
  footerHint: '如需开通账号、重置密码或调整模型/插件权限，请联系系统管理员。',
  logoUrl: '',
  theme: 'obsidian',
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

export function toPublicUser(user: TenantUser): TenantUserPublic {
  const { passwordHash: _passwordHash, ...rest } = user
  return rest
}
