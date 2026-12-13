import { useMemo, useState } from 'react'
import styles from './styles.module.css'

export interface UsageTrendItem {
  date: string
  requests: number
  totalTokens: number
}

interface UsageTrendChartProps {
  title: string
  series: UsageTrendItem[]
}

function formatCompact(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0'
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`
  return String(n)
}

export function UsageTrendChart({ title, series }: UsageTrendChartProps) {
  const [range, setRange] = useState<7 | 14>(14)
  const [metric, setMetric] = useState<'totalTokens' | 'requests'>('totalTokens')

  const sliced = useMemo(() => series.slice(-range), [series, range])
  const maxVal = useMemo(() => Math.max(1, ...sliced.map((p) => p[metric])), [sliced, metric])
  const totalSum = useMemo(() => sliced.reduce((acc, p) => acc + p[metric], 0), [sliced, metric])

  if (sliced.length === 0) return null

  return (
    <div className={styles.trendCard}>
      <div className={styles.headerRow}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <strong style={{ fontSize: 12.5 }}>{title}</strong>
          <span className={styles.subtitle}>
            近 {range} 天合计：{formatCompact(totalSum)} {metric === 'totalTokens' ? 'tokens' : '次'}
          </span>
        </div>
        <div className={styles.filterPills}>
          <button
            type="button"
            className={`${styles.filterPill} ${metric === 'totalTokens' ? styles.filterPillActive : ''}`}
            style={{ height: 22, fontSize: 11 }}
            onClick={() => setMetric('totalTokens')}
          >
            Tokens
          </button>
          <button
            type="button"
            className={`${styles.filterPill} ${metric === 'requests' ? styles.filterPillActive : ''}`}
            style={{ height: 22, fontSize: 11 }}
            onClick={() => setMetric('requests')}
          >
            请求数
          </button>
          <button
            type="button"
            className={`${styles.filterPill} ${range === 7 ? styles.filterPillActive : ''}`}
            style={{ height: 22, fontSize: 11 }}
            onClick={() => setRange(7)}
          >
            7天
          </button>
          <button
            type="button"
            className={`${styles.filterPill} ${range === 14 ? styles.filterPillActive : ''}`}
            style={{ height: 22, fontSize: 11 }}
            onClick={() => setRange(14)}
          >
            14天
          </button>
        </div>
      </div>

      <div
        className={styles.trendBars}
        style={{ gridTemplateColumns: `repeat(${sliced.length}, minmax(0, 1fr))` }}
      >
        {sliced.map((item) => {
          const val = item[metric]
          const pct = val > 0 ? Math.max(8, Math.round((val / maxVal) * 100)) : 4
          const shortDate = item.date.slice(5)
          return (
            <div
              key={item.date}
              className={styles.trendBarCol}
              title={`${item.date}\n请求：${item.requests} 次\nTokens：${item.totalTokens.toLocaleString()}`}
            >
              <div className={styles.trendBarTrack}>
                <div
                  className={`${styles.trendBar} ${val === 0 ? styles.trendBarZero : ''}`}
                  style={{ height: `${pct}%` }}
                />
              </div>
              <span className={styles.trendBarLabel}>{shortDate}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
