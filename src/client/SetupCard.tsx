import { useEffect, useState } from 'react'
import { AUTH_CHANGED_EVENT, fetchAuthStatus, type AuthStatusPayload } from './api.ts'
import styles from './styles.module.css'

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
              尚未创建管理员账号（当前不拦截现有连接）。请前往左侧“设置 → 多租户与权限”完成管理员初始化。
            </p>
          </div>
          <span className={`${styles.badge} ${styles.badgeMuted}`}>待初始化</span>
        </div>
      </div>
    )
  }

  if (status.user?.role !== 'admin') return null

  return (
    <div className={styles.card}>
      <div className={styles.headerRow}>
        <div>
          <strong>多租户权限管控（已启用）</strong>
          <p className={styles.subtitle}>
            当前管理员：{status.user.displayName} ({status.user.username})。请在左侧“设置 → 多租户与权限”中管理子用户、插件工具权限与 API 配额。
          </p>
        </div>
        <span className={styles.badge}>已激活</span>
      </div>
    </div>
  )
}
