import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AUTH_CHANGED_EVENT,
  bootstrapAdmin,
  createTenantUser,
  deleteTenantUser,
  fetchAdminOverview,
  fetchAuthStatus,
  isDesktopTransport,
  loginWithPassword,
  revokeTenantUser,
  setMultiTenancyEnabled,
  updateTenantUser,
  type AdminOverviewPayload,
  type AuthStatusPayload,
  type ClientTenantUser,
} from './api.ts'
import styles from './styles.module.css'

type WorkbenchTab = 'users' | 'permissions' | 'quotas' | 'plugins'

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

export function TenantWorkbench() {
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('users')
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

  // 用户列表筛选
  const [searchQuery, setSearchQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'user'>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'disabled'>('all')

  // 新增用户弹窗
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [newUsername, setNewUsername] = useState('')
  const [newDisplayName, setNewDisplayName] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newRole, setNewRole] = useState<'user' | 'admin'>('user')
  const [newAllowShell, setNewAllowShell] = useState(false)
  const [newDailyReq, setNewDailyReq] = useState('0')
  const [newDailyTok, setNewDailyTok] = useState('0')
  const [newMonthlyTok, setNewMonthlyTok] = useState('0')

  // 重置密码弹窗
  const [resetPwdUser, setResetPwdUser] = useState<ClientTenantUser | null>(null)
  const [resetPwdValue, setResetPwdValue] = useState('')

  // 左右分栏选中用户（供权限、额度、插件三个页签复用）
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null)
  const [pickerSearch, setPickerSearch] = useState('')

  // 选中用户的草稿编辑态
  const [draftRole, setDraftRole] = useState<'admin' | 'user'>('user')
  const [draftAllowShell, setDraftAllowShell] = useState(false)
  const [draftDeniedTools, setDraftDeniedTools] = useState<string[]>([])
  const [draftAllowedToolsText, setDraftAllowedToolsText] = useState('')
  const [draftModels, setDraftModels] = useState<string[]>([])
  const [draftDailyReq, setDraftDailyReq] = useState('0')
  const [draftDailyTok, setDraftDailyTok] = useState('0')
  const [draftMonthlyTok, setDraftMonthlyTok] = useState('0')
  const [draftPlugins, setDraftPlugins] = useState<string[]>([])
  const [draftCustomPluginsText, setDraftCustomPluginsText] = useState('')

  const syncDraftFromUser = useCallback(
    (u: ClientTenantUser | undefined, installedPluginIds: Set<string>) => {
      if (!u) return
      setDraftRole(u.role)
      setDraftAllowShell(u.allowShell)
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

  const installedPluginIds = useMemo(
    () => new Set((overview?.plugins ?? []).map((p) => p.id)),
    [overview?.plugins],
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

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return (overview?.users ?? []).filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false
      if (statusFilter === 'active' && u.disabled) return false
      if (statusFilter === 'disabled' && !u.disabled) return false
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
    const map = new Map<string, AdminOverviewPayload['tools']>()
    for (const tool of overview?.tools ?? []) {
      const key = tool.category || '其他工具'
      const arr = map.get(key) ?? []
      arr.push(tool)
      map.set(key, arr)
    }
    return [...map.entries()]
  }, [overview?.tools])

  const stats = useMemo(() => {
    const users = overview?.users ?? []
    const activeCount = users.filter((u) => !u.disabled).length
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
        deniedTools: [],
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
      setNewDailyReq('0')
      setNewDailyTok('0')
      setNewMonthlyTok('0')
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
        deniedTools: draftDeniedTools,
        allowedTools: parseListInput(draftAllowedToolsText),
      })
      setNotice(`已保存 ${selectedUser.displayName} 的角色与工具权限`)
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

  const handleSavePlugins = async () => {
    if (!selectedUser) return
    setSubmitting(true)
    setError(null)
    setNotice(null)
    try {
      const merged = Array.from(new Set([...draftPlugins, ...parseListInput(draftCustomPluginsText)]))
      await updateTenantUser(selectedUser.id, {
        allowedPlugins: merged,
      })
      setNotice(`已保存 ${selectedUser.displayName} 的插件开放范围`)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存插件权限失败')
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

  if (authStatus?.needsBootstrap) {
    return (
      <div className={styles.workbench}>
        <div className={styles.wbHeader}>
          <div className={styles.wbBrand}>多租户控制台 · 首次初始化</div>
        </div>
        <div className={styles.wbBody}>
          <div style={{ maxWidth: 560 }}>
            <h2 className={styles.title}>初始化系统管理员</h2>
            <p className={styles.subtitle}>
              初始化完成前不会拦截现有连接；创建管理员后，即可在本控制台集中管理用户、权限、API 额度与插件开放范围。
            </p>
            {error && <div className={styles.bannerError} style={{ marginTop: 12 }}>{error}</div>}
            <form className={styles.card} style={{ marginTop: 12 }} onSubmit={(e) => void handleBootstrap(e)}>
              <div className={styles.grid}>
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
              <div className={styles.btnRow} style={{ marginTop: 14 }}>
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
          <div style={{ maxWidth: 420 }}>
            <h2 className={styles.title}>登录多租户控制台</h2>
            <p className={styles.subtitle}>请使用管理员账号登录以管理用户、工具权限、API 额度与插件范围。</p>
            {error && <div className={styles.bannerError} style={{ marginTop: 12 }}>{error}</div>}
            <form className={styles.card} style={{ marginTop: 12 }} onSubmit={(e) => void handleLogin(e)}>
              <div className={styles.field} style={{ marginBottom: 10 }}>
                <label>用户名</label>
                <input className={styles.input} value={initUsername} onChange={(e) => setInitUsername(e.target.value)} required />
              </div>
              <div className={styles.field} style={{ marginBottom: 14 }}>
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

  // 普通子用户视图：只读展示自己的配额与授权范围
  if (authStatus.user?.role !== 'admin') {
    const me = authStatus.user
    return (
      <div className={styles.workbench}>
        <div className={styles.wbHeader}>
          <div className={styles.wbBrand}>我的账号与配额</div>
        </div>
        <div className={styles.wbBody}>
          <div className={styles.wbStats}>
            <div className={styles.wbStatCard}>
              <span className={styles.wbStatLabel}>当前账号</span>
              <span className={styles.wbStatValue}>{me?.displayName}</span>
              <span className={styles.wbStatSub}>{me?.username} · 普通子用户</span>
            </div>
            <div className={styles.wbStatCard}>
              <span className={styles.wbStatLabel}>本地 Shell 权限</span>
              <span className={styles.wbStatValue}>{me?.allowShell ? '已开放' : '已禁用'}</span>
              <span className={styles.wbStatSub}>由管理员统一管控</span>
            </div>
            <div className={styles.wbStatCard}>
              <span className={styles.wbStatLabel}>可用模型范围</span>
              <span className={styles.wbStatValue}>
                {!me || me.allowedModels.length === 0 ? '全部模型' : `${me.allowedModels.length} 个模型`}
              </span>
              <span className={styles.wbStatSub}>API 凭证由管理员统一托管</span>
            </div>
            <div className={styles.wbStatCard}>
              <span className={styles.wbStatLabel}>配额上限</span>
              <span className={styles.wbStatValue}>
                {me?.quota.dailyRequests ? `${me.quota.dailyRequests} 次/日` : '不限次数'}
              </span>
              <span className={styles.wbStatSub}>
                日 Token: {me?.quota.dailyTokens ? formatNumber(me.quota.dailyTokens) : '不限'} · 月 Token:{' '}
                {me?.quota.monthlyTokens ? formatNumber(me.quota.monthlyTokens) : '不限'}
              </span>
            </div>
          </div>
          {me?.workspaceDir && (
            <div className={styles.card}>
              <strong>专属隔离工作区</strong>
              <p className={styles.mono} style={{ margin: '6px 0 0' }}>{me.workspaceDir}</p>
            </div>
          )}
        </div>
      </div>
    )
  }

  // ===== 管理员主工作台 =====
  const renderUserPicker = (metaRenderer: (u: ClientTenantUser) => string) => (
    <div className={styles.wbUserList}>
      <div className={styles.wbUserListHeader}>
        <strong style={{ fontSize: 12 }}>选择成员（{pickerUsers.length}）</strong>
        <input
          className={styles.input}
          style={{ height: 28, fontSize: 12 }}
          placeholder="搜索用户名或姓名…"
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
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <span className={styles.wbAvatar}>{(u.displayName || u.username).slice(0, 1).toUpperCase()}</span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {u.displayName}
              </div>
              <div className={styles.subtitle}>{u.username} · {metaRenderer(u)}</div>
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
      {/* 顶部导航栏（参照 WeKnora 知识库工作台风格） */}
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
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'users'}
              className={`${styles.wbTab} ${activeTab === 'users' ? styles.wbTabActive : ''}`}
              onClick={() => setActiveTab('users')}
            >
              用户管理
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'permissions'}
              className={`${styles.wbTab} ${activeTab === 'permissions' ? styles.wbTabActive : ''}`}
              onClick={() => setActiveTab('permissions')}
            >
              权限与工具
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'quotas'}
              className={`${styles.wbTab} ${activeTab === 'quotas' ? styles.wbTabActive : ''}`}
              onClick={() => setActiveTab('quotas')}
            >
              API 与额度
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'plugins'}
              className={`${styles.wbTab} ${activeTab === 'plugins' ? styles.wbTabActive : ''}`}
              onClick={() => setActiveTab('plugins')}
            >
              插件开放范围
            </button>
          </div>
        </div>

        <div className={styles.btnRow}>
          {overview && (
            <button
              type="button"
              className={`${styles.btn} ${overview.config.enabled ? '' : styles.btnDanger}`}
              onClick={() => void handleToggleGlobalEnabled()}
              disabled={submitting}
              title="点击切换多租户全局拦截状态"
            >
              {overview.config.enabled ? '● 管控已启用' : '○ 管控已停用'}
            </button>
          )}
          <button
            type="button"
            className={`${styles.btn} ${styles.btnSuccess}`}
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

        {/* 顶部 KPI 概览 */}
        <div className={styles.wbStats}>
          <div className={styles.wbStatCard}>
            <span className={styles.wbStatLabel}>账号总数</span>
            <span className={styles.wbStatValue}>{stats.totalUsers}</span>
            <span className={styles.wbStatSub}>启用 {stats.activeCount} · 管理员 {stats.adminCount} · 子用户 {stats.normalCount}</span>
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
            <span className={styles.wbStatValue}>{stats.modelCount} 模型 / {stats.pluginCount} 插件</span>
            <span className={styles.wbStatSub}>按用户独立配置白名单</span>
          </div>
        </div>

        {/* ===== 页签 1：用户管理 ===== */}
        {activeTab === 'users' && (
          <div className={styles.card}>
            <div className={styles.wbToolbar} style={{ marginBottom: 12 }}>
              <div className={styles.btnRow}>
                <strong>成员列表（{filteredUsers.length}）</strong>
                <select
                  className={styles.select}
                  style={{ height: 28, fontSize: 12 }}
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value as 'all' | 'admin' | 'user')}
                >
                  <option value="all">全部角色</option>
                  <option value="admin">管理员</option>
                  <option value="user">普通子用户</option>
                </select>
                <select
                  className={styles.select}
                  style={{ height: 28, fontSize: 12 }}
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'disabled')}
                >
                  <option value="all">全部状态</option>
                  <option value="active">正常</option>
                  <option value="disabled">已禁用</option>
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
                    <th>会话数</th>
                    <th>Shell / 模型 / 插件</th>
                    <th>今日 / 本月用量</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span className={styles.wbAvatar}>{(u.displayName || u.username).slice(0, 1).toUpperCase()}</span>
                          <div>
                            <div><strong>{u.displayName}</strong></div>
                            <div className={styles.subtitle}>{u.username}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className={`${styles.badge} ${u.role === 'admin' ? '' : styles.badgeMuted}`}>
                          {u.role === 'admin' ? '管理员' : '子用户'}
                        </span>{' '}
                        {u.disabled && <span className={`${styles.badge} ${styles.badgeDanger}`}>已禁用</span>}
                      </td>
                      <td>
                        <div className={styles.mono} style={{ maxWidth: 200 }}>{u.workspaceDir || '默认隔离目录'}</div>
                      </td>
                      <td>{u.sessionCount ?? 0}</td>
                      <td>
                        <div style={{ fontSize: 11 }}>
                          Shell：{u.allowShell ? '允许' : '禁用'} · 模型：{u.allowedModels.length === 0 ? '全部' : `${u.allowedModels.length}个`} · 插件：
                          {u.allowedPlugins.length === 0 ? '默认' : `${u.allowedPlugins.length}个`}
                        </div>
                      </td>
                      <td>
                        <div>{u.usage ? `${u.usage.daily.requests} 次 / ${formatNumber(u.usage.daily.totalTokens)}` : '-'}</div>
                        <div className={styles.subtitle}>月 {formatNumber(u.usage?.monthlyTokens ?? 0)}</div>
                      </td>
                      <td>
                        <div className={styles.btnRow}>
                          <button type="button" className={styles.btn} onClick={() => jumpToUserTab(u, 'permissions')}>
                            权限
                          </button>
                          <button type="button" className={styles.btn} onClick={() => jumpToUserTab(u, 'quotas')}>
                            额度
                          </button>
                          <button type="button" className={styles.btn} onClick={() => jumpToUserTab(u, 'plugins')}>
                            插件
                          </button>
                          <button
                            type="button"
                            className={styles.btn}
                            onClick={() => {
                              setResetPwdUser(u)
                              setResetPwdValue('')
                            }}
                          >
                            改密
                          </button>
                          <button type="button" className={styles.btn} onClick={() => void handleRevoke(u)}>
                            踢下线
                          </button>
                          <button type="button" className={styles.btn} onClick={() => void handleToggleDisable(u)}>
                            {u.disabled ? '启用' : '禁用'}
                          </button>
                          <button type="button" className={`${styles.btn} ${styles.btnDanger}`} onClick={() => void handleDelete(u)}>
                            删除
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredUsers.length === 0 && (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: 24, opacity: 0.65 }}>
                        没有匹配的成员账号
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ===== 页签 2：权限与工具 ===== */}
        {activeTab === 'permissions' && (
          <div className={styles.wbSplit}>
            {renderUserPicker((u) => (u.allowShell ? 'Shell 开' : 'Shell 关'))}
            {selectedUser ? (
              <div className={styles.wbDetailCard}>
                <div className={styles.headerRow}>
                  <div>
                    <h3 className={styles.title}>{selectedUser.displayName} ({selectedUser.username}) · 权限与工具管控</h3>
                    <p className={styles.subtitle}>控制成员角色、本地终端/Shell 高危权限，以及具体工具的黑名单/白名单。</p>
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

                <div className={styles.grid}>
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
                    <label>本地 Shell / Terminal 权限</label>
                    <label className={styles.checkItem} style={{ height: 32 }}>
                      <input
                        type="checkbox"
                        checked={draftAllowShell}
                        onChange={(e) => setDraftAllowShell(e.target.checked)}
                      />
                      允许使用 bash / pwsh / terminal 等高危终端工具
                    </label>
                  </div>
                </div>

                {draftRole === 'admin' && (
                  <div className={styles.bannerOk}>
                    提示：管理员默认拥有全部工具权限（显式黑名单除外）。
                  </div>
                )}

                <div>
                  <div className={styles.headerRow}>
                    <h4 className={styles.wbSectionTitle}>禁用工具黑名单（勾选即对该用户隐藏并强制拦截）</h4>
                    <div className={styles.btnRow}>
                      <button
                        type="button"
                        className={styles.btn}
                        onClick={() =>
                          setDraftDeniedTools(
                            (overview?.tools ?? []).filter((t) => t.highRisk).map((t) => t.name),
                          )
                        }
                      >
                        一键禁用高危工具
                      </button>
                      <button type="button" className={styles.btn} onClick={() => setDraftDeniedTools([])}>
                        清空黑名单
                      </button>
                    </div>
                  </div>
                  {groupedTools.length > 0 ? (
                    groupedTools.map(([category, list]) => (
                      <div key={category} style={{ marginTop: 10 }}>
                        <div className={styles.subtitle} style={{ fontWeight: 600 }}>{category}</div>
                        <div className={styles.checkGrid}>
                          {list.map((t) => (
                            <label key={t.name} className={styles.checkItem} title={t.description}>
                              <input
                                type="checkbox"
                                checked={draftDeniedTools.includes(t.name)}
                                onChange={() => toggleItem(draftDeniedTools, t.name, setDraftDeniedTools)}
                              />
                              <span>{t.name}</span>
                              {t.highRisk && <span className={`${styles.badge} ${styles.badgeDanger}`}>高危</span>}
                            </label>
                          ))}
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className={styles.subtitle}>当前未检测到已注册工具目录。</p>
                  )}
                </div>

                <div className={styles.field}>
                  <label>工具白名单（可选，每行一个工具名或前缀通配如 `weknora_*`；留空表示允许除黑名单外的所有工具）</label>
                  <textarea
                    className={styles.input}
                    style={{ height: 76, padding: 8, fontFamily: 'inherit', resize: 'vertical' }}
                    value={draftAllowedToolsText}
                    onChange={(e) => setDraftAllowedToolsText(e.target.value)}
                    placeholder="例如：&#10;read_file&#10;weknora_*"
                  />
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
                    <h3 className={styles.title}>{selectedUser.displayName} ({selectedUser.username}) · API 模型与配额</h3>
                    <p className={styles.subtitle}>公司级 API Key 对子用户完全隐藏，在此按成员分配可用模型白名单及日/月消耗上限。</p>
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

                {/* 当前用量进度条 */}
                <div className={styles.wbStats}>
                  <div className={styles.wbStatCard}>
                    <span className={styles.wbStatLabel}>今日请求次数</span>
                    <span className={styles.wbStatValue}>
                      {selectedUser.usage?.daily.requests ?? 0}
                      <span style={{ fontSize: 12, fontWeight: 400, opacity: 0.7 }}>
                        {' '} / {Number(draftDailyReq) > 0 ? draftDailyReq : '不限'}
                      </span>
                    </span>
                    <div className={styles.wbProgressTrack}>
                      <div
                        className={progressClass(usageRatio(selectedUser.usage?.daily.requests ?? 0, Number(draftDailyReq) || 0))}
                        style={{ width: `${usageRatio(selectedUser.usage?.daily.requests ?? 0, Number(draftDailyReq) || 0)}%` }}
                      />
                    </div>
                  </div>
                  <div className={styles.wbStatCard}>
                    <span className={styles.wbStatLabel}>今日 Token 消耗</span>
                    <span className={styles.wbStatValue}>
                      {formatNumber(selectedUser.usage?.daily.totalTokens ?? 0)}
                      <span style={{ fontSize: 12, fontWeight: 400, opacity: 0.7 }}>
                        {' '} / {Number(draftDailyTok) > 0 ? formatNumber(Number(draftDailyTok)) : '不限'}
                      </span>
                    </span>
                    <div className={styles.wbProgressTrack}>
                      <div
                        className={progressClass(usageRatio(selectedUser.usage?.daily.totalTokens ?? 0, Number(draftDailyTok) || 0))}
                        style={{ width: `${usageRatio(selectedUser.usage?.daily.totalTokens ?? 0, Number(draftDailyTok) || 0)}%` }}
                      />
                    </div>
                  </div>
                  <div className={styles.wbStatCard}>
                    <span className={styles.wbStatLabel}>本月 Token 消耗</span>
                    <span className={styles.wbStatValue}>
                      {formatNumber(selectedUser.usage?.monthlyTokens ?? 0)}
                      <span style={{ fontSize: 12, fontWeight: 400, opacity: 0.7 }}>
                        {' '} / {Number(draftMonthlyTok) > 0 ? formatNumber(Number(draftMonthlyTok)) : '不限'}
                      </span>
                    </span>
                    <div className={styles.wbProgressTrack}>
                      <div
                        className={progressClass(usageRatio(selectedUser.usage?.monthlyTokens ?? 0, Number(draftMonthlyTok) || 0))}
                        style={{ width: `${usageRatio(selectedUser.usage?.monthlyTokens ?? 0, Number(draftMonthlyTok) || 0)}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* 配额数字设置 */}
                <div className={styles.grid}>
                  <div className={styles.field}>
                    <label>每日请求上限（0 = 不限）</label>
                    <input className={styles.input} type="number" min={0} value={draftDailyReq} onChange={(e) => setDraftDailyReq(e.target.value)} />
                  </div>
                  <div className={styles.field}>
                    <label>每日 Token 上限（0 = 不限）</label>
                    <input className={styles.input} type="number" min={0} value={draftDailyTok} onChange={(e) => setDraftDailyTok(e.target.value)} />
                  </div>
                  <div className={styles.field}>
                    <label>每月 Token 上限（0 = 不限）</label>
                    <input className={styles.input} type="number" min={0} value={draftMonthlyTok} onChange={(e) => setDraftMonthlyTok(e.target.value)} />
                  </div>
                </div>

                {/* 模型白名单 */}
                <div>
                  <div className={styles.headerRow} style={{ marginBottom: 8 }}>
                    <div>
                      <h4 className={styles.wbSectionTitle}>可用模型白名单</h4>
                      <span className={styles.subtitle}>不勾选任何模型时，表示允许使用管理员已配置的全部模型。</span>
                    </div>
                    <div className={styles.btnRow}>
                      <button
                        type="button"
                        className={styles.btn}
                        onClick={() => setDraftModels((overview?.models ?? []).map((m) => m.id))}
                      >
                        全选
                      </button>
                      <button type="button" className={styles.btn} onClick={() => setDraftModels([])}>
                        不限（清空）
                      </button>
                    </div>
                  </div>
                  {(overview?.models ?? []).length > 0 ? (
                    <div className={styles.wbPluginGrid}>
                      {(overview?.models ?? []).map((m) => {
                        const checked = draftModels.includes(m.id)
                        return (
                          <label
                            key={m.id}
                            className={`${styles.wbPluginCard} ${checked ? styles.wbPluginCardActive : ''}`}
                          >
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontWeight: 600, fontSize: 12 }}>{m.label}</div>
                              <div className={styles.mono}>{m.id}</div>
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
                    <p className={styles.subtitle}>暂未检测到可用模型，请先在「设置 → 模型 / AI 提供方」配置 API Key。</p>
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
            {renderUserPicker((u) =>
              u.allowedPlugins.length === 0 ? '未额外开放' : `${u.allowedPlugins.length} 项`,
            )}
            {selectedUser ? (
              <div className={styles.wbDetailCard}>
                <div className={styles.headerRow}>
                  <div>
                    <h3 className={styles.title}>{selectedUser.displayName} ({selectedUser.username}) · 插件开放范围</h3>
                    <p className={styles.subtitle}>选择向该成员开放的已安装扩展插件与 Remote 动作命名空间（如 WeKnora 知识库等）。</p>
                  </div>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnPrimary}`}
                    onClick={() => void handleSavePlugins()}
                    disabled={submitting}
                  >
                    {submitting ? '保存中…' : '保存插件开放范围'}
                  </button>
                </div>

                <div>
                  <div className={styles.headerRow} style={{ marginBottom: 8 }}>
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
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontWeight: 600, fontSize: 12 }}>{p.name}</div>
                              <div className={styles.mono}>{p.id}</div>
                              <div style={{ marginTop: 4 }}>
                                <span className={`${styles.badge} ${p.enabled ? '' : styles.badgeMuted}`}>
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

                <div className={styles.field}>
                  <label>自定义开放的插件 Remote 动作（每行一条，格式 `namespace/method`，例如 `weknora/query`）</label>
                  <textarea
                    className={styles.input}
                    style={{ height: 76, padding: 8, fontFamily: 'inherit', resize: 'vertical' }}
                    value={draftCustomPluginsText}
                    onChange={(e) => setDraftCustomPluginsText(e.target.value)}
                    placeholder="每行输入一条自定义插件 ID 或 Remote 动作名…"
                  />
                </div>
              </div>
            ) : (
              <div className={styles.wbDetailCard}>请先在左侧选择一名成员</div>
            )}
          </div>
        )}
      </div>

      {/* 新增用户弹窗 */}
      {showCreateModal && (
        <div className={styles.overlayBackdrop}>
          <form className={styles.modalCard} onSubmit={(e) => void handleCreateUser(e)}>
            <div className={styles.headerRow}>
              <h3 className={styles.title}>新增成员账号</h3>
              <button type="button" className={styles.btn} onClick={() => setShowCreateModal(false)}>
                关闭
              </button>
            </div>
            <p className={styles.subtitle}>普通子用户默认禁用本地 Shell 工具，并自动创建独立隔离工作区目录。</p>
            <div className={styles.grid}>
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
              <button type="button" className={styles.btn} onClick={() => setResetPwdUser(null)}>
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
