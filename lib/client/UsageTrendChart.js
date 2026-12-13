import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useMemo, useState } from 'react';
import styles from './styles.module.css';
function formatCompact(n) {
    if (!Number.isFinite(n) || n <= 0)
        return '0';
    if (n >= 1_000_000)
        return `${(n / 1_000_000).toFixed(2)}M`;
    if (n >= 10_000)
        return `${(n / 1_000).toFixed(1)}K`;
    return String(n);
}
export function UsageTrendChart({ title, series }) {
    const [range, setRange] = useState(14);
    const [metric, setMetric] = useState('totalTokens');
    const sliced = useMemo(() => series.slice(-range), [series, range]);
    const maxVal = useMemo(() => Math.max(1, ...sliced.map((p) => p[metric])), [sliced, metric]);
    const totalSum = useMemo(() => sliced.reduce((acc, p) => acc + p[metric], 0), [sliced, metric]);
    if (sliced.length === 0)
        return null;
    return (_jsxs("div", { className: styles.trendCard, children: [_jsxs("div", { className: styles.headerRow, children: [_jsxs("div", { style: { display: 'flex', alignItems: 'baseline', gap: 10 }, children: [_jsx("strong", { style: { fontSize: 12.5 }, children: title }), _jsxs("span", { className: styles.subtitle, children: ["\u8FD1 ", range, " \u5929\u5408\u8BA1\uFF1A", formatCompact(totalSum), " ", metric === 'totalTokens' ? 'tokens' : '次'] })] }), _jsxs("div", { className: styles.filterPills, children: [_jsx("button", { type: "button", className: `${styles.filterPill} ${metric === 'totalTokens' ? styles.filterPillActive : ''}`, style: { height: 22, fontSize: 11 }, onClick: () => setMetric('totalTokens'), children: "Tokens" }), _jsx("button", { type: "button", className: `${styles.filterPill} ${metric === 'requests' ? styles.filterPillActive : ''}`, style: { height: 22, fontSize: 11 }, onClick: () => setMetric('requests'), children: "\u8BF7\u6C42\u6570" }), _jsx("button", { type: "button", className: `${styles.filterPill} ${range === 7 ? styles.filterPillActive : ''}`, style: { height: 22, fontSize: 11 }, onClick: () => setRange(7), children: "7\u5929" }), _jsx("button", { type: "button", className: `${styles.filterPill} ${range === 14 ? styles.filterPillActive : ''}`, style: { height: 22, fontSize: 11 }, onClick: () => setRange(14), children: "14\u5929" })] })] }), _jsx("div", { className: styles.trendBars, style: { gridTemplateColumns: `repeat(${sliced.length}, minmax(0, 1fr))` }, children: sliced.map((item) => {
                    const val = item[metric];
                    const pct = val > 0 ? Math.max(8, Math.round((val / maxVal) * 100)) : 4;
                    const shortDate = item.date.slice(5);
                    return (_jsxs("div", { className: styles.trendBarCol, title: `${item.date}\n请求：${item.requests} 次\nTokens：${item.totalTokens.toLocaleString()}`, children: [_jsx("div", { className: styles.trendBarTrack, children: _jsx("div", { className: `${styles.trendBar} ${val === 0 ? styles.trendBarZero : ''}`, style: { height: `${pct}%` } }) }), _jsx("span", { className: styles.trendBarLabel, children: shortDate })] }, item.date));
                }) })] }));
}
