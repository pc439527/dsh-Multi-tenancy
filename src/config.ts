import z from '@deepseek-ai/schemastery'

export interface MultiTenancyConfig {
  enabled: boolean
  allowLaunchTokenBypass: boolean
  cookieMaxAgeDays: number
  allowAdminViewAllSessions: boolean
  initialAdminUsername: string
  initialAdminPassword: string
  tenantWorkspaceRoot: string
}

export const Config = z.object({
  enabled: z.boolean().default(true).description('启用多租户账号密码登录与权限管控'),
  allowLaunchTokenBypass: z
    .boolean()
    .default(false)
    .description('是否保留 DSH 原生 launchToken 免密直连（生产推广建议关闭）'),
  cookieMaxAgeDays: z
    .natural()
    .min(1)
    .max(365)
    .default(7)
    .description('登录态 Cookie 有效天数'),
  allowAdminViewAllSessions: z
    .boolean()
    .default(false)
    .description('管理员是否在侧边栏直接查看所有子用户会话（默认关闭，仅看自己的会话）'),
  initialAdminUsername: z
    .string()
    .default('')
    .description('首次初始化管理员用户名（留空则可在首次访问 /login 时通过向导初始化）'),
  initialAdminPassword: z
    .string()
    .role('secret')
    .default('')
    .description('首次初始化管理员密码（仅在尚无管理员时生效，落盘后仅保存 scrypt 哈希）'),
  tenantWorkspaceRoot: z
    .string()
    .default('')
    .description('子用户隔离工作区根目录（留空则默认使用 DSH Home 下的 tenants 目录）'),
})

export function resolveConfig(raw?: Partial<MultiTenancyConfig>): MultiTenancyConfig {
  return {
    enabled: raw?.enabled ?? true,
    allowLaunchTokenBypass: raw?.allowLaunchTokenBypass ?? false,
    cookieMaxAgeDays: Math.max(1, Math.min(365, Math.floor(raw?.cookieMaxAgeDays ?? 7))),
    allowAdminViewAllSessions: raw?.allowAdminViewAllSessions ?? false,
    initialAdminUsername: (raw?.initialAdminUsername ?? '').trim(),
    initialAdminPassword: raw?.initialAdminPassword ?? '',
    tenantWorkspaceRoot: (raw?.tenantWorkspaceRoot ?? '').trim(),
  }
}
