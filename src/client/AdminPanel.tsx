import { useCallback, useEffect, useState } from 'react'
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
import { AccountSettingsCard } from './UserBadge.tsx'

export function AdminPanel() {
  const [authStatus, setAuthStatus] = useState<AuthStatusPayload | null>(null)
  const [overview, setOverview] = useState<AdminOverviewPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [editingUserId, setEditingUserId] = useState<string | null>(null)

  // 初始化管理员 / 登录表单状态
  const [initUsername, setInitUsername] = useState('admin')
  const [initDisplayName, setInitDisplayName] = useState('系统管理员')
  const [initPassword, setInitPassword] = useState('')
  const [initConfirm, setInitConfirm] = useState('')

  // 新增用户表单状态
  const [newUsername, setNewUsername] = useState('')
  const [newDisplayName, setNewDisplayName] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newRole, setNewRole] = useState<'user' | 'admin'>('user')
  const [newAllowShell, setNewAllowShell] = useState(false)
  const [newDailyReq, setNewDailyReq] = useState('0')
  const [newDailyTok, setNewDailyTok] = useState('0')
  const [newMonthlyTok, setNewMonthlyTok] = useState('0')
  const [submitting, setSubmitting] = useState(false)

  // 编辑用户权限状态
  const [editModels, setEditModels] = useState<string[]>([])
  const [editPlugins, setEditPlugins] = useState<string[]>([])
  const [editDeniedTools, setEditDeniedTools] = useState<string[]>([])
  const [editAllowShell, setEditAllowShell] = useState(false)
  const [editDailyReq, setEditDailyReq] = useState('0')
  const [editDailyTok, setEditDailyTok] = useState('0')
  const [editMonthlyTok, setEditMonthlyTok] = useState('0')
  const [editNewPassword, setEditNewPassword] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const status = await fetchAuthStatus()
      setAuthStatus(status)
      if (status.authenticated && status.user?.role === 'admin') {
        const data = await fetchAdminOverview()
        setOverview(data)
      } else {
        setOverview(null)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载多租户状态失败')
    } finally {
      setLoading(false)
    }
  }, [])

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
      setNotice('管理员账号初始化成功，正在刷新多租户控制台…')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : '初始化失败')
    } finally {
      setSubmitting(false)
    }
  }

  const handleInlineLogin = async (e: React.FormEvent) => {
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

  if (loading && !authStatus) {
    return <div className={styles.panel}>正在加载多租户状态…</div>
  }

  // 场景 1：尚未初始化管理员 -> 直接在设置页提供初始化表单（Web 与 Desktop 通用）
  if (authStatus?.needsBootstrap) {
    return (
      <div className={styles.panel}>
        <div>
          <h2 className={styles.title}>多租户权限管控 · 首次初始化</h2>
          <p className={styles.subtitle}>
            尚未创建管理员账号。初始化完成前不会拦截现有连接；创建管理员后，系统将启用账号密码登录与会话隔离。
          </p>
        </div>
        {error && <div className={styles.bannerError}>{error}</div>}
        {notice && <div className={styles.bannerOk}>{notice}</div>}
        <form className={styles.card} onSubmit={(e) => void handleBootstrap(e)}>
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
          <div className={styles.btnRow} style={{ marginTop: 12 }}>
            <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={submitting}>
              {submitting ? '初始化中…' : '创建管理员并启用多租户'}
            </button>
          </div>
        </form>
      </div>
    )
  }

  // 场景 2：已初始化但当前未登录多租户账号
  if (!authStatus?.authenticated) {
    return (
      <div className={styles.panel}>
        <div>
          <h2 className={styles.title}>多租户账号登录</h2>
          <p className={styles.subtitle}>请输入管理员账号密码以管理子用户与权限。</p>
        </div>
        {error && <div className={styles.bannerError}>{error}</div>}
        <form className={styles.card} onSubmit={(e) => void handleInlineLogin(e)}>
          <div className={styles.grid}>
            <div className={styles.field}>
              <label>用户名</label>
              <input className={styles.input} value={initUsername} onChange={(e) => setInitUsername(e.target.value)} required />
            </div>
            <div className={styles.field}>
              <label>密码</label>
              <input className={styles.input} type="password" value={initPassword} onChange={(e) => setInitPassword(e.target.value)} required />
            </div>
          </div>
          <div className={styles.btnRow} style={{ marginTop: 12 }}>
            <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={submitting}>
              {submitting ? '登录中…' : '登录'}
            </button>
          </div>
        </form>
      </div>
    )
  }

  // 场景 3：普通子用户展示自己的账号卡片（改密 / 退出登录）与只读提示
  if (authStatus.user?.role !== 'admin') {
    return (
      <div className={styles.panel}>
        <AccountSettingsCard user={authStatus.user} />
        <div className={styles.card}>
          <strong>权限说明</strong>
          <p className={styles.subtitle}>
            普通子用户无权修改全局多租户与插件权限配置，如需调整可用模型、配额或插件范围，请联系系统管理员。
          </p>
        </div>
      </div>
    )
  }

  const startEdit = (u: ClientTenantUser) => {
    setEditingUserId(u.id)
    setEditModels([...u.allowedModels])
    setEditPlugins([...u.allowedPlugins])
    setEditDeniedTools([...u.deniedTools])
    setEditAllowShell(u.allowShell)
    setEditDailyReq(String(u.quota.dailyRequests))
    setEditDailyTok(String(u.quota.dailyTokens))
    setEditMonthlyTok(String(u.quota.monthlyTokens))
    setEditNewPassword('')
    setNotice(null)
    setError(null)
  }

  const toggleInList = (list: string[], item: string, setter: (next: string[]) => void) => {
    if (list.includes(item)) setter(list.filter((x) => x !== item))
    else setter([...list, item])
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    setNotice(null)
    try {
      await createTenantUser({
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
      setNewUsername('')
      setNewDisplayName('')
      setNewPassword('')
      setNewRole('user')
      setNewAllowShell(false)
      setNotice('用户创建成功，已自动生成隔离工作区')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : '创建失败')
    } finally {
      setSubmitting(false)
    }
  }

  const handleSaveEdit = async (userId: string) => {
    setSubmitting(true)
    setError(null)
    setNotice(null)
    try {
      await updateTenantUser(userId, {
        allowShell: editAllowShell,
        allowedModels: editModels,
        allowedPlugins: editPlugins,
        deniedTools: editDeniedTools,
        ...(editNewPassword.trim() ? { password: editNewPassword.trim() } : {}),
        quota: {
          dailyRequests: Math.max(0, Number(editDailyReq) || 0),
          dailyTokens: Math.max(0, Number(editDailyTok) || 0),
          monthlyTokens: Math.max(0, Number(editMonthlyTok) || 0),
        },
      })
      setEditingUserId(null)
      setNotice('用户权限与配额已保存并实时生效')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败')
    } finally {
      setSubmitting(false)
    }
  }

  const handleToggleDisable = async (u: ClientTenantUser) => {
    setError(null)
    setNotice(null)
    try {
      await updateTenantUser(u.id, { disabled: !u.disabled })
      setNotice(u.disabled ? `已重新启用 ${u.username}` : `已禁用并强制下线 ${u.username}`)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败')
    }
  }

  const handleRevoke = async (u: ClientTenantUser) => {
    setError(null)
    try {
      await revokeTenantUser(u.id)
      setNotice(`已吊销 ${u.username} 的全部登录会话`)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败')
    }
  }

  const handleDelete = async (u: ClientTenantUser) => {
    if (!window.confirm(`确认删除用户 "${u.username}"？其历史会话文件将保留在磁盘但无法再登录。`)) return
    setError(null)
    try {
      await deleteTenantUser(u.id)
      setNotice(`已删除用户 ${u.username}`)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败')
    }
  }

  const handleToggleEnabled = async (nextEnabled: boolean) => {
    setSubmitting(true)
    setError(null)
    setNotice(null)
    try {
      await setMultiTenancyEnabled(nextEnabled)
      setNotice(
        nextEnabled
          ? '多租户权限隔离已实时启用！子用户刷新页面后将严格按个人工作区、会话与权限隔离。'
          : '已暂停多租户权限拦截（当前所有访问回退为原生模式）。',
      )
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : '切换启用状态失败')
    } finally {
      setSubmitting(false)
    }
  }

  const editingUser = overview?.users.find((u) => u.id === editingUserId)

  return (
    <div className={styles.panel}>
      <AccountSettingsCard user={authStatus.user} />

      <div className={styles.headerRow}>
        <div>
          <h2 className={styles.title}>多租户与权限管理</h2>
          <p className={styles.subtitle}>
            集中管理子用户账号、会话与工作区隔离、插件/工具授权以及统一模型 API 配额
          </p>
        </div>
        <div className={styles.btnRow}>
          {overview && (
            <button
              type="button"
              className={`${styles.btn} ${overview.config.enabled ? '' : styles.btnPrimary}`}
              onClick={() => void handleToggleEnabled(!overview.config.enabled)}
              disabled={submitting}
            >
              {overview.config.enabled ? '暂停隔离' : '立即启用多租户隔离'}
            </button>
          )}
          <button type="button" className={styles.btn} onClick={() => void load()} disabled={loading}>
            {loading ? '刷新中…' : '刷新数据'}
          </button>
        </div>
      </div>

      {overview && !overview.config.enabled && (
        <div className={styles.bannerError}>
          <div className={styles.headerRow}>
            <span>
              <strong>多租户权限隔离当前处于【未启用】状态（enabled: false）</strong>：
              子用户此时仍继承管理员完整权限，可看到全部工作区、会话和插件。请点击右侧按钮立即启用。
            </span>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnPrimary}`}
              onClick={() => void handleToggleEnabled(true)}
              disabled={submitting}
            >
              立即启用
            </button>
          </div>
        </div>
      )}

      {error && <div className={styles.bannerError}>{error}</div>}
      {notice && <div className={styles.bannerOk}>{notice}</div>}

      {/* 新增用户 */}
      <form className={styles.card} onSubmit={(e) => void handleCreate(e)}>
        <div className={styles.headerRow} style={{ marginBottom: 10 }}>
          <strong>新增用户</strong>
          <span className={styles.subtitle}>普通子用户默认禁用本地 Shell 工具并分配独立工作区目录</span>
        </div>
        <div className={styles.grid}>
          <div className={styles.field}>
            <label>用户名 *</label>
            <input
              className={styles.input}
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              placeholder="如 zhangsan"
              required
              minLength={2}
            />
          </div>
          <div className={styles.field}>
            <label>显示名称</label>
            <input
              className={styles.input}
              value={newDisplayName}
              onChange={(e) => setNewDisplayName(e.target.value)}
              placeholder="如 张三"
            />
          </div>
          <div className={styles.field}>
            <label>初始密码 * (≥6位)</label>
            <input
              className={styles.input}
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              minLength={6}
            />
          </div>
          <div className={styles.field}>
            <label>角色</label>
            <select
              className={styles.select}
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as 'user' | 'admin')}
            >
              <option value="user">普通子用户</option>
              <option value="admin">管理员</option>
            </select>
          </div>
          <div className={styles.field}>
            <label>每日请求配额 (0=不限)</label>
            <input className={styles.input} type="number" min={0} value={newDailyReq} onChange={(e) => setNewDailyReq(e.target.value)} />
          </div>
          <div className={styles.field}>
            <label>每日 Token 配额 (0=不限)</label>
            <input className={styles.input} type="number" min={0} value={newDailyTok} onChange={(e) => setNewDailyTok(e.target.value)} />
          </div>
          <div className={styles.field}>
            <label>每月 Token 配额 (0=不限)</label>
            <input className={styles.input} type="number" min={0} value={newMonthlyTok} onChange={(e) => setNewMonthlyTok(e.target.value)} />
          </div>
        </div>
        <div className={styles.headerRow} style={{ marginTop: 12 }}>
          <label className={styles.checkItem}>
            <input type="checkbox" checked={newAllowShell} onChange={(e) => setNewAllowShell(e.target.checked)} />
            允许使用本地 Shell/终端工具（高危，建议仅对受信任研发开放）
          </label>
          <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={submitting}>
            {submitting ? '创建中…' : '创建用户'}
          </button>
        </div>
      </form>

      {/* 用户列表 */}
      <div className={styles.card}>
        <strong style={{ display: 'block', marginBottom: 10 }}>
          账号列表（共 {overview?.users.length ?? 0} 人）
        </strong>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>用户</th>
                <th>角色 / 状态</th>
                <th>会话数</th>
                <th>Shell 权限</th>
                <th>模型限制</th>
                <th>今日 / 本月用量</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {(overview?.users ?? []).map((u) => (
                <tr key={u.id}>
                  <td>
                    <div><strong>{u.displayName}</strong></div>
                    <div className={styles.subtitle}>{u.username}</div>
                  </td>
                  <td>
                    <span className={`${styles.badge} ${u.role === 'admin' ? '' : styles.badgeMuted}`}>
                      {u.role === 'admin' ? '管理员' : '子用户'}
                    </span>{' '}
                    {u.disabled && <span className={`${styles.badge} ${styles.badgeDanger}`}>已禁用</span>}
                  </td>
                  <td>{u.sessionCount ?? 0}</td>
                  <td>{u.allowShell ? '允许' : '禁用'}</td>
                  <td>{u.allowedModels.length === 0 ? '全部模型' : `${u.allowedModels.length} 个模型`}</td>
                  <td>
                    {u.usage ? `${u.usage.daily.requests} 次 / ${u.usage.daily.totalTokens} tok (月 ${u.usage.monthlyTokens})` : '-'}
                  </td>
                  <td>
                    <div className={styles.btnRow}>
                      <button type="button" className={styles.btn} onClick={() => startEdit(u)}>
                        权限与配额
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
            </tbody>
          </table>
        </div>
      </div>

      {/* 编辑指定用户权限与配额 */}
      {editingUser && overview && (
        <div className={styles.card}>
          <div className={styles.headerRow} style={{ marginBottom: 12 }}>
            <strong>编辑权限与 API 分配：{editingUser.displayName} ({editingUser.username})</strong>
            <button type="button" className={styles.btn} onClick={() => setEditingUserId(null)}>
              取消
            </button>
          </div>

          <div className={styles.grid} style={{ marginBottom: 12 }}>
            <div className={styles.field}>
              <label>重置密码（留空不修改）</label>
              <input
                className={styles.input}
                type="password"
                value={editNewPassword}
                onChange={(e) => setEditNewPassword(e.target.value)}
                placeholder="输入新密码 (≥6位)"
              />
            </div>
            <div className={styles.field}>
              <label>每日请求上限 (0=不限)</label>
              <input className={styles.input} type="number" min={0} value={editDailyReq} onChange={(e) => setEditDailyReq(e.target.value)} />
            </div>
            <div className={styles.field}>
              <label>每日 Token 上限 (0=不限)</label>
              <input className={styles.input} type="number" min={0} value={editDailyTok} onChange={(e) => setEditDailyTok(e.target.value)} />
            </div>
            <div className={styles.field}>
              <label>每月 Token 上限 (0=不限)</label>
              <input className={styles.input} type="number" min={0} value={editMonthlyTok} onChange={(e) => setEditMonthlyTok(e.target.value)} />
            </div>
          </div>

          <div style={{ marginBottom: 12 }}>
            <label className={styles.checkItem}>
              <input type="checkbox" checked={editAllowShell} onChange={(e) => setEditAllowShell(e.target.checked)} />
              <strong>允许本地 Shell / Terminal 工具</strong>
            </label>
          </div>

          {overview.models.length > 0 && (
            <div style={{ marginBottom: 12 }}>
              <strong>可用模型白名单</strong>
              <span className={styles.subtitle}>（不勾选任何项表示允许全部已配置模型）</span>
              <div className={styles.checkGrid}>
                {overview.models.map((m) => (
                  <label key={m.id} className={styles.checkItem}>
                    <input
                      type="checkbox"
                      checked={editModels.includes(m.id)}
                      onChange={() => toggleInList(editModels, m.id, setEditModels)}
                    />
                    {m.label}
                  </label>
                ))}
              </div>
            </div>
          )}

          {overview.tools.length > 0 && (
            <div style={{ marginBottom: 12 }}>
              <strong>禁用特定工具（勾选即对该用户隐藏并拦截）</strong>
              <div className={styles.checkGrid}>
                {overview.tools.map((t) => (
                  <label key={t.name} className={styles.checkItem}>
                    <input
                      type="checkbox"
                      checked={editDeniedTools.includes(t.name)}
                      onChange={() => toggleInList(editDeniedTools, t.name, setEditDeniedTools)}
                    />
                    {t.name}
                    {t.highRisk ? ' (高危)' : ''}
                  </label>
                ))}
              </div>
            </div>
          )}

          {overview.plugins.length > 0 && (
            <div style={{ marginBottom: 12 }}>
              <strong>允许使用的扩展插件</strong>
              <div className={styles.checkGrid}>
                {overview.plugins.map((p) => (
                  <label key={p.id} className={styles.checkItem}>
                    <input
                      type="checkbox"
                      checked={editPlugins.includes(p.id)}
                      onChange={() => toggleInList(editPlugins, p.id, setEditPlugins)}
                    />
                    {p.name}
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className={styles.btnRow}>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnPrimary}`}
              onClick={() => void handleSaveEdit(editingUser.id)}
              disabled={submitting}
            >
              {submitting ? '保存中…' : '保存更改'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
