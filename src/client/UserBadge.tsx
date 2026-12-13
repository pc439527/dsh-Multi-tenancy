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

export interface AccountSettingsCardProps {
  /** 若调用方已获取当前用户，可直接传入避免重复请求 */
  user?: ClientTenantUser | null
  /** 可选附加说明文案 */
  description?: string
  /** 'inline' 用于原生通用设置分组内部（无嵌套边框）；'card' 用于独立卡片 */
  variant?: 'card' | 'inline'
}

/**
 * 嵌入 DSH 原生设置页（通用设置 / 账号与多租户）的当前登录账号行组件，
 * 提供账号信息展示、修改密码与退出登录，不再占用侧边栏左下角空间。
 */
export function AccountSettingsCard(props: AccountSettingsCardProps = {}) {
  const [loadedUser, setLoadedUser] = useState<ClientTenantUser | null>(() =>
    props.user !== undefined ? props.user : readInjectedUser(),
  )
  const [showPwdModal, setShowPwdModal] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [pwdError, setPwdError] = useState<string | null>(null)
  const [pwdNotice, setPwdNotice] = useState<string | null>(null)
  const [changing, setChanging] = useState(false)

  const refreshUser = useCallback(() => {
    if (props.user !== undefined) return
    void fetchCurrentUser().then((loaded) => {
      setLoadedUser(loaded)
    })
  }, [props.user])

  useEffect(() => {
    if (props.user !== undefined) {
      setLoadedUser(props.user)
      return
    }
    refreshUser()
    window.addEventListener(AUTH_CHANGED_EVENT, refreshUser)
    return () => {
      window.removeEventListener(AUTH_CHANGED_EVENT, refreshUser)
    }
  }, [props.user, refreshUser])

  const user = props.user !== undefined ? props.user : loadedUser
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
      <div className={props.variant === 'inline' ? styles.settingsAccountInline : styles.settingsAccountRow}>
        <div className={styles.settingsAccountLeft}>
          <span className={styles.wbAvatar}>{(user.displayName || user.username).slice(0, 1).toUpperCase()}</span>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'nowrap' }}>
              <strong className={styles.ellipsis} style={{ fontSize: 13.5 }}>{user.displayName}</strong>
              <span className={`${styles.badge} ${user.role === 'admin' ? '' : styles.badgeMuted}`}>
                {user.role === 'admin' ? '管理员' : '子用户'}
              </span>
            </div>
            <div className={`${styles.subtitle} ${styles.ellipsis}`}>
              {props.description ?? `账号：${user.username}`}
            </div>
          </div>
        </div>
        <div className={styles.btnRow} style={{ flexWrap: 'nowrap', flexShrink: 0 }}>
          <button
            type="button"
            className={styles.btn}
            onClick={openPwdModal}
            disabled={changing}
          >
            修改密码
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnDanger}`}
            onClick={() => void logoutCurrentUser()}
          >
            退出登录
          </button>
        </div>
      </div>

      {showPwdModal && (
        <div className={styles.overlayBackdrop}>
          <form className={styles.overlayCard} onSubmit={(e) => void handleChangePassword(e)}>
            <div className={styles.headerRow}>
              <h3 className={styles.title}>修改登录密码</h3>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnGhost}`}
                onClick={() => setShowPwdModal(false)}
              >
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
            <div className={styles.btnRow} style={{ justifyContent: 'flex-end' }}>
              <button type="button" className={styles.btn} onClick={() => setShowPwdModal(false)}>
                取消
              </button>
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

/** 保持兼容导出 */
export const UserBadge = AccountSettingsCard
