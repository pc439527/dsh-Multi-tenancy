import styles from './styles.module.css'

export function DesktopUnsupportedNotice(props: { compact?: boolean }) {
  if (props.compact) {
    return (
      <div className={styles.settingsAccountInline}>
        <div style={{ minWidth: 0 }}>
          <strong style={{ fontSize: 13 }}>多租户权限管控（Desktop 模式已休眠）</strong>
          <p className={styles.subtitle}>
            当前为 DSH Desktop 单机客户端，本插件已自动休眠且不会拦截任何连接。多租户功能仅适用于{' '}
            <code>dsh web</code> 服务端部署。
          </p>
        </div>
        <span className={`${styles.badge} ${styles.badgeMuted}`}>仅限 Web</span>
      </div>
    )
  }

  return (
    <div className={styles.card} style={{ maxWidth: 640 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 10 }}>
        <h2 className={styles.title} style={{ margin: 0 }}>
          多租户权限管控 · Desktop 单机模式已自动休眠
        </h2>
        <span className={`${styles.badge} ${styles.badgeMuted}`}>仅适用于 Web</span>
      </div>
      <p className={styles.subtitle} style={{ marginBottom: 14, lineHeight: 1.6 }}>
        DSH Desktop 是面向本机单人的桌面客户端，不存在多人远程访问与多租户隔离边界。为避免影响 Desktop
        正常启动与使用，本插件已自动进入安全休眠状态，所有登录拦截、工作区隔离、工具及模型配额守卫均未启用。
      </p>
      <div className={styles.bannerOk} style={{ marginBottom: 14, lineHeight: 1.6 }}>
        <strong>如何使用多租户功能？</strong>
        <br />
        请在服务器或内网主机上通过 <code>web</code> profile 安装并启动 DSH Web 服务端：
        <br />
        <code>dsh plugin --profile web add dsh-multi-tenancy</code>
        <br />
        <code>dsh web --host 127.0.0.1 --port 3080</code>
      </div>
      <p className={styles.subtitle} style={{ margin: 0 }}>
        提示：如果你不需要在 Desktop 中保留此插件，可在 DSH 插件管理中安全卸载或禁用，不影响 <code>web</code>{' '}
        profile 中的多租户配置与用户数据。
      </p>
    </div>
  )
}
