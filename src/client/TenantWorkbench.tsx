import { useCallback, useEffect, useMemo, useState } from 'react'
import { DEFAULT_LOGIN_PAGE_CONFIG } from '../store/types.ts'
import {
  AUTH_CHANGED_EVENT,
  bootstrapAdmin,
  createTenantUser,
  deleteTenantUser,
  fetchAdminOverview,
  fetchAuthStatus,
  fetchFeedbackList,
  isDesktopTransport,
  loginWithPassword,
  revokeTenantUser,
  setMultiTenancyEnabled,
  updateTenantUser,
  type AdminOverviewPayload,
  type AuthStatusPayload,
  type ClientTenantUser,
} from './api.ts'
import { AuditLogsTab } from './AuditLogsTab.tsx'
import { DesktopUnsupportedNotice } from './DesktopUnsupportedNotice.tsx'
import { AdminFeedbackTab, SubUserFeedbackTab } from './FeedbackTab.tsx'
import { LoginPageSettingsTab } from './LoginPageSettingsTab.tsx'
import styles from './styles.module.css'
import { UsageTrendChart } from './UsageTrendChart.tsx'
import { AccountSettingsCard } from './UserBadge.tsx'

type WorkbenchTab = 'users' | 'permissions' | 'quotas' | 'plugins' | 'login-page' | 'feedback' | 'audit'

interface RowMenuState {
  user: ClientTenantUser
  top: number
  right: number
}

interface PermissionTemplate {
  id: string
  label: string
  role: 'admin' | 'user'
  allowShell: boolean
  denyHighRisk: boolean
  dailyRequests: number
  dailyTokens: number
  monthlyTokens: number
  expireDays?: number
}

const PERMISSION_TEMPLATES: PermissionTemplate[] = [
  {
    id: 'readonly-qa',
    label: '仅问答（安全只读）',
    role: 'user',
    allowShell: false,
    denyHighRisk: true,
    dailyRequests: 200,
    dailyTokens: 500_000,
    monthlyTokens: 5_000_000,
  },
  {
    id: 'dev-member',
    label: '研发成员（含 Shell）',
    role: 'user',
    allowShell: true,
    denyHighRisk: false,
    dailyRequests: 0,
    dailyTokens: 0,
    monthlyTokens: 0,
  },
  {
    id: 'temp-trial',
    label: '临时试用（7 天）',
    role: 'user',
    allowShell: false,
    denyHighRisk: true,
    dailyRequests: 50,
    dailyTokens: 200_000,
    monthlyTokens: 1_000_000,
    expireDays: 7,
  },
  {
    id: 'sys-admin',
    label: '系统管理员',
    role: 'admin',
    allowShell: true,
    denyHighRisk: false,
    dailyRequests: 0,
    dailyTokens: 0,
    monthlyTokens: 0,
  },
]

