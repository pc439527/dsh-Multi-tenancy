import { useEffect, useState } from 'react'
import { AUTH_CHANGED_EVENT, fetchAuthStatus, type AuthStatusPayload } from './api.ts'
import styles from './styles.module.css'
import { AccountSettingsCard } from './UserBadge.tsx'

export function SetupCard() {
  const [status, setStatus] = useState<AuthStatusPayload | null>(null)

  useEffect(() => {
    const refresh = () => {
      void fetchAuthStatus()
        .then(setStatus)
        .catch(() => {})
    }
    refresh()
    window.addEventListener(AUTH_CHANGED_EVENT, refresh)
    return () => {
      window.removeEventListener(AUTH_CHANGED_EVENT, refresh)
    }
  }, [])

  if (!status) return null

  if (status.needsBootstrap) {
    return (
      <div className={styles.card}>
        <div className={styles.headerRow}>
          <div>
            <strong>多租户权限管控（待初始化）</strong>
            <p className={styles.subtitle}>
              尚未创建管理员账号（当前不拦截现有连接）。请前往「设置 → 账号与多租户」完成管理员初始化。
            </p>
          </div>
          <span className={`${styles.badge} ${styles.badgeMuted}`}>待初始化</span>
        </div>
      </div>
    )
  }

  if (status.authenticated && status.user) {
    return (
      <AccountSettingsCard
        user={status.user}
        description={
          status.user.role === 'admin'
            ? `账号：${status.user.username} · 多租户管控${status.enabled ? '已启用' : '已暂停'}，可在左侧「多租户控制台」管理成员与登录页`
            : `账号：${status.user.username} · 由管理员统一托管模型与权限`
        }
      />
    )
  }

  return null
}
