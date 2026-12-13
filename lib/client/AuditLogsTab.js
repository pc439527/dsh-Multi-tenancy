import { jsxs as _jsxs, jsx as _jsx } from "react/jsx-runtime";
import { useMemo, useState } from 'react';
import styles from './styles.module.css';
const ACTION_LABELS = {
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
};
function formatTime(ts) {
    const d = new Date(ts);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
export function AuditLogsTab({ logs }) {
    const [query, setQuery] = useState('');
    const [actionFilter, setActionFilter] = useState('all');
    const [resultFilter, setResultFilter] = useState('all');
    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        return logs.filter((item) => {
            if (actionFilter !== 'all' && item.action !== actionFilter)
                return false;
            if (resultFilter === 'ok' && !item.ok)
                return false;
            if (resultFilter === 'fail' && item.ok)
                return false;
            if (!q)
                return true;
            return (item.actorUsername.toLowerCase().includes(q) ||
                (item.targetUsername ?? '').toLowerCase().includes(q) ||
                (item.detail ?? '').toLowerCase().includes(q) ||
                (item.ip ?? '').toLowerCase().includes(q) ||
                (ACTION_LABELS[item.action] ?? item.action).toLowerCase().includes(q));
        });
    }, [logs, query, actionFilter, resultFilter]);
    return (_jsxs("div", { className: styles.card, children: [_jsxs("div", { className: styles.wbToolbar, style: { marginBottom: 14 }, children: [_jsxs("div", { className: styles.btnRow, children: [_jsxs("strong", { style: { fontSize: 13.5 }, children: ["\u5B89\u5168\u5BA1\u8BA1\u65E5\u5FD7\uFF08", filtered.length, "\uFF09"] }), _jsxs("select", { className: styles.select, style: { height: 30, fontSize: 12 }, value: actionFilter, onChange: (e) => setActionFilter(e.target.value), children: [_jsx("option", { value: "all", children: "\u5168\u90E8\u4E8B\u4EF6" }), Object.entries(ACTION_LABELS).map(([k, label]) => (_jsx("option", { value: k, children: label }, k)))] }), _jsxs("select", { className: styles.select, style: { height: 30, fontSize: 12 }, value: resultFilter, onChange: (e) => setResultFilter(e.target.value), children: [_jsx("option", { value: "all", children: "\u5168\u90E8\u7ED3\u679C" }), _jsx("option", { value: "ok", children: "\u6210\u529F" }), _jsx("option", { value: "fail", children: "\u5931\u8D25 / \u62E6\u622A" })] })] }), _jsx("input", { className: styles.wbSearch, placeholder: "\u641C\u7D22\u64CD\u4F5C\u4EBA\u3001\u76EE\u6807\u8D26\u53F7\u3001\u8BE6\u60C5\u6216 IP\u2026", value: query, onChange: (e) => setQuery(e.target.value) })] }), _jsx("div", { className: styles.tableWrap, children: _jsxs("table", { className: styles.table, children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "\u65F6\u95F4" }), _jsx("th", { children: "\u4E8B\u4EF6\u7C7B\u578B" }), _jsx("th", { children: "\u64CD\u4F5C\u4EBA" }), _jsx("th", { children: "\u76EE\u6807\u5BF9\u8C61" }), _jsx("th", { children: "\u8BE6\u60C5" }), _jsx("th", { children: "\u6765\u6E90" }), _jsx("th", { children: "\u7ED3\u679C" })] }) }), _jsxs("tbody", { children: [filtered.map((item) => (_jsxs("tr", { children: [_jsx("td", { className: styles.mono, style: { whiteSpace: 'nowrap' }, children: formatTime(item.timestamp) }), _jsx("td", { children: _jsx("span", { className: `${styles.badge} ${item.ok ? styles.badgeMuted : styles.badgeDanger}`, children: ACTION_LABELS[item.action] ?? item.action }) }), _jsx("td", { style: { fontWeight: 500 }, children: item.actorUsername }), _jsx("td", { className: styles.mono, children: item.targetUsername || '-' }), _jsx("td", { style: { maxWidth: 320 }, children: item.detail || '-' }), _jsx("td", { className: styles.mono, children: item.ip || '-' }), _jsx("td", { children: _jsx("span", { className: `${styles.badge} ${item.ok ? styles.badgeSuccess : styles.badgeDanger}`, children: item.ok ? '成功' : '失败' }) })] }, item.id))), filtered.length === 0 && (_jsx("tr", { children: _jsx("td", { colSpan: 7, style: { textAlign: 'center', padding: 28, opacity: 0.6 }, children: "\u6682\u65E0\u5339\u914D\u7684\u5BA1\u8BA1\u65E5\u5FD7\u8BB0\u5F55" }) }))] })] }) })] }));
}
