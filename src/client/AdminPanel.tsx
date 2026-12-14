import { useCallback, useEffect, useState } from 'react'
import {
  AUTH_CHANGED_EVENT,
  bootstrapAdmin,
  fetchAdminOverview,
  fetchAuthStatus,
  isDesktopTransport,
  loginWithPassword,
  setMultiTenancyEnabled,
  type AdminOverviewPayload,
  type AuthStatusPayload,
} from './api.ts'
import { DesktopUnsupportedNotice } from './DesktopUnsupportedNotice.tsx'
import styles from './styles.module.css'
import { AccountSettingsCard } from './UserBadge.tsx'

function formatCompact(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0'
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`
  return String(n)
}

/**
 * DSH 原生「设置 → 账号与多租户」精简面板：
 * - 未初始化 / 未登录时提供初始化与登录入口（兼容 Desktop 与 Web）
 * - 已登录时提供当前账号信息、改密、退出、全局多租户开关与核心指标摘要
 * - 完整的成员、权限、额度、插件、登录页配置与安全审计均收敛在左侧宽屏「多租户控制台」中
 */
export function AdminPanel() {
  const [authStatus, setAuthStatus] = useState<AuthStatusPayload | null>(null)
  const [overview, setOverview] = useState<AdminOverviewPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [initUsername, setInitUsername] = useState('admin')
  const [initDisplayName, setInitDisplayName] = useState('系统管理员')
  const [initPassword, setInitPassword] = useState('')
  const [initConfirm, setInitConfirm] = useState('')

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
      setNotice('管理员账号初始化成功')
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

  const handleToggleEnabled = async (nextEnabled: boolean) => {
    if (!nextEnabled && !window.confirm('确认暂停多租户权限隔离？暂停后将不再强制登录校验。')) return
    setSubmitting(true)
    setError(null)
    setNotice(null)
    try {
      await setMultiTenancyEnabled(nextEnabled)
      setNotice(nextEnabled ? '多租户权限隔离已启用' : '已暂停多租户权限拦截')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : '切换启用状态失败')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading && !authStatus) {
    return <div className={styles.panel}>正在加载账号与多租户状态…</div>
  }

  if (authStatus?.desktopUnsupported) {
    return (
      <div className={styles.panel}>
        <DesktopUnsupportedNotice />
      </div>
    )
  }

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
          <div className={styles.btnRow} style={{ marginTop: 14 }}>
            <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={submitting}>
              {submitting ? '初始化中…' : '创建管理员并启用多租户'}
            </button>
          </div>
        </form>
      </div>
    )
  }

  if (!authStatus?.authenticated) {
    return (
      <div className={styles.panel}>
        <div>
          <h2 className={styles.title}>多租户账号登录</h2>
          <p className={styles.subtitle}>请输入账号密码以登录当前多租户实例。</p>
        </div>
        {error && <div className={styles.bannerError}>{error}</div>}
        <form className={styles.card} onSubmit={(e) => void handleInlineLogin(e)}>
          <div className={styles.gridTwo}>
            <div className={styles.field}>
              <label>用户名</label>
              <input className={styles.input} value={initUsername} onChange={(e) => setInitUsername(e.target.value)} required />
            </div>
            <div className={styles.field}>
              <label>密码</label>
              <input className={styles.input} type="password" value={initPassword} onChange={(e) => setInitPassword(e.target.value)} required />
            </div>
          </div>
          <div className={styles.btnRow} style={{ marginTop: 14 }}>
            <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={submitting}>
              {submitting ? '登录中…' : '登录'}
            </button>
          </div>
        </form>
      </div>
    )
  }

  // 普通子用户
  if (authStatus.user?.role !== 'admin') {
    const me = authStatus.user
    return (
      <div className={styles.panel}>
        <AccountSettingsCard user={me} />
        <div className={styles.card}>
          <strong style={{ display: 'block', marginBottom: 8 }}>当前账号配额与权限</strong>
          <div className={styles.chipRow}>
            <span className={styles.miniChip}>Shell：{me?.allowShell ? '允许' : '禁用'}</span>
            <span className={styles.miniChip}>
              模型：{!me || me.allowedModels.length === 0 ? '全部可用' : `${me.allowedModels.length} 个白名单`}
            </span>
            {me && (
              <span className={styles.miniChip}>
                知识库：{(me.allowedKnowledgeBases?.length ?? 0) === 0 ? '未授权' : `${me.allowedKnowledgeBases?.length ?? 0} 个空间`}
              </span>
            )}
            <span className={styles.miniChip}>
              日请求：{me?.quota.dailyRequests ? `${me.quota.dailyRequests} 次` : '不限'}
            </span>
            <span className={styles.miniChip}>
              月 Token：{me?.quota.monthlyTokens ? formatCompact(me.quota.monthlyTokens) : '不限'}
            </span>
          </div>
          <p className={styles.subtitle} style={{ marginTop: 10 }}>
            普通子用户无权修改全局多租户配置，如需调整模型、配额或插件范围，请联系系统管理员。
          </p>
        </div>
      </div>
    )
  }

  // 管理员：精简摘要 + 全局开关 + 控制台引导
  const users = overview?.users ?? []
  const todayRequests = users.reduce((sum, u) => sum + (u.usage?.daily.requests ?? 0), 0)
  const monthlyTokens = users.reduce((sum, u) => sum + (u.usage?.monthlyTokens ?? 0), 0)
  const enabled = overview?.config.enabled ?? false

  return (
    <div className={styles.panel}>
      <AccountSettingsCard user={authStatus.user} />

      {error && <div className={styles.bannerError}>{error}</div>}
      {notice && <div className={styles.bannerOk}>{notice}</div>}

      <div className={styles.card}>
        <div className={styles.headerRow} style={{ flexWrap: 'nowrap' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <strong style={{ fontSize: 13.5 }}>多租户全局权限隔离</strong>
              <span className={`${styles.badge} ${enabled ? styles.badgeSuccess : styles.badgeDanger}`}>
                {enabled ? '已启用' : '已暂停'}
              </span>
            </div>
            <p className={styles.subtitle}>
              {enabled
                ? '已开启账号登录、工作区隔离、工具拦截与 API 配额管控。'
                : '当前处于暂停状态，子用户将继承管理员权限。生产环境请保持开启。'}
            </p>
          </div>
          <button
            type="button"
            className={`${styles.btn} ${enabled ? '' : styles.btnPrimary}`}
            style={{ flexShrink: 0 }}
            onClick={() => void handleToggleEnabled(!enabled)}
            disabled={submitting}
          >
            {enabled ? '暂停隔离' : '立即启用'}
          </button>
        </div>

        <div className={styles.grid} style={{ marginTop: 14 }}>
          <div className={styles.wbStatCard}>
            <span className={styles.wbStatLabel}>成员总数</span>
            <span className={styles.wbStatValue}>{users.length}</span>
            <span className={styles.wbStatSub}>
              启用 {users.filter((u) => !u.disabled).length} 人
            </span>
          </div>
          <div className={styles.wbStatCard}>
            <span className={styles.wbStatLabel}>今日调用</span>
            <span className={styles.wbStatValue}>{formatCompact(todayRequests)} 次</span>
            <span className={styles.wbStatSub}>本月 {formatCompact(monthlyTokens)} tok</span>
          </div>
          <div className={styles.wbStatCard}>
            <span className={styles.wbStatLabel}>可分配资源</span>
            <span className={styles.wbStatValue}>
              {overview?.models.length ?? 0} / {overview?.plugins.length ?? 0}
            </span>
            <span className={styles.wbStatSub}>模型数 / 插件数</span>
          </div>
        </div>
      </div>

      <div className={styles.bannerInfo}>
        成员管理、权限模板、API 白名单、登录页自定义 CSS 及安全审计日志已集中至左侧导航栏的
        <strong>「多租户控制台」</strong>宽屏工作台，关闭此设置弹窗后即可直接使用。
      </div>
    </div>
  )
}
