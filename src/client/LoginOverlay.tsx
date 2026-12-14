import { useEffect, useState } from 'react'
import {
  AUTH_CHANGED_EVENT,
  fetchAuthStatus,
  isDesktopClientOrigin,
  isDesktopTransport,
  loginWithPassword,
  type AuthStatusPayload,
} from './api.ts'
import styles from './styles.module.css'

/**
 * 挂载在 `shell.overlay`：
 * 当多租户已启用且管理员已初始化，但当前桌面端/Web 窗口尚未登录多租户账号时，
 * 弹出模态登录框（避免 Desktop 端因不自动跳转 /login 而出现 401 卡死）。
 */
export function LoginOverlay() {
  const [status, setStatus] = useState<AuthStatusPayload | null>(null)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let active = true
    const check = () => {
      void fetchAuthStatus()
        .then((res) => {
          if (active) setStatus(res)
        })
        .catch(() => {
          // 忽略网络瞬断
        })
    }
    check()
    const onAuthChanged = () => check()
    window.addEventListener(AUTH_CHANGED_EVENT, onAuthChanged)
    const timer = window.setInterval(check, 15_000)
    return () => {
      active = false
      window.removeEventListener(AUTH_CHANGED_EVENT, onAuthChanged)
      window.clearInterval(timer)
    }
  }, [])

  if (isDesktopClientOrigin()) {
    return null
  }

  if (!status || status.desktopUnsupported || !status.enabled || status.needsBootstrap || status.authenticated) {
    return null
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      await loginWithPassword(username.trim(), password)
      if (isDesktopTransport()) {
        setUsername('')
        setPassword('')
        setSubmitting(false)
      } else {
        window.location.reload()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败，请检查账号密码')
      setSubmitting(false)
    }
  }

  return (
    <div className={styles.overlayBackdrop}>
      <form className={styles.overlayCard} onSubmit={(e) => void handleLogin(e)}>
        <div>
          <h3 className={styles.title}>DeepSeek Harness 多租户登录</h3>
          <p className={styles.subtitle}>
            当前实例已启用多租户权限管控，请使用管理员分配的账号密码登录。
          </p>
        </div>

        {error && <div className={styles.bannerError}>{error}</div>}

        <div className={styles.field}>
          <label>用户名</label>
          <input
            className={styles.input}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            autoFocus
            placeholder="请输入用户名"
          />
        </div>

        <div className={styles.field}>
          <label>密码</label>
          <input
            className={styles.input}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            placeholder="请输入密码"
          />
        </div>

        <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={submitting}>
          {submitting ? '登录中…' : '登录'}
        </button>
      </form>
    </div>
  )
}
