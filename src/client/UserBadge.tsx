import { useEffect, useState } from 'react'
import {
  changeMyPassword,
  fetchCurrentUser,
  logoutCurrentUser,
  readInjectedUser,
  type ClientTenantUser,
} from './api.ts'
import styles from './styles.module.css'

export function UserBadge() {
  const [user, setUser] = useState<ClientTenantUser | null>(() => readInjectedUser())
  const [changing, setChanging] = useState(false)

  useEffect(() => {
    if (!user) {
      void fetchCurrentUser().then((loaded) => {
        if (loaded) setUser(loaded)
      })
    }
  }, [user])

  if (!user) return null

  const handleChangePassword = async () => {
    const currentPassword = window.prompt('请输入当前密码：')
    if (!currentPassword) return
    const newPassword = window.prompt('请输入新密码（至少 6 位）：')
    if (!newPassword || newPassword.length < 6) {
      window.alert('新密码长度不能少于 6 位')
      return
    }
    setChanging(true)
    try {
      await changeMyPassword(currentPassword, newPassword)
      window.alert('密码修改成功，旧设备登录态已自动吊销。')
    } catch (err) {
      window.alert(err instanceof Error ? err.message : '修改密码失败')
    } finally {
      setChanging(false)
    }
  }

  return (
    <div className={styles.footerWidget}>
      <span className={styles.userChip} title={`${user.displayName} (${user.username})`}>
        {user.displayName}
      </span>
      <button
        type="button"
        className={styles.btn}
        onClick={() => void handleChangePassword()}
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
  )
}
