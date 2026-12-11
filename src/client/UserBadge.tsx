import { useCallback, useEffect, useState } from 'react'
import {
  AUTH_CHANGED_EVENT,
  changeMyPassword,
  fetchCurrentUser,
  logoutCurrentUser,
  readInjectedUser,
  type ClientTenantUser,
} from './api.ts'
import styles from './styles.module.css'

export function UserBadge() {
  const [user, setUser] = useState<ClientTenantUser | null>(() => readInjectedUser())
  const [showPwdModal, setShowPwdModal] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [pwdError, setPwdError] = useState<string | null>(null)
  const [pwdNotice, setPwdNotice] = useState<string | null>(null)
  const [changing, setChanging] = useState(false)

  const refreshUser = useCallback(() => {
    void fetchCurrentUser().then((loaded) => {
      setUser(loaded)
    })
  }, [])

  useEffect(() => {
    refreshUser()
    window.addEventListener(AUTH_CHANGED_EVENT, refreshUser)
    return () => {
      window.removeEventListener(AUTH_CHANGED_EVENT, refreshUser)
    }
  }, [refreshUser])

  if (!user) return null

  const openPwdModal = () => {
    setCurrentPassword('')
    setNewPassword('')
    setConfirmPassword('')
    setPwdError(null)
    setPwdNotice(null)
    setShowPwdModal(true)
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newPassword.length < 6) {
      setPwdError('新密码长度不能少于 6 位')
      return
    }
    if (newPassword !== confirmPassword) {
      setPwdError('两次输入的新密码不一致')
      return
    }
    setChanging(true)
    setPwdError(null)
    setPwdNotice(null)
    try {
      await changeMyPassword(currentPassword, newPassword)
      setPwdNotice('密码修改成功，旧设备登录态已自动吊销。')
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (err) {
      setPwdError(err instanceof Error ? err.message : '修改密码失败')
    } finally {
      setChanging(false)
    }
  }

  return (
    <>
      <div className={styles.footerWidget}>
        <span className={styles.userChip} title={`${user.displayName} (${user.username})`}>
          {user.displayName}
        </span>
        <button
          type="button"
          className={styles.btn}
          onClick={openPwdModal}
          disabled={changing}
          title="修改登录密码"
        >
          改密
        </button>
        <button
          type="button"
          className={`${styles.btn} ${styles.btnDanger}`}
          onClick={() => void logoutCurrentUser()}
          title="退出当前账号"
        >
          退出
        </button>
      </div>

      {showPwdModal && (
        <div className={styles.overlayBackdrop}>
          <form className={styles.overlayCard} onSubmit={(e) => void handleChangePassword(e)}>
            <div className={styles.headerRow}>
              <h3 className={styles.title}>修改密码</h3>
              <button type="button" className={styles.btn} onClick={() => setShowPwdModal(false)}>
                关闭
              </button>
            </div>
            <p className={styles.subtitle}>
              当前账号：{user.displayName} ({user.username})
            </p>
            {pwdError && <div className={styles.bannerError}>{pwdError}</div>}
            {pwdNotice && <div className={styles.bannerOk}>{pwdNotice}</div>}
            <div className={styles.field}>
              <label>当前密码</label>
              <input
                className={styles.input}
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                autoFocus
              />
            </div>
            <div className={styles.field}>
              <label>新密码（至少 6 位）</label>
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
              <label>确认新密码</label>
              <input
                className={styles.input}
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={6}
              />
            </div>
            <div className={styles.btnRow}>
              <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={changing}>
                {changing ? '保存中…' : '确认修改'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  )
}