function formatNumber(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0'
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`
  return String(n)
}

function usageRatio(used: number, limit: number): number {
  if (!limit || limit <= 0) return 0
  return Math.min(100, Math.round((used / limit) * 100))
}

function progressClass(pct: number): string {
  const base = styles.wbProgressFill ?? ''
  if (pct >= 90) return `${base} ${styles.wbProgressDanger ?? ''}`.trim()
  if (pct >= 70) return `${base} ${styles.wbProgressWarn ?? ''}`.trim()
  return base
}

function parseListInput(raw: string): string[] {
  return raw
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

/** 保留路径尾部关键目录（如 .../tenants/alice），避免公共前缀占满列宽 */
function formatTailPath(raw?: string): string {
  if (!raw) return '默认隔离目录'
  const normalized = raw.replaceAll('\\', '/')
  const parts = normalized.split('/').filter(Boolean)
  if (parts.length <= 2) return normalized
  return `…/${parts.slice(-2).join('/')}`
}

function toDateInputValue(ts?: number): string {
  if (!ts || !Number.isFinite(ts) || ts <= 0) return ''
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function fromDateInputValue(val: string): number | null {
  const trimmed = val.trim()
  if (!trimmed) return null
  const [y, m, d] = trimmed.split('-').map(Number)
  if (!y || !m || !d) return null
  return new Date(y, m - 1, d, 23, 59, 59, 999).getTime()
}

function daysFromNowDateInput(days: number): string {
  return toDateInputValue(Date.now() + days * 24 * 60 * 60 * 1000)
}

function getExpiryMeta(expiresAt?: number): { label: string; kind: 'none' | 'expired' | 'warn' | 'ok' } {
  if (!expiresAt || !Number.isFinite(expiresAt) || expiresAt <= 0) {
    return { label: '永久', kind: 'none' }
  }
  const diffMs = expiresAt - Date.now()
  if (diffMs <= 0) {
    return { label: '已过期', kind: 'expired' }
  }
  const days = Math.ceil(diffMs / (24 * 60 * 60 * 1000))
  if (days <= 7) {
    return { label: `剩 ${days} 天`, kind: 'warn' }
  }
  return { label: `${toDateInputValue(expiresAt)} 止`, kind: 'ok' }
}

export function TenantWorkbench() {
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('users')
  const [subUserTab, setSubUserTab] = useState<'quota' | 'feedback'>('quota')
  const [openFeedbackCount, setOpenFeedbackCount] = useState(0)
  const [authStatus, setAuthStatus] = useState<AuthStatusPayload | null>(null)
  const [overview, setOverview] = useState<AdminOverviewPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // 初始化 / 登录表单
  const [initUsername, setInitUsername] = useState('admin')
  const [initDisplayName, setInitDisplayName] = useState('系统管理员')
  const [initPassword, setInitPassword] = useState('')
  const [initConfirm, setInitConfirm] = useState('')

  // 用户列表筛选与固定定位的行内更多菜单
  const [searchQuery, setSearchQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'user'>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'disabled' | 'expired'>('all')
  const [rowMenu, setRowMenu] = useState<RowMenuState | null>(null)

  // 工具与模型筛选
  const [toolSearch, setToolSearch] = useState('')
  const [modelSearch, setModelSearch] = useState('')
  const [modelProviderFilter, setModelProviderFilter] = useState<string>('all')

  // 新增用户弹窗
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [newUsername, setNewUsername] = useState('')
  const [newDisplayName, setNewDisplayName] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newRole, setNewRole] = useState<'user' | 'admin'>('user')
  const [newAllowShell, setNewAllowShell] = useState(false)
  const [newDeniedTools, setNewDeniedTools] = useState<string[]>([])
  const [newDailyReq, setNewDailyReq] = useState('0')
  const [newDailyTok, setNewDailyTok] = useState('0')
  const [newMonthlyTok, setNewMonthlyTok] = useState('0')
  const [newExpiresDate, setNewExpiresDate] = useState('')

  // 重置密码弹窗
  const [resetPwdUser, setResetPwdUser] = useState<ClientTenantUser | null>(null)
  const [resetPwdValue, setResetPwdValue] = useState('')

  // 左右分栏选中用户
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null)
  const [pickerSearch, setPickerSearch] = useState('')

  // 选中用户的草稿编辑态
  const [draftRole, setDraftRole] = useState<'admin' | 'user'>('user')
  const [draftAllowShell, setDraftAllowShell] = useState(false)
  const [draftExpiresDate, setDraftExpiresDate] = useState('')
  const [draftDeniedTools, setDraftDeniedTools] = useState<string[]>([])
  const [draftAllowedToolsText, setDraftAllowedToolsText] = useState('')
  const [draftModels, setDraftModels] = useState<string[]>([])
  const [draftDailyReq, setDraftDailyReq] = useState('0')
  const [draftDailyTok, setDraftDailyTok] = useState('0')
  const [draftMonthlyTok, setDraftMonthlyTok] = useState('0')
  const [draftPlugins, setDraftPlugins] = useState<string[]>([])
  const [draftCustomPluginsText, setDraftCustomPluginsText] = useState('')
  const [draftKnowledgeBases, setDraftKnowledgeBases] = useState<string[]>([])
  const [draftWeknoraAllowWrite, setDraftWeknoraAllowWrite] = useState(false)
  const [kbSearch, setKbSearch] = useState('')

  const syncDraftFromUser = useCallback(
    (u: ClientTenantUser | undefined, installedPluginIds: Set<string>) => {
      if (!u) return
      setDraftRole(u.role)
      setDraftAllowShell(u.allowShell)
      setDraftExpiresDate(toDateInputValue(u.expiresAt))
      setDraftDeniedTools([...u.deniedTools])
      setDraftAllowedToolsText(u.allowedTools.join('\n'))
      setDraftModels([...u.allowedModels])
      setDraftDailyReq(String(u.quota.dailyRequests))
      setDraftDailyTok(String(u.quota.dailyTokens))
      setDraftMonthlyTok(String(u.quota.monthlyTokens))
      const known = u.allowedPlugins.filter((p) => installedPluginIds.has(p))
      const custom = u.allowedPlugins.filter((p) => !installedPluginIds.has(p))
      setDraftPlugins(known)
      setDraftCustomPluginsText(custom.join('\n'))
      setDraftKnowledgeBases([...(u.allowedKnowledgeBases ?? [])])
      setDraftWeknoraAllowWrite(typeof u.weknoraAllowWrite === 'boolean' ? u.weknoraAllowWrite : u.role === 'admin')
    },
    [],
  )

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const status = await fetchAuthStatus()
      setAuthStatus(status)
      if (status.authenticated && status.user?.role === 'admin') {
        const data = await fetchAdminOverview()
        setOverview(data)
        void fetchFeedbackList()
          .then((res) => setOpenFeedbackCount(res.openCount))
          .catch(() => {})
        const installedSet = new Set(data.plugins.map((p) => p.id))
        setSelectedUserId((prev) => {
          const exists = prev && data.users.some((u) => u.id === prev)
          const nextId = exists
            ? prev
            : (data.users.find((u) => u.role === 'user')?.id ?? data.users[0]?.id ?? null)
          const target = data.users.find((u) => u.id === nextId)
          syncDraftFromUser(target, installedSet)
          return nextId
        })
      } else {
        setOverview(null)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载多租户数据失败')
    } finally {
      setLoading(false)
    }
  }, [syncDraftFromUser])

  useEffect(() => {
    void load()
    const onAuthChanged = () => {
      void load()
    }
    window.addEventListener(AUTH_CHANGED_EVENT, onAuthChanged)
    return () => {
      window.removeEventListener(AUTH_CHANGED_EVENT, onAuthChanged)
    }
  }, [load])

  // 点击空白处、滚动或缩放窗口时关闭固定定位的行内菜单
  useEffect(() => {
    if (!rowMenu) return
    const close = () => setRowMenu(null)
    window.addEventListener('click', close)
    window.addEventListener('resize', close)
    window.addEventListener('scroll', close, true)
    return () => {
      window.removeEventListener('click', close)
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', close, true)
    }
  }, [rowMenu])

  const installedPluginIds = useMemo(
    () => new Set((overview?.plugins ?? []).map((p) => p.id)),
    [overview?.plugins],
  )

  const highRiskToolNames = useMemo(
    () => (overview?.tools ?? []).filter((t) => t.highRisk).map((t) => t.name),
    [overview?.tools],
  )

  const selectedUser = useMemo(
    () => overview?.users.find((u) => u.id === selectedUserId) ?? null,
    [overview?.users, selectedUserId],
  )

  const selectUser = (u: ClientTenantUser) => {
    setSelectedUserId(u.id)
    syncDraftFromUser(u, installedPluginIds)
    setNotice(null)
    setError(null)
  }

  const jumpToUserTab = (u: ClientTenantUser, tab: WorkbenchTab) => {
    selectUser(u)
    setActiveTab(tab)
  }

  const openRowDropdown = (e: React.MouseEvent<HTMLButtonElement>, user: ClientTenantUser) => {
    e.stopPropagation()
    if (rowMenu?.user.id === user.id) {
      setRowMenu(null)
      return
    }
    const rect = e.currentTarget.getBoundingClientRect()
    const menuHeight = 166
    const openUp = rect.bottom + menuHeight + 12 > window.innerHeight
    const top = openUp ? Math.max(8, rect.top - menuHeight - 4) : rect.bottom + 4
    const right = Math.max(8, window.innerWidth - rect.right)
    setRowMenu({ user, top, right })
  }

  const handleCopyPath = async (path?: string) => {
    if (!path) return
    try {
      await navigator.clipboard.writeText(path)
      setError(null)
      setNotice(`已复制工作区路径：${path}`)
    } catch {
      setNotice(`工作区路径：${path}`)
    }
  }

  const applyTemplateToCreate = (tpl: PermissionTemplate) => {
    setNewRole(tpl.role)
    setNewAllowShell(tpl.allowShell)
    setNewDeniedTools(tpl.denyHighRisk ? [...highRiskToolNames] : [])
    setNewDailyReq(String(tpl.dailyRequests))
    setNewDailyTok(String(tpl.dailyTokens))
    setNewMonthlyTok(String(tpl.monthlyTokens))
    setNewExpiresDate(tpl.expireDays ? daysFromNowDateInput(tpl.expireDays) : '')
  }

  const applyTemplateToDraft = (tpl: PermissionTemplate) => {
    setDraftRole(tpl.role)
    setDraftAllowShell(tpl.allowShell)
    setDraftDeniedTools(tpl.denyHighRisk ? [...highRiskToolNames] : [])
    setDraftDailyReq(String(tpl.dailyRequests))
    setDraftDailyTok(String(tpl.dailyTokens))
    setDraftMonthlyTok(String(tpl.monthlyTokens))
    setDraftExpiresDate(tpl.expireDays ? daysFromNowDateInput(tpl.expireDays) : '')
    setNotice(`已套用「${tpl.label}」模板（记得点击右上角保存生效）`)
  }

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return (overview?.users ?? []).filter((u) => {
      const expired = getExpiryMeta(u.expiresAt).kind === 'expired'
      if (roleFilter !== 'all' && u.role !== roleFilter) return false
      if (statusFilter === 'active' && (u.disabled || expired)) return false
      if (statusFilter === 'disabled' && !u.disabled) return false
      if (statusFilter === 'expired' && !expired) return false
      if (!q) return true
      return (
        u.username.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        (u.workspaceDir ?? '').toLowerCase().includes(q)
      )
    })
  }, [overview?.users, searchQuery, roleFilter, statusFilter])

  const pickerUsers = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase()
    return (overview?.users ?? []).filter((u) => {
      if (!q) return true
      return u.username.toLowerCase().includes(q) || u.displayName.toLowerCase().includes(q)
    })
  }, [overview?.users, pickerSearch])

  const groupedTools = useMemo(() => {
    const q = toolSearch.trim().toLowerCase()
    const map = new Map<string, AdminOverviewPayload['tools']>()
    for (const tool of overview?.tools ?? []) {
      if (
        q &&
        !tool.name.toLowerCase().includes(q) &&
        !(tool.description ?? '').toLowerCase().includes(q) &&
        !(tool.category ?? '').toLowerCase().includes(q)
      ) {
        continue
      }
      const key = tool.category || '其他工具'
      const arr = map.get(key) ?? []
      arr.push(tool)
      map.set(key, arr)
    }
    return [...map.entries()]
  }, [overview?.tools, toolSearch])

  const modelProviders = useMemo(() => {
    const counts = new Map<string, number>()
    for (const m of overview?.models ?? []) {
      const p = m.provider || 'other'
      counts.set(p, (counts.get(p) ?? 0) + 1)
    }
    return [...counts.entries()]
  }, [overview?.models])

  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase()
    return (overview?.models ?? []).filter((m) => {
      if (modelProviderFilter !== 'all' && m.provider !== modelProviderFilter) return false
      if (!q) return true
      return (
        m.label.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q) ||
        m.provider.toLowerCase().includes(q)
      )
    })
  }, [overview?.models, modelSearch, modelProviderFilter])

  const stats = useMemo(() => {
    const users = overview?.users ?? []
    const activeCount = users.filter((u) => !u.disabled && getExpiryMeta(u.expiresAt).kind !== 'expired').length
    const adminCount = users.filter((u) => u.role === 'admin').length
    const todayRequests = users.reduce((sum, u) => sum + (u.usage?.daily.requests ?? 0), 0)
    const todayTokens = users.reduce((sum, u) => sum + (u.usage?.daily.totalTokens ?? 0), 0)
    const monthlyTokens = users.reduce((sum, u) => sum + (u.usage?.monthlyTokens ?? 0), 0)
    return {
      totalUsers: users.length,
      activeCount,
      adminCount,
      normalCount: users.length - adminCount,
      todayRequests,
      todayTokens,
      monthlyTokens,
      modelCount: overview?.models.length ?? 0,
      pluginCount: overview?.plugins.length ?? 0,
    }
  }, [overview])

  const toggleItem = (list: string[], value: string, setter: (next: string[]) => void) => {
    if (list.includes(value)) setter(list.filter((item) => item !== value))
    else setter([...list, value])
  }

  // ===== 认证操作 =====
  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault()
    if (initPassword !== initConfirm) {
      setError('两次输入的密码不一致')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await bootstrapAdmin({
        username: initUsername.trim(),
        password: initPassword,
        displayName: initDisplayName.trim() || '系统管理员',
      })
      setNotice('管理员账号初始化成功')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : '初始化失败')
    } finally {
      setSubmitting(false)
    }
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      await loginWithPassword(initUsername.trim(), initPassword)
      if (isDesktopTransport()) {
        setInitPassword('')
        setSubmitting(false)
        await load()
      } else {
        window.location.reload()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败')
      setSubmitting(false)
    }
  }

  // ===== 管理员操作 =====
  const handleToggleGlobalEnabled = async () => {
    if (!overview) return
    const next = !overview.config.enabled
    if (!next && !window.confirm('确认临时停用多租户拦截？停用后将不再强制登录校验。')) return
    setSubmitting(true)
    setError(null)
    setNotice(null)
    try {
      await setMultiTenancyEnabled(next)
      setNotice(next ? '已启用多租户权限管控' : '已临时停用多租户拦截')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : '切换失败')
    } finally {
      setSubmitting(false)
    }
  }

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    setNotice(null)
    try {
      const created = await createTenantUser({
        username: newUsername.trim(),
        displayName: newDisplayName.trim() || undefined,
        password: newPassword,
        role: newRole,
        allowShell: newAllowShell,
        allowedModels: [],
        allowedPlugins: [],
        allowedTools: [],
        deniedTools: newDeniedTools,
        expiresAt: fromDateInputValue(newExpiresDate),
        quota: {
          dailyRequests: Math.max(0, Number(newDailyReq) || 0),
          dailyTokens: Math.max(0, Number(newDailyTok) || 0),
          monthlyTokens: Math.max(0, Number(newMonthlyTok) || 0),
        },
      })
      setShowCreateModal(false)
      setNewUsername('')
      setNewDisplayName('')
      setNewPassword('')
      setNewRole('user')
      setNewAllowShell(false)
      setNewDeniedTools([])
      setNewDailyReq('0')
      setNewDailyTok('0')
      setNewMonthlyTok('0')
      setNewExpiresDate('')
      setSelectedUserId(created.id)
      setNotice(`用户 ${created.displayName} (${created.username}) 创建成功，已自动初始化隔离工作区`)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : '创建用户失败')
    } finally {
      setSubmitting(false)
    }
  }

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!resetPwdUser) return
    setSubmitting(true)
    setError(null)
    setNotice(null)
    try {
      await updateTenantUser(resetPwdUser.id, { password: resetPwdValue })
      setNotice(`已重置 ${resetPwdUser.username} 的密码并强制下线旧会话`)
      setResetPwdUser(null)
      setResetPwdValue('')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : '重置密码失败')
    } finally {
      setSubmitting(false)
    }
  }

  const handleSavePermissions = async () => {
    if (!selectedUser) return
    setSubmitting(true)
    setError(null)
    setNotice(null)
    try {
      await updateTenantUser(selectedUser.id, {
        role: draftRole,
        allowShell: draftAllowShell,
        expiresAt: fromDateInputValue(draftExpiresDate),
        deniedTools: draftDeniedTools,
        allowedTools: parseListInput(draftAllowedToolsText),
        quota: {
          dailyRequests: Math.max(0, Number(draftDailyReq) || 0),
          dailyTokens: Math.max(0, Number(draftDailyTok) || 0),
          monthlyTokens: Math.max(0, Number(draftMonthlyTok) || 0),
        },
      })
      setNotice(`已保存 ${selectedUser.displayName} 的角色、有效期与工具权限`)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存权限失败')
    } finally {
      setSubmitting(false)
    }
  }

  const handleSaveQuotas = async () => {
    if (!selectedUser) return
    setSubmitting(true)
    setError(null)
    setNotice(null)
    try {
      await updateTenantUser(selectedUser.id, {
        allowedModels: draftModels,
        quota: {
          dailyRequests: Math.max(0, Number(draftDailyReq) || 0),
          dailyTokens: Math.max(0, Number(draftDailyTok) || 0),
          monthlyTokens: Math.max(0, Number(draftMonthlyTok) || 0),
        },
      })
      setNotice(`已保存 ${selectedUser.displayName} 的模型白名单与 API 配额`)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存配额失败')
    } finally {
      setSubmitting(false)
    }
  }

  const filteredKnowledgeBases = useMemo(() => {
    const q = kbSearch.trim().toLowerCase()
    return (overview?.knowledgeBases ?? []).filter((kb) => {
      if (!q) return true
      return (
        kb.name.toLowerCase().includes(q) ||
        kb.id.toLowerCase().includes(q) ||
        (kb.description ?? '').toLowerCase().includes(q)
      )
    })
  }, [overview?.knowledgeBases, kbSearch])

  const weknoraPluginId = useMemo(
    () => (overview?.plugins ?? []).find((p) => p.id.includes('weknora'))?.id ?? null,
    [overview?.plugins],
  )

  const showKnowledgeBaseSection = Boolean(
    overview?.weknoraAvailable ||
      weknoraPluginId ||
      (overview?.knowledgeBases?.length ?? 0) > 0 ||
      (selectedUser?.allowedKnowledgeBases?.length ?? 0) > 0,
  )

  const toggleKnowledgeBase = (kbId: string) => {
    const exists = draftKnowledgeBases.includes(kbId)
    const next = exists ? draftKnowledgeBases.filter((id) => id !== kbId) : [...draftKnowledgeBases, kbId]
    setDraftKnowledgeBases(next)
    // 勾选知识库空间时自动勾选 WeKnora 插件，避免管理员漏开插件白名单
    if (!exists && weknoraPluginId && !draftPlugins.includes(weknoraPluginId)) {
      setDraftPlugins([...draftPlugins, weknoraPluginId])
    }
  }

  const handleSavePlugins = async () => {
    if (!selectedUser) return
    setSubmitting(true)
    setError(null)
    setNotice(null)
    try {
      const merged = Array.from(new Set([...draftPlugins, ...parseListInput(draftCustomPluginsText)]))
      await updateTenantUser(selectedUser.id, {
        allowedPlugins: merged,
        allowedKnowledgeBases: draftKnowledgeBases,
        weknoraAllowWrite: draftWeknoraAllowWrite,
      })
      setNotice(`已保存 ${selectedUser.displayName} 的插件与知识库空间授权`)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存插件与知识库授权失败')
    } finally {
      setSubmitting(false)
    }
  }

  const handleToggleDisable = async (u: ClientTenantUser) => {
    setError(null)
    setNotice(null)
    try {
      await updateTenantUser(u.id, { disabled: !u.disabled })
      setNotice(u.disabled ? `已启用 ${u.username}` : `已禁用并踢下线 ${u.username}`)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败')
    }
  }

  const handleRevoke = async (u: ClientTenantUser) => {
    setError(null)
    setNotice(null)
    try {
      await revokeTenantUser(u.id)
      setNotice(`已吊销 ${u.username} 的全部登录会话`)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : '强制下线失败')
    }
  }

  const handleDelete = async (u: ClientTenantUser) => {
    if (!window.confirm(`确认删除用户 "${u.username}"？其历史会话文件将保留在磁盘但无法再登录。`)) return
    setError(null)
    setNotice(null)
    try {
      await deleteTenantUser(u.id)
      setNotice(`已删除用户 ${u.username}`)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败')
    }
  }

  // ===== 非管理员 / 未初始化 / 未登录状态 =====
  if (loading && !authStatus) {
    return (
      <div className={styles.workbench}>
        <div className={styles.wbBody}>正在加载多租户控制台…</div>
      </div>
    )
  }

  if (authStatus?.desktopUnsupported) {
    return (
      <div className={styles.workbench}>
        <div className={styles.wbHeader}>
          <div className={styles.wbBrand}>多租户控制台 · Desktop 模式已休眠</div>
        </div>
        <div className={styles.wbBody}>
          <DesktopUnsupportedNotice />
        </div>
      </div>
    )
  }

  if (authStatus?.needsBootstrap) {
    return (
      <div className={styles.workbench}>
        <div className={styles.wbHeader}>
          <div className={styles.wbBrand}>多租户控制台 · 首次初始化</div>
        </div>
        <div className={styles.wbBody}>
          <div style={{ maxWidth: 540 }}>
            <h2 className={styles.title}>初始化系统管理员</h2>
            <p className={styles.subtitle}>
              初始化完成前不会拦截现有连接；创建管理员后，即可在本控制台集中管理用户、权限、API 额度、插件与登录页外观。
            </p>
            {error && <div className={styles.bannerError} style={{ marginTop: 12 }}>{error}</div>}
            <form className={styles.card} style={{ marginTop: 14 }} onSubmit={(e) => void handleBootstrap(e)}>
              <div className={styles.gridTwo}>
                <div className={styles.field}>
                  <label>管理员用户名 *</label>
                  <input className={styles.input} value={initUsername} onChange={(e) => setInitUsername(e.target.value)} required minLength={2} />
                </div>
                <div className={styles.field}>
                  <label>显示名称</label>
                  <input className={styles.input} value={initDisplayName} onChange={(e) => setInitDisplayName(e.target.value)} />
                </div>
                <div className={styles.field}>
                  <label>密码 * (至少 6 位)</label>
                  <input className={styles.input} type="password" value={initPassword} onChange={(e) => setInitPassword(e.target.value)} required minLength={6} />
                </div>
                <div className={styles.field}>
                  <label>确认密码 *</label>
                  <input className={styles.input} type="password" value={initConfirm} onChange={(e) => setInitConfirm(e.target.value)} required minLength={6} />
                </div>
              </div>
              <div className={styles.btnRow} style={{ marginTop: 16 }}>
                <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={submitting}>
                  {submitting ? '初始化中…' : '创建管理员并启用多租户'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    )
  }

  if (!authStatus?.authenticated) {
    return (
      <div className={styles.workbench}>
        <div className={styles.wbHeader}>
          <div className={styles.wbBrand}>多租户控制台 · 账号登录</div>
        </div>
        <div className={styles.wbBody}>
          <div style={{ maxWidth: 400 }}>
            <h2 className={styles.title}>登录多租户控制台</h2>
            <p className={styles.subtitle}>请使用管理员账号登录以管理用户、工具权限、API 额度与登录页样式。</p>
            {error && <div className={styles.bannerError} style={{ marginTop: 12 }}>{error}</div>}
            <form className={styles.card} style={{ marginTop: 14 }} onSubmit={(e) => void handleLogin(e)}>
              <div className={styles.field} style={{ marginBottom: 12 }}>
                <label>用户名</label>
                <input className={styles.input} value={initUsername} onChange={(e) => setInitUsername(e.target.value)} required />
              </div>
              <div className={styles.field} style={{ marginBottom: 16 }}>
                <label>密码</label>
                <input className={styles.input} type="password" value={initPassword} onChange={(e) => setInitPassword(e.target.value)} required />
              </div>
              <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={submitting}>
                {submitting ? '登录中…' : '登录'}
              </button>
            </form>
          </div>
        </div>
      </div>
    )
  }

  // 普通子用户视图：展示账号操作（改密/退出登录）、个人配额进度、用量统计与近 14 天趋势
  if (authStatus.user?.role !== 'admin') {
    const me = authStatus.user
    const exp = getExpiryMeta(me?.expiresAt)
    const daily = me?.usage?.daily ?? { requests: 0, inputTokens: 0, outputTokens: 0, totalTokens: 0 }
    const monthlyTokens = me?.usage?.monthlyTokens ?? 0
    const trend = me?.usage?.trend ?? []
    const dailyReqLimit = me?.quota.dailyRequests ?? 0
    const dailyTokenLimit = me?.quota.dailyTokens ?? 0
    const monthlyTokenLimit = me?.quota.monthlyTokens ?? 0
    const reqPct = usageRatio(daily.requests, dailyReqLimit)
    const dailyTokenPct = usageRatio(daily.totalTokens, dailyTokenLimit)
    const monthlyTokenPct = usageRatio(monthlyTokens, monthlyTokenLimit)
    const remainingReqs = dailyReqLimit > 0 ? Math.max(0, dailyReqLimit - daily.requests) : null
    const remainingDailyTokens = dailyTokenLimit > 0 ? Math.max(0, dailyTokenLimit - daily.totalTokens) : null
    const remainingMonthlyTokens = monthlyTokenLimit > 0 ? Math.max(0, monthlyTokenLimit - monthlyTokens) : null

    return (
      <div className={styles.workbench}>
        <div className={styles.wbHeader}>
          <div className={styles.wbHeaderLeft}>
            <div className={styles.wbBrand}>我的账号与配额</div>
            <div className={styles.wbTabs} role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={subUserTab === 'quota'}
                className={`${styles.wbTab} ${subUserTab === 'quota' ? styles.wbTabActive : ''}`}
                onClick={() => setSubUserTab('quota')}
              >
                账号与配额
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={subUserTab === 'feedback'}
                className={`${styles.wbTab} ${subUserTab === 'feedback' ? styles.wbTabActive : ''}`}
                onClick={() => setSubUserTab('feedback')}
              >
                问题反馈
              </button>
            </div>
          </div>
          <div className={styles.wbHeaderRight}>
            <button type="button" className={styles.btn} onClick={() => void load()} disabled={loading}>
              {loading ? '刷新中…' : '刷新'}
            </button>
          </div>
        </div>
        <div className={styles.wbBody}>
          {subUserTab === 'feedback' ? (
            <SubUserFeedbackTab />
          ) : (
            <>
              <AccountSettingsCard
                user={me}
                description={`${me?.username ?? ''} · 有效期：${exp.label}`}
              />
          <div className={styles.wbStats}>
            <div className={styles.wbStatCard}>
              <span className={styles.wbStatLabel}>今日 API 调用</span>
              <span className={styles.wbStatValue}>{daily.requests} 次</span>
              <span className={styles.wbStatSub}>
                {dailyReqLimit > 0
                  ? `上限 ${dailyReqLimit} 次 · 剩余 ${remainingReqs} 次`
                  : '日请求次数不限'}
              </span>
            </div>
            <div className={styles.wbStatCard}>
              <span className={styles.wbStatLabel}>今日 Token 消耗</span>
              <span className={styles.wbStatValue}>{formatNumber(daily.totalTokens)}</span>
              <span className={styles.wbStatSub}>
                输入 {formatNumber(daily.inputTokens)} · 输出 {formatNumber(daily.outputTokens)}
              </span>
            </div>
            <div className={styles.wbStatCard}>
              <span className={styles.wbStatLabel}>本月累计消耗</span>
              <span className={styles.wbStatValue}>{formatNumber(monthlyTokens)}</span>
              <span className={styles.wbStatSub}>
                {monthlyTokenLimit > 0
                  ? `月上限 ${formatNumber(monthlyTokenLimit)} · 剩余 ${formatNumber(remainingMonthlyTokens ?? 0)}`
                  : '月 Token 额度不限'}
              </span>
            </div>
            <div className={styles.wbStatCard}>
              <span className={styles.wbStatLabel}>授权与权限</span>
              <span className={styles.wbStatValue}>
                {!me || me.allowedModels.length === 0 ? '全部模型' : `${me.allowedModels.length} 个模型`}
              </span>
              <span className={styles.wbStatSub}>
                Shell {me?.allowShell ? '已开放' : '已禁用'} · {me?.sessionCount ?? 0} 会话
              </span>
            </div>
          </div>

          <div className={styles.card}>
            <div className={styles.headerRow} style={{ marginBottom: 12 }}>
              <strong style={{ fontSize: 13 }}>个人额度使用情况</strong>
              <span className={styles.subtitle}>配额由管理员统一分配与调整</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <div className={styles.headerRow} style={{ marginBottom: 6 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 500 }}>今日请求次数</span>
                  <span className={styles.subtitle}>
                    {daily.requests} / {dailyReqLimit > 0 ? `${dailyReqLimit} 次（已用 ${reqPct}%）` : '不限'}
                  </span>
                </div>
                <div className={styles.wbProgressTrack} style={{ width: '100%' }}>
                  <div
                    className={progressClass(reqPct)}
                    style={{ width: `${dailyReqLimit > 0 ? reqPct : daily.requests > 0 ? 12 : 0}%` }}
                  />
                </div>
              </div>

              <div>
                <div className={styles.headerRow} style={{ marginBottom: 6 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 500 }}>今日 Token 额度</span>
                  <span className={styles.subtitle}>
                    {formatNumber(daily.totalTokens)} /{' '}
                    {dailyTokenLimit > 0
                      ? `${formatNumber(dailyTokenLimit)}（已用 ${dailyTokenPct}% · 剩余 ${formatNumber(remainingDailyTokens ?? 0)}）`
                      : '不限'}
                  </span>
                </div>
                <div className={styles.wbProgressTrack} style={{ width: '100%' }}>
                  <div
                    className={progressClass(dailyTokenPct)}
                    style={{ width: `${dailyTokenLimit > 0 ? dailyTokenPct : daily.totalTokens > 0 ? 12 : 0}%` }}
                  />
                </div>
              </div>

              <div>
                <div className={styles.headerRow} style={{ marginBottom: 6 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 500 }}>本月 Token 额度</span>
                  <span className={styles.subtitle}>
                    {formatNumber(monthlyTokens)} /{' '}
                    {monthlyTokenLimit > 0
                      ? `${formatNumber(monthlyTokenLimit)}（已用 ${monthlyTokenPct}% · 剩余 ${formatNumber(remainingMonthlyTokens ?? 0)}）`
                      : '不限'}
                  </span>
                </div>
                <div className={styles.wbProgressTrack} style={{ width: '100%' }}>
                  <div
                    className={progressClass(monthlyTokenPct)}
                    style={{ width: `${monthlyTokenLimit > 0 ? monthlyTokenPct : monthlyTokens > 0 ? 12 : 0}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {trend.length > 0 && <UsageTrendChart title="我的用量趋势" series={trend} />}

          {me?.workspaceDir && (
            <div className={styles.card}>
              <strong>专属隔离工作区</strong>
              <p className={styles.mono} style={{ margin: '6px 0 0', wordBreak: 'break-all' }}>{me.workspaceDir}</p>
            </div>
          )}
            </>
          )}
        </div>
      </div>
    )
  }

  // ===== 管理员主工作台 =====
  const renderUserPicker = (metaRenderer: (u: ClientTenantUser) => string) => (
    <div className={styles.wbUserList}>
      <div className={styles.wbUserListHeader}>
        <strong style={{ fontSize: 12 }}>成员列表（{pickerUsers.length}）</strong>
        <input
          className={styles.input}
          style={{ height: 30, fontSize: 12 }}
          placeholder="筛选用户名或姓名…"
          value={pickerSearch}
          onChange={(e) => setPickerSearch(e.target.value)}
        />
      </div>
      {pickerUsers.map((u) => (
        <button
          key={u.id}
          type="button"
          className={`${styles.wbUserItem} ${u.id === selectedUserId ? styles.wbUserItemActive : ''}`}
          onClick={() => selectUser(u)}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
            <span className={styles.wbAvatar}>{(u.displayName || u.username).slice(0, 1).toUpperCase()}</span>
            <div style={{ minWidth: 0 }}>
              <div className={styles.ellipsis} style={{ fontWeight: 600, fontSize: 12.5 }}>
                {u.displayName}
              </div>
              <div className={`${styles.subtitle} ${styles.ellipsis}`}>
                {u.username} · {metaRenderer(u)}
              </div>
            </div>
          </div>
          <span className={`${styles.badge} ${u.role === 'admin' ? '' : styles.badgeMuted}`}>
            {u.role === 'admin' ? '管' : '子'}
          </span>
        </button>
      ))}
    </div>
  )

  return (
    <div className={styles.workbench}>
      {/* 顶部导航栏 */}
      <div className={styles.wbHeader}>
        <div className={styles.wbHeaderLeft}>
          <div className={styles.wbBrand}>
            <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 2L4 5v6c0 5.25 3.4 10.15 8 11 4.6-.85 8-5.75 8-11V5l-8-3z" />
              <circle cx={12} cy={11} r={2.5} />
            </svg>
            <span>多租户控制台</span>
          </div>
          <div className={styles.wbTabs} role="tablist">
            {(
              [
                ['users', '用户管理'],
                ['permissions', '权限与工具'],
                ['quotas', 'API 与额度'],
                ['plugins', '插件开放范围'],
                ['login-page', '登录页配置'],
                ['feedback', '用户反馈'],
                ['audit', '安全审计'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={activeTab === key}
                className={`${styles.wbTab} ${activeTab === key ? styles.wbTabActive : ''}`}
                onClick={() => {
                  setActiveTab(key)
                  setNotice(null)
                  setError(null)
                }}
              >
                {label}
                {key === 'feedback' && openFeedbackCount > 0 && (
                  <span className={styles.fbTabBadge}>{openFeedbackCount}</span>
                )}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.btnRow}>
          {overview && (
            <button
              type="button"
              className={`${styles.btn} ${overview.config.enabled ? styles.btnStatusOn : styles.btnDanger}`}
              onClick={() => void handleToggleGlobalEnabled()}
              disabled={submitting}
              title="点击切换多租户全局拦截状态"
            >
              <span className={`${styles.dot} ${overview.config.enabled ? styles.dotOk : styles.dotDanger}`} />
              {overview.config.enabled ? '管控已启用' : '管控已停用'}
            </button>
          )}
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            onClick={() => {
              setError(null)
              setNotice(null)
              setShowCreateModal(true)
            }}
          >
            + 新增用户
          </button>
          <button type="button" className={styles.btn} onClick={() => void load()} disabled={loading}>
            {loading ? '刷新中…' : '刷新'}
          </button>
        </div>
      </div>

      {/* 主内容区 */}
      <div className={styles.wbBody}>
        {error && <div className={styles.bannerError}>{error}</div>}
        {notice && <div className={styles.bannerOk}>{notice}</div>}

        {/* ===== 页签 1：用户管理 ===== */}
        {activeTab === 'users' && (
          <>
            <div className={styles.wbStats}>
              <div className={styles.wbStatCard}>
                <span className={styles.wbStatLabel}>账号总数</span>
                <span className={styles.wbStatValue}>{stats.totalUsers}</span>
                <span className={styles.wbStatSub}>
                  有效 {stats.activeCount} · 管理员 {stats.adminCount} · 子用户 {stats.normalCount}
                </span>
              </div>
              <div className={styles.wbStatCard}>
                <span className={styles.wbStatLabel}>今日 API 调用</span>
                <span className={styles.wbStatValue}>{formatNumber(stats.todayRequests)} 次</span>
                <span className={styles.wbStatSub}>今日消耗 {formatNumber(stats.todayTokens)} tokens</span>
              </div>
              <div className={styles.wbStatCard}>
                <span className={styles.wbStatLabel}>本月累计消耗</span>
                <span className={styles.wbStatValue}>{formatNumber(stats.monthlyTokens)}</span>
                <span className={styles.wbStatSub}>Tokens（全员汇总）</span>
              </div>
              <div className={styles.wbStatCard}>
                <span className={styles.wbStatLabel}>可分配资源</span>
                <span className={styles.wbStatValue}>
                  {stats.modelCount} 模型 · {stats.pluginCount} 插件
                </span>
                <span className={styles.wbStatSub}>支持模板快速分配与独立白名单</span>
              </div>
            </div>

            {overview?.usageTrend && overview.usageTrend.length > 0 && (
              <UsageTrendChart title="全员用量趋势" series={overview.usageTrend} />
            )}

            <div className={styles.card}>
              <div className={styles.wbToolbar} style={{ marginBottom: 14 }}>
                <div className={styles.btnRow}>
                  <strong style={{ fontSize: 13.5 }}>成员列表（{filteredUsers.length}）</strong>
                  <select
                    className={styles.select}
                    style={{ height: 30, fontSize: 12 }}
                    value={roleFilter}
                    onChange={(e) => setRoleFilter(e.target.value as 'all' | 'admin' | 'user')}
                  >
                    <option value="all">全部角色</option>
                    <option value="admin">管理员</option>
                    <option value="user">普通子用户</option>
                  </select>
                  <select
                    className={styles.select}
                    style={{ height: 30, fontSize: 12 }}
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'disabled' | 'expired')}
                  >
                    <option value="all">全部状态</option>
                    <option value="active">正常</option>
                    <option value="disabled">已禁用</option>
                    <option value="expired">已过期</option>
                  </select>
                </div>
                <input
                  className={styles.wbSearch}
                  placeholder="搜索用户名、姓名或工作区路径…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>成员</th>
                      <th>角色 / 状态</th>
                      <th>隔离工作区</th>
                      <th>权限摘要</th>
                      <th>用量（今日 / 本月）</th>
                      <th style={{ textAlign: 'right' }}>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map((u) => {
                      const exp = getExpiryMeta(u.expiresAt)
                      return (
                        <tr key={u.id}>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                              <span className={styles.wbAvatar}>
                                {(u.displayName || u.username).slice(0, 1).toUpperCase()}
                              </span>
                              <div>
                                <div style={{ fontWeight: 600 }}>{u.displayName}</div>
                                <div className={styles.subtitle}>
                                  {u.username} · {u.sessionCount ?? 0} 会话
                                </div>
                              </div>
                            </div>
                          </td>
                          <td>
                            <div className={styles.chipRow}>
                              <span className={`${styles.badge} ${u.role === 'admin' ? '' : styles.badgeMuted}`}>
                                {u.role === 'admin' ? '管理员' : '子用户'}
                              </span>
                              {u.disabled ? (
                                <span className={`${styles.badge} ${styles.badgeDanger}`}>已禁用</span>
                              ) : exp.kind === 'expired' ? (
                                <span className={`${styles.badge} ${styles.badgeDanger}`}>已过期</span>
                              ) : (
                                <span className={`${styles.badge} ${styles.badgeSuccess}`}>正常</span>
                              )}
                              {exp.kind === 'warn' && (
                                <span className={`${styles.badge} ${styles.badgeWarn}`}>{exp.label}</span>
                              )}
                              {exp.kind === 'ok' && (
                                <span className={`${styles.badge} ${styles.badgeMuted}`}>{exp.label}</span>
                              )}
                            </div>
                          </td>
                          <td>
                            <button
                              type="button"
                              className={styles.pathBtn}
                              title={u.workspaceDir ? `${u.workspaceDir}（点击复制）` : '默认隔离目录'}
                              onClick={() => void handleCopyPath(u.workspaceDir)}
                            >
                              <span className={`${styles.mono} ${styles.ellipsis}`}>
                                {formatTailPath(u.workspaceDir)}
                              </span>
                            </button>
                          </td>
                          <td>
                            <div className={styles.chipRow}>
                              <span className={styles.miniChip}>
                                <span className={`${styles.dot} ${u.allowShell ? styles.dotWarn : styles.dotMuted}`} />
                                Shell {u.allowShell ? '开' : '关'}
                              </span>
                              <span className={styles.miniChip}>
                                模型 {u.allowedModels.length === 0 ? '全部' : u.allowedModels.length}
                              </span>
                              <span className={styles.miniChip}>
                                插件 {u.allowedPlugins.length === 0 ? '默认' : u.allowedPlugins.length}
                              </span>
                            </div>
                          </td>
                          <td style={{ fontVariantNumeric: 'tabular-nums' }}>
                            <div>
                              {u.usage ? `${u.usage.daily.requests} 次 / ${formatNumber(u.usage.daily.totalTokens)}` : '0 次 / 0'}
                            </div>
                            <div className={styles.subtitle}>月 {formatNumber(u.usage?.monthlyTokens ?? 0)}</div>
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <div className={styles.btnRow} style={{ justifyContent: 'flex-end', gap: 4 }}>
                              <button
                                type="button"
                                className={`${styles.btn} ${styles.btnGhost}`}
                                onClick={() => jumpToUserTab(u, 'permissions')}
                              >
                                权限
                              </button>
                              <button
                                type="button"
                                className={`${styles.btn} ${styles.btnGhost}`}
                                onClick={() => jumpToUserTab(u, 'quotas')}
                              >
                                额度
                              </button>
                              <button
                                type="button"
                                className={`${styles.btn} ${styles.btnGhost}`}
                                onClick={() => jumpToUserTab(u, 'plugins')}
                              >
                                插件
                              </button>
                              <button
                                type="button"
                                className={`${styles.btn} ${styles.btnGhost}`}
                                aria-label="更多操作"
                                onClick={(e) => openRowDropdown(e, u)}
                              >
                                ⋯
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                    {filteredUsers.length === 0 && (
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'center', padding: 28, opacity: 0.6 }}>
                          没有匹配的成员账号
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* ===== 页签 2：权限与工具 ===== */}
        {activeTab === 'permissions' && (
          <div className={styles.wbSplit}>
            {renderUserPicker((u) => (u.allowShell ? 'Shell 开' : 'Shell 关'))}
            {selectedUser ? (
              <div className={styles.wbDetailCard}>
                <div className={styles.headerRow}>
                  <div>
                    <h3 className={styles.title}>
                      {selectedUser.displayName} ({selectedUser.username}) · 权限与工具管控
                    </h3>
                    <p className={styles.subtitle}>控制成员角色、账号有效期、本地终端权限以及具体工具黑白名单。</p>
                  </div>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnPrimary}`}
                    onClick={() => void handleSavePermissions()}
                    disabled={submitting}
                  >
                    {submitting ? '保存中…' : '保存权限配置'}
                  </button>
                </div>

                {/* 一键套用权限模板 */}
                <div className={styles.templateBar}>
                  <span style={{ fontSize: 12, fontWeight: 600 }}>快捷权限模板：</span>
                  {PERMISSION_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      className={styles.btn}
                      style={{ height: 26, fontSize: 11.5 }}
                      onClick={() => applyTemplateToDraft(tpl)}
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>

                <div className={styles.gridTwo}>
                  <div className={styles.field}>
                    <label>账号角色</label>
                    <select
                      className={styles.select}
                      value={draftRole}
                      onChange={(e) => setDraftRole(e.target.value as 'admin' | 'user')}
                    >
                      <option value="user">普通子用户（受限隔离）</option>
                      <option value="admin">系统管理员（全局管理权限）</option>
                    </select>
                  </div>
                  <div className={styles.field}>
                    <label>账号有效期（留空表示永久有效）</label>
                    <div className={styles.btnRow} style={{ flexWrap: 'nowrap' }}>
                      <input
                        className={styles.input}
                        style={{ flex: 1 }}
                        type="date"
                        value={draftExpiresDate}
                        onChange={(e) => setDraftExpiresDate(e.target.value)}
                      />
                      <button type="button" className={styles.btn} onClick={() => setDraftExpiresDate('')}>
                        永久
                      </button>
                      <button type="button" className={styles.btn} onClick={() => setDraftExpiresDate(daysFromNowDateInput(7))}>
                        7天
                      </button>
                      <button type="button" className={styles.btn} onClick={() => setDraftExpiresDate(daysFromNowDateInput(30))}>
                        30天
                      </button>
                    </div>
                  </div>
                </div>

                <div className={styles.field}>
                  <label>本地 Shell / Terminal 权限</label>
                  <div
                    className={styles.switchRow}
                    role="switch"
                    aria-checked={draftAllowShell}
                    tabIndex={0}
                    onClick={() => setDraftAllowShell((v) => !v)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        setDraftAllowShell((v) => !v)
                      }
                    }}
                  >
                    <span style={{ fontSize: 12.5 }}>允许使用 bash / pwsh / terminal 等高危终端工具</span>
                    <span className={`${styles.switchTrack} ${draftAllowShell ? styles.switchTrackOn : ''}`}>
                      <span className={`${styles.switchThumb} ${draftAllowShell ? styles.switchThumbOn : ''}`} />
                    </span>
                  </div>
                </div>

                {draftRole === 'admin' && (
                  <div className={styles.bannerInfo}>
                    提示：管理员默认拥有全部工具权限（下方显式勾选的黑名单除外）。
                  </div>
                )}

                <div className={styles.wbSection}>
                  <div className={styles.headerRow}>
                    <div>
                      <h4 className={styles.wbSectionTitle}>
                        禁用工具黑名单（已禁 {draftDeniedTools.length} 项）
                      </h4>
                      <span className={styles.subtitle}>点击勾选即可对该成员隐藏并强制拦截</span>
                    </div>
                    <div className={styles.btnRow}>
                      <input
                        className={styles.wbSearch}
                        style={{ minWidth: 170, height: 28 }}
                        placeholder="搜索工具名…"
                        value={toolSearch}
                        onChange={(e) => setToolSearch(e.target.value)}
                      />
                      <button
                        type="button"
                        className={styles.btn}
                        onClick={() => setDraftDeniedTools([...highRiskToolNames])}
                      >
                        一键禁用高危
                      </button>
                      <button type="button" className={styles.btn} onClick={() => setDraftDeniedTools([])}>
                        清空
                      </button>
                    </div>
                  </div>

                  {groupedTools.length > 0 ? (
                    groupedTools.map(([category, list]) => (
                      <div key={category} className={styles.toolGroup}>
                        <div className={styles.toolGroupTitle}>{category}</div>
                        <div className={styles.toolGrid}>
                          {list.map((t) => {
                            const denied = draftDeniedTools.includes(t.name)
                            return (
                              <label
                                key={t.name}
                                className={`${styles.toolChip} ${denied ? styles.toolChipDenied : ''}`}
                                title={t.description || t.name}
                              >
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                                  <input
                                    type="checkbox"
                                    checked={denied}
                                    onChange={() => toggleItem(draftDeniedTools, t.name, setDraftDeniedTools)}
                                  />
                                  <span className={styles.toolChipName}>{t.name}</span>
                                </span>
                                {t.highRisk && <span className={`${styles.badge} ${styles.badgeDanger}`}>高危</span>}
                              </label>
                            )
                          })}
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className={styles.subtitle}>未匹配到已注册工具。</p>
                  )}
                </div>

                <div className={styles.wbSection}>
                  <div className={styles.field}>
                    <label>工具白名单（可选，每行一个工具名或前缀通配如 `weknora_*`；留空表示允许除黑名单外的所有工具）</label>
                    <textarea
                      className={styles.textarea}
                      value={draftAllowedToolsText}
                      onChange={(e) => setDraftAllowedToolsText(e.target.value)}
                      placeholder={'例如：\nread_file\nweknora_*'}
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className={styles.wbDetailCard}>请先在左侧选择一名成员</div>
            )}
          </div>
        )}

        {/* ===== 页签 3：API 与额度 ===== */}
        {activeTab === 'quotas' && (
          <div className={styles.wbSplit}>
            {renderUserPicker((u) =>
              u.allowedModels.length === 0 ? '全部模型' : `${u.allowedModels.length} 模型`,
            )}
            {selectedUser ? (
              <div className={styles.wbDetailCard}>
                <div className={styles.headerRow}>
                  <div>
                    <h3 className={styles.title}>
                      {selectedUser.displayName} ({selectedUser.username}) · API 模型与配额
                    </h3>
                    <p className={styles.subtitle}>
                      公司级 API Key 对子用户完全隐藏，在此按成员分配可用模型白名单及日/月消耗上限。
                    </p>
                  </div>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnPrimary}`}
                    onClick={() => void handleSaveQuotas()}
                    disabled={submitting}
                  >
                    {submitting ? '保存中…' : '保存模型与额度'}
                  </button>
                </div>

                {/* 用量与限额一体化卡片 */}
                <div className={styles.quotaGrid}>
                  <div className={styles.quotaCard}>
                    <div className={styles.headerRow}>
                      <span className={styles.wbStatLabel}>今日请求次数</span>
                      <span className={styles.mono}>
                        {selectedUser.usage?.daily.requests ?? 0} / {Number(draftDailyReq) > 0 ? draftDailyReq : '不限'}
                      </span>
                    </div>
                    <div className={styles.wbProgressTrack}>
                      <div
                        className={progressClass(
                          usageRatio(selectedUser.usage?.daily.requests ?? 0, Number(draftDailyReq) || 0),
                        )}
                        style={{
                          width: `${usageRatio(selectedUser.usage?.daily.requests ?? 0, Number(draftDailyReq) || 0)}%`,
                        }}
                      />
                    </div>
                    <div className={styles.field}>
                      <label>每日请求上限（0 = 不限）</label>
                      <input
                        className={styles.input}
                        type="number"
                        min={0}
                        value={draftDailyReq}
                        onChange={(e) => setDraftDailyReq(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className={styles.quotaCard}>
                    <div className={styles.headerRow}>
                      <span className={styles.wbStatLabel}>今日 Token 消耗</span>
                      <span className={styles.mono}>
                        {formatNumber(selectedUser.usage?.daily.totalTokens ?? 0)} /{' '}
                        {Number(draftDailyTok) > 0 ? formatNumber(Number(draftDailyTok)) : '不限'}
                      </span>
                    </div>
                    <div className={styles.wbProgressTrack}>
                      <div
                        className={progressClass(
                          usageRatio(selectedUser.usage?.daily.totalTokens ?? 0, Number(draftDailyTok) || 0),
                        )}
                        style={{
                          width: `${usageRatio(selectedUser.usage?.daily.totalTokens ?? 0, Number(draftDailyTok) || 0)}%`,
                        }}
                      />
                    </div>
                    <div className={styles.field}>
                      <label>每日 Token 上限（0 = 不限）</label>
                      <input
                        className={styles.input}
                        type="number"
                        min={0}
                        value={draftDailyTok}
                        onChange={(e) => setDraftDailyTok(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className={styles.quotaCard}>
                    <div className={styles.headerRow}>
                      <span className={styles.wbStatLabel}>本月 Token 消耗</span>
                      <span className={styles.mono}>
                        {formatNumber(selectedUser.usage?.monthlyTokens ?? 0)} /{' '}
                        {Number(draftMonthlyTok) > 0 ? formatNumber(Number(draftMonthlyTok)) : '不限'}
                      </span>
                    </div>
                    <div className={styles.wbProgressTrack}>
                      <div
                        className={progressClass(
                          usageRatio(selectedUser.usage?.monthlyTokens ?? 0, Number(draftMonthlyTok) || 0),
                        )}
                        style={{
                          width: `${usageRatio(selectedUser.usage?.monthlyTokens ?? 0, Number(draftMonthlyTok) || 0)}%`,
                        }}
                      />
                    </div>
                    <div className={styles.field}>
                      <label>每月 Token 上限（0 = 不限）</label>
                      <input
                        className={styles.input}
                        type="number"
                        min={0}
                        value={draftMonthlyTok}
                        onChange={(e) => setDraftMonthlyTok(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                {/* 单成员 14 天用量趋势 */}
                {selectedUser.usage?.trend && selectedUser.usage.trend.length > 0 && (
                  <UsageTrendChart
                    title={`${selectedUser.displayName} 近期消耗趋势`}
                    series={selectedUser.usage.trend}
                  />
                )}

                {/* 模型白名单 */}
                <div className={styles.wbSection}>
                  <div className={styles.headerRow}>
                    <div>
                      <h4 className={styles.wbSectionTitle}>
                        可用模型白名单（{draftModels.length === 0 ? '不限 · 全部可用' : `已选 ${draftModels.length} 个`}）
                      </h4>
                      <span className={styles.subtitle}>不勾选任何模型时，默认允许使用管理员已配置的全部模型。</span>
                    </div>
                    <div className={styles.btnRow}>
                      <input
                        className={styles.wbSearch}
                        style={{ minWidth: 180, height: 28 }}
                        placeholder="搜索模型名称或 ID…"
                        value={modelSearch}
                        onChange={(e) => setModelSearch(e.target.value)}
                      />
                      <button
                        type="button"
                        className={styles.btn}
                        onClick={() => setDraftModels(filteredModels.map((m) => m.id))}
                      >
                        全选当前
                      </button>
                      <button type="button" className={styles.btn} onClick={() => setDraftModels([])}>
                        不限（清空）
                      </button>
                    </div>
                  </div>

                  {modelProviders.length > 1 && (
                    <div className={styles.filterPills}>
                      <button
                        type="button"
                        className={`${styles.filterPill} ${modelProviderFilter === 'all' ? styles.filterPillActive : ''}`}
                        onClick={() => setModelProviderFilter('all')}
                      >
                        全部 ({overview?.models.length ?? 0})
                      </button>
                      {modelProviders.map(([provider, count]) => (
                        <button
                          key={provider}
                          type="button"
                          className={`${styles.filterPill} ${modelProviderFilter === provider ? styles.filterPillActive : ''}`}
                          onClick={() => setModelProviderFilter(provider)}
                        >
                          {provider} ({count})
                        </button>
                      ))}
                    </div>
                  )}

                  {filteredModels.length > 0 ? (
                    <div className={styles.wbPluginGrid}>
                      {filteredModels.map((m) => {
                        const checked = draftModels.includes(m.id)
                        return (
                          <label
                            key={m.id}
                            className={`${styles.wbPluginCard} ${checked ? styles.wbPluginCardActive : ''}`}
                            title={`${m.label}\n${m.id}`}
                          >
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div className={styles.ellipsis} style={{ fontWeight: 600, fontSize: 12.5 }}>
                                {m.label}
                              </div>
                              <div className={`${styles.mono} ${styles.ellipsis}`}>{m.id}</div>
                            </div>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleItem(draftModels, m.id, setDraftModels)}
                            />
                          </label>
                        )
                      })}
                    </div>
                  ) : (
                    <p className={styles.subtitle}>没有匹配的可用模型，请调整搜索条件或先在设置中配置模型提供方。</p>
                  )}
                </div>
              </div>
            ) : (
              <div className={styles.wbDetailCard}>请先在左侧选择一名成员</div>
            )}
          </div>
        )}

        {/* ===== 页签 4：插件开放范围 ===== */}
        {activeTab === 'plugins' && (
          <div className={styles.wbSplit}>
            {renderUserPicker((u) => {
              const pluginLabel = u.allowedPlugins.length === 0 ? '未额外开放' : `${u.allowedPlugins.length} 插件`
              if (!showKnowledgeBaseSection) return pluginLabel
              const kbLabel =
                u.role === 'admin'
                  ? '全库'
                  : (u.allowedKnowledgeBases?.length ?? 0) === 0
                    ? '0 库'
                    : `${u.allowedKnowledgeBases?.length ?? 0} 库`
              return `${pluginLabel} · ${kbLabel}`
            })}
            {selectedUser ? (
              <div className={styles.wbDetailCard}>
                <div className={styles.headerRow}>
                  <div>
                    <h3 className={styles.title}>
                      {selectedUser.displayName} ({selectedUser.username}) · 插件与知识库授权
                    </h3>
                    <p className={styles.subtitle}>
                      选择向该成员开放的已安装扩展插件、Remote 动作命名空间以及 WeKnora 知识库空间授权。
                    </p>
                  </div>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnPrimary}`}
                    onClick={() => void handleSavePlugins()}
                    disabled={submitting}
                  >
                    {submitting ? '保存中…' : '保存插件与知识库授权'}
                  </button>
                </div>

                <div>
                  <div className={styles.headerRow} style={{ marginBottom: 10 }}>
                    <h4 className={styles.wbSectionTitle}>已安装插件列表（{overview?.plugins.length ?? 0}）</h4>
                    <div className={styles.btnRow}>
                      <button
                        type="button"
                        className={styles.btn}
                        onClick={() => setDraftPlugins((overview?.plugins ?? []).map((p) => p.id))}
                      >
                        全部开放
                      </button>
                      <button type="button" className={styles.btn} onClick={() => setDraftPlugins([])}>
                        全部取消
                      </button>
                    </div>
                  </div>
                  {(overview?.plugins ?? []).length > 0 ? (
                    <div className={styles.wbPluginGrid}>
                      {(overview?.plugins ?? []).map((p) => {
                        const checked = draftPlugins.includes(p.id)
                        return (
                          <label
                            key={p.id}
                            className={`${styles.wbPluginCard} ${checked ? styles.wbPluginCardActive : ''}`}
                          >
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div className={styles.ellipsis} style={{ fontWeight: 600, fontSize: 12.5 }}>
                                {p.name}
                              </div>
                              <div className={`${styles.mono} ${styles.ellipsis}`}>{p.id}</div>
                              <div style={{ marginTop: 6 }}>
                                <span className={`${styles.badge} ${p.enabled ? styles.badgeSuccess : styles.badgeMuted}`}>
                                  {p.enabled ? '实例已启用' : '实例未启用'}
                                </span>
                              </div>
                            </div>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleItem(draftPlugins, p.id, setDraftPlugins)}
                            />
                          </label>
                        )
                      })}
                    </div>
                  ) : (
                    <p className={styles.subtitle}>当前未检测到可扩展的第三方插件列表，可在下方手动添加 Remote 动作白名单。</p>
                  )}
                </div>

                {showKnowledgeBaseSection && (
                  <div className={styles.wbSection}>
                    <div className={styles.headerRow} style={{ marginBottom: 10 }}>
                      <div>
                        <h4 className={styles.wbSectionTitle}>
                          WeKnora 知识库空间授权（
                          {selectedUser.role === 'admin'
                            ? '管理员 · 全部空间可用'
                            : `已授权 ${draftKnowledgeBases.length}/${overview?.knowledgeBases?.length ?? 0} 个空间`}
                          ）
                        </h4>
                        <span className={styles.subtitle}>
                          {selectedUser.role === 'admin'
                            ? '系统管理员默认拥有全部 WeKnora 知识库空间的读写及插件配置权限。'
                            : '按最小权限原则：未勾选任何知识库空间时，该成员将无法查看、检索或问答任何知识库。'}
                        </span>
                      </div>
                      {selectedUser.role !== 'admin' && (overview?.knowledgeBases?.length ?? 0) > 0 && (
                        <div className={styles.btnRow}>
                          {(overview?.knowledgeBases?.length ?? 0) > 4 && (
                            <input
                              className={styles.wbSearch}
                              style={{ minWidth: 160, height: 28 }}
                              placeholder="搜索知识库名称…"
                              value={kbSearch}
                              onChange={(e) => setKbSearch(e.target.value)}
                            />
                          )}
                          <button
                            type="button"
                            className={styles.btn}
                            onClick={() => {
                              const allIds = filteredKnowledgeBases.map((kb) => kb.id)
                              setDraftKnowledgeBases(Array.from(new Set([...draftKnowledgeBases, ...allIds])))
                              if (allIds.length > 0 && weknoraPluginId && !draftPlugins.includes(weknoraPluginId)) {
                                setDraftPlugins([...draftPlugins, weknoraPluginId])
                              }
                            }}
                          >
                            全选当前
                          </button>
                          <button type="button" className={styles.btn} onClick={() => setDraftKnowledgeBases([])}>
                            清空授权
                          </button>
                        </div>
                      )}
                    </div>

                    {selectedUser.role !== 'admin' && (
                      <>
                        {filteredKnowledgeBases.length > 0 ? (
                          <div className={styles.wbPluginGrid}>
                            {filteredKnowledgeBases.map((kb) => {
                              const checked = draftKnowledgeBases.includes(kb.id)
                              return (
                                <label
                                  key={kb.id}
                                  className={`${styles.wbPluginCard} ${checked ? styles.wbPluginCardActive : ''}`}
                                  title={kb.description ? `${kb.name}\n${kb.description}` : kb.name}
                                >
                                  <div style={{ minWidth: 0, flex: 1 }}>
                                    <div className={styles.ellipsis} style={{ fontWeight: 600, fontSize: 12.5 }}>
                                      {kb.name}
                                    </div>
                                    <div className={`${styles.mono} ${styles.ellipsis}`}>{kb.id}</div>
                                    <div style={{ marginTop: 6, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                      {kb.type && (
                                        <span className={`${styles.badge} ${styles.badgeMuted}`}>
                                          {kb.type === 'faq' ? 'FAQ 库' : '文档库'}
                                        </span>
                                      )}
                                      {typeof kb.knowledgeCount === 'number' && (
                                        <span className={`${styles.badge} ${styles.badgeMuted}`}>
                                          {kb.knowledgeCount} 篇
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleKnowledgeBase(kb.id)}
                                  />
                                </label>
                              )
                            })}
                          </div>
                        ) : (
                          <p className={styles.subtitle}>
                            {overview?.weknoraAvailable
                              ? '未检测到可用知识库空间，请先在「设置 → WeKnora 知识库」完成服务地址与 API Key 配置。'
                              : '当前未连接到 WeKnora 知识库插件服务。'}
                          </p>
                        )}

                        <label
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 8,
                            marginTop: 12,
                            fontSize: 12.5,
                            cursor: 'pointer',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={draftWeknoraAllowWrite}
                            onChange={(e) => setDraftWeknoraAllowWrite(e.target.checked)}
                          />
                          <span>
                            允许在已授权知识库内写入（上传文件 / 网页导入 / 笔记入库 / 标签管理与删除；同时受全局只读保护约束）
                          </span>
                        </label>
                      </>
                    )}
                  </div>
                )}

                <div className={styles.wbSection}>
                  <div className={styles.field}>
                    <label>自定义开放的插件 Remote 动作（每行一条，格式 `namespace/method`，例如 `weknora/query`）</label>
                    <textarea
                      className={styles.textarea}
                      value={draftCustomPluginsText}
                      onChange={(e) => setDraftCustomPluginsText(e.target.value)}
                      placeholder="每行输入一条自定义插件 ID 或 Remote 动作名…"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className={styles.wbDetailCard}>请先在左侧选择一名成员</div>
            )}
          </div>
        )}

        {/* ===== 页签 5：登录页配置与自定义 CSS ===== */}
        {activeTab === 'login-page' && (
          <LoginPageSettingsTab
            initialConfig={overview?.loginPage ?? DEFAULT_LOGIN_PAGE_CONFIG}
            onSaved={(saved) => {
              setOverview((prev) => (prev ? { ...prev, loginPage: saved } : prev))
            }}
            onError={(msg) => {
              setNotice(null)
              setError(msg)
            }}
            onNotice={(msg) => {
              setError(null)
              setNotice(msg)
            }}
          />
        )}

        {/* ===== 页签 6：用户反馈 ===== */}
        {activeTab === 'feedback' && (
          <AdminFeedbackTab
            onOpenCountChange={setOpenFeedbackCount}
            onError={(msg) => {
              setNotice(null)
              setError(msg)
            }}
            onNotice={(msg) => {
              setError(null)
              setNotice(msg)
            }}
          />
        )}

        {/* ===== 页签 7：安全审计日志 ===== */}
        {activeTab === 'audit' && <AuditLogsTab logs={overview?.auditLogs ?? []} />}
      </div>

      {/* 固定定位的行内更多操作菜单（避免被 tableWrap 裁剪） */}
      {rowMenu && (
        <div
          className={styles.menuDropdownFixed}
          style={{ top: rowMenu.top, right: rowMenu.right }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className={styles.menuItem}
            onClick={() => {
              const target = rowMenu.user
              setRowMenu(null)
              setResetPwdUser(target)
              setResetPwdValue('')
            }}
          >
            重置密码
          </button>
          <button
            type="button"
            className={styles.menuItem}
            onClick={() => {
              const target = rowMenu.user
              setRowMenu(null)
              void handleRevoke(target)
            }}
          >
            强制下线
          </button>
          <button
            type="button"
            className={styles.menuItem}
            onClick={() => {
              const target = rowMenu.user
              setRowMenu(null)
              void handleToggleDisable(target)
            }}
          >
            {rowMenu.user.disabled ? '重新启用' : '禁用账号'}
          </button>
          <div className={styles.menuDivider} />
          <button
            type="button"
            className={`${styles.menuItem} ${styles.menuItemDanger}`}
            onClick={() => {
              const target = rowMenu.user
              setRowMenu(null)
              void handleDelete(target)
            }}
          >
            删除用户
          </button>
        </div>
      )}

      {/* 新增用户弹窗 */}
      {showCreateModal && (
        <div className={styles.overlayBackdrop}>
          <form className={styles.modalCard} onSubmit={(e) => void handleCreateUser(e)}>
            <div className={styles.headerRow}>
              <h3 className={styles.title}>新增成员账号</h3>
              <button type="button" className={`${styles.btn} ${styles.btnGhost}`} onClick={() => setShowCreateModal(false)}>
                关闭
              </button>
            </div>
            <p className={styles.subtitle}>支持一键套用权限模板，普通子用户默认分配独立隔离工作区。</p>

            <div className={styles.templateBar}>
              <span style={{ fontSize: 11.5, fontWeight: 600 }}>套用模板：</span>
              {PERMISSION_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  className={styles.btn}
                  style={{ height: 24, fontSize: 11 }}
                  onClick={() => applyTemplateToCreate(tpl)}
                >
                  {tpl.label}
                </button>
              ))}
            </div>

            <div className={styles.gridTwo}>
              <div className={styles.field}>
                <label>用户名 *</label>
                <input className={styles.input} value={newUsername} onChange={(e) => setNewUsername(e.target.value)} required minLength={2} placeholder="如 zhangsan" autoFocus />
              </div>
              <div className={styles.field}>
                <label>显示名称</label>
                <input className={styles.input} value={newDisplayName} onChange={(e) => setNewDisplayName(e.target.value)} placeholder="如 张三" />
              </div>
              <div className={styles.field}>
                <label>初始密码 * (至少 6 位)</label>
                <input className={styles.input} type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={6} />
              </div>
              <div className={styles.field}>
                <label>角色</label>
                <select className={styles.select} value={newRole} onChange={(e) => setNewRole(e.target.value as 'user' | 'admin')}>
                  <option value="user">普通子用户</option>
                  <option value="admin">管理员</option>
                </select>
              </div>
              <div className={styles.field}>
                <label>每日请求上限 (0=不限)</label>
                <input className={styles.input} type="number" min={0} value={newDailyReq} onChange={(e) => setNewDailyReq(e.target.value)} />
              </div>
              <div className={styles.field}>
                <label>每日 Token 上限 (0=不限)</label>
                <input className={styles.input} type="number" min={0} value={newDailyTok} onChange={(e) => setNewDailyTok(e.target.value)} />
              </div>
              <div className={styles.field}>
                <label>每月 Token 上限 (0=不限)</label>
                <input className={styles.input} type="number" min={0} value={newMonthlyTok} onChange={(e) => setNewMonthlyTok(e.target.value)} />
              </div>
              <div className={styles.field}>
                <label>账号有效期（留空永久）</label>
                <input className={styles.input} type="date" value={newExpiresDate} onChange={(e) => setNewExpiresDate(e.target.value)} />
              </div>
            </div>
            <label className={styles.checkItem}>
              <input type="checkbox" checked={newAllowShell} onChange={(e) => setNewAllowShell(e.target.checked)} />
              允许使用本地 Shell / Terminal 工具（高危，建议仅对受信任研发开放）
            </label>
            <div className={styles.btnRow} style={{ justifyContent: 'flex-end' }}>
              <button type="button" className={styles.btn} onClick={() => setShowCreateModal(false)}>
                取消
              </button>
              <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={submitting}>
                {submitting ? '创建中…' : '确认创建'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 重置密码弹窗 */}
      {resetPwdUser && (
        <div className={styles.overlayBackdrop}>
          <form className={styles.modalCard} style={{ maxWidth: 400 }} onSubmit={(e) => void handleResetPassword(e)}>
            <div className={styles.headerRow}>
              <h3 className={styles.title}>重置登录密码</h3>
              <button type="button" className={`${styles.btn} ${styles.btnGhost}`} onClick={() => setResetPwdUser(null)}>
                关闭
              </button>
            </div>
            <p className={styles.subtitle}>
              目标账号：{resetPwdUser.displayName} ({resetPwdUser.username})。重置后将自动踢下线旧会话。
            </p>
            <div className={styles.field}>
              <label>新密码 *（至少 6 位）</label>
              <input
                className={styles.input}
                type="password"
                value={resetPwdValue}
                onChange={(e) => setResetPwdValue(e.target.value)}
                required
                minLength={6}
                autoFocus
              />
            </div>
            <div className={styles.btnRow} style={{ justifyContent: 'flex-end' }}>
              <button type="button" className={styles.btn} onClick={() => setResetPwdUser(null)}>
                取消
              </button>
              <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={submitting}>
                {submitting ? '提交中…' : '确认重置'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
