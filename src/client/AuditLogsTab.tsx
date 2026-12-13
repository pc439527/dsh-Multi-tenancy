import { useMemo, useState } from 'react'
import type { ClientAuditLogEntry } from './api.ts'
import styles from './styles.module.css'

const ACTION_LABELS: Record<string, string> = {
  bootstrap: '初始化管理员',
  login_success: '登录成功',
  login_failed: '登录失败',
  logout: '退出登录',
  change_password: '自助改密',
  user_created: '新增成员',
  user_updated: '更新成员',
  user_deleted: '删除成员',
  user_revoked: '强制下线',
  config_changed: '全局开关',
  login_page_updated: '登录页配置',
}

function formatTime(ts: number): string {
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

export function AuditLogsTab({ logs }: { logs: ClientAuditLogEntry[] }) {
  const [query, setQuery] = useState('')
  const [actionFilter, setActionFilter] = useState('all')
  const [resultFilter, setResultFilter] = useState<'all' | 'ok' | 'fail'>('all')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return logs.filter((item) => {
      if (actionFilter !== 'all' && item.action !== actionFilter) return false
      if (resultFilter === 'ok' && !item.ok) return false
      if (resultFilter === 'fail' && item.ok) return false
      if (!q) return true
      return (
        item.actorUsername.toLowerCase().includes(q) ||
        (item.targetUsername ?? '').toLowerCase().includes(q) ||
        (item.detail ?? '').toLowerCase().includes(q) ||
        (item.ip ?? '').toLowerCase().includes(q) ||
        (ACTION_LABELS[item.action] ?? item.action).toLowerCase().includes(q)
      )
    })
  }, [logs, query, actionFilter, resultFilter])

  return (
    <div className={styles.card}>
      <div className={styles.wbToolbar} style={{ marginBottom: 14 }}>
        <div className={styles.btnRow}>
          <strong style={{ fontSize: 13.5 }}>安全审计日志（{filtered.length}）</strong>
          <select
            className={styles.select}
            style={{ height: 30, fontSize: 12 }}
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
          >
            <option value="all">全部事件</option>
            {Object.entries(ACTION_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <select
            className={styles.select}
            style={{ height: 30, fontSize: 12 }}
            value={resultFilter}
            onChange={(e) => setResultFilter(e.target.value as 'all' | 'ok' | 'fail')}
          >
            <option value="all">全部结果</option>
            <option value="ok">成功</option>
            <option value="fail">失败 / 拦截</option>
          </select>
        </div>
        <input
          className={styles.wbSearch}
          placeholder="搜索操作人、目标账号、详情或 IP…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>时间</th>
              <th>事件类型</th>
              <th>操作人</th>
              <th>目标对象</th>
              <th>详情</th>
              <th>来源</th>
              <th>结果</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((item) => (
              <tr key={item.id}>
                <td className={styles.mono} style={{ whiteSpace: 'nowrap' }}>
                  {formatTime(item.timestamp)}
                </td>
                <td>
                  <span className={`${styles.badge} ${item.ok ? styles.badgeMuted : styles.badgeDanger}`}>
                    {ACTION_LABELS[item.action] ?? item.action}
                  </span>
                </td>
                <td style={{ fontWeight: 500 }}>{item.actorUsername}</td>
                <td className={styles.mono}>{item.targetUsername || '-'}</td>
                <td style={{ maxWidth: 320 }}>{item.detail || '-'}</td>
                <td className={styles.mono}>{item.ip || '-'}</td>
                <td>
                  <span className={`${styles.badge} ${item.ok ? styles.badgeSuccess : styles.badgeDanger}`}>
                    {item.ok ? '成功' : '失败'}
                  </span>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: 28, opacity: 0.6 }}>
                  暂无匹配的审计日志记录
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
