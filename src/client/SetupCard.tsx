import { useEffect, useState } from 'react'
import { AUTH_CHANGED_EVENT, fetchAuthStatus, type AuthStatusPayload } from './api.ts'
import { DesktopUnsupportedNotice } from './DesktopUnsupportedNotice.tsx'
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

  if (status.desktopUnsupported) {
    return <DesktopUnsupportedNotice compact />
  }

  if (status.needsBootstrap) {
    return (
      <div className={styles.settingsAccountInline}>
        <div style={{ minWidth: 0 }}>
          <strong style={{ fontSize: 13 }}>多租户权限管控（待初始化）</strong>
          <p className={styles.subtitle}>
            尚未创建管理员账号，请前往「设置 → 账号与多租户」完成初始化。
          </p>
        </div>
        <span className={`${styles.badge} ${styles.badgeMuted}`}>待初始化</span>
      </div>
    )
  }

  if (status.authenticated && status.user) {
    return (
      <AccountSettingsCard
        variant="inline"
        user={status.user}
        description={
          status.user.role === 'admin'
            ? `${status.user.username} · 多租户管控${status.enabled ? '已启用' : '已暂停'}`
            : `${status.user.username} · 托管子账号`
        }
      />
    )
  }

  return null
}
