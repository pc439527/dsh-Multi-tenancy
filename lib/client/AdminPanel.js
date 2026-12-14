import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useState } from 'react';
import { AUTH_CHANGED_EVENT, bootstrapAdmin, fetchAdminOverview, fetchAuthStatus, isDesktopTransport, loginWithPassword, setMultiTenancyEnabled, } from "./api.js";
import { DesktopUnsupportedNotice } from "./DesktopUnsupportedNotice.js";
import styles from './styles.module.css';
import { AccountSettingsCard } from "./UserBadge.js";
function formatCompact(n) {
    if (!Number.isFinite(n) || n <= 0)
        return '0';
    if (n >= 1_000_000)
        return `${(n / 1_000_000).toFixed(2)}M`;
    if (n >= 10_000)
        return `${(n / 1_000).toFixed(1)}K`;
    return String(n);
}
/**
 * DSH 原生「设置 → 账号与多租户」精简面板：
 * - 未初始化 / 未登录时提供初始化与登录入口（兼容 Desktop 与 Web）
 * - 已登录时提供当前账号信息、改密、退出、全局多租户开关与核心指标摘要
 * - 完整的成员、权限、额度、插件、登录页配置与安全审计均收敛在左侧宽屏「多租户控制台」中
 */
export function AdminPanel() {
    const [authStatus, setAuthStatus] = useState(null);
    const [overview, setOverview] = useState(null);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState(null);
    const [notice, setNotice] = useState(null);
    const [initUsername, setInitUsername] = useState('admin');
    const [initDisplayName, setInitDisplayName] = useState('系统管理员');
    const [initPassword, setInitPassword] = useState('');
    const [initConfirm, setInitConfirm] = useState('');
    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const status = await fetchAuthStatus();
            setAuthStatus(status);
            if (status.authenticated && status.user?.role === 'admin') {
                const data = await fetchAdminOverview();
                setOverview(data);
            }
            else {
                setOverview(null);
            }
        }
        catch (err) {
            setError(err instanceof Error ? err.message : '加载多租户状态失败');
        }
        finally {
            setLoading(false);
        }
    }, []);
    useEffect(() => {
        void load();
        const onAuthChanged = () => {
            void load();
        };
        window.addEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
        return () => {
            window.removeEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
        };
    }, [load]);
    const handleBootstrap = async (e) => {
        e.preventDefault();
        if (initPassword !== initConfirm) {
            setError('两次输入的密码不一致');
            return;
        }
        setSubmitting(true);
        setError(null);
        try {
            await bootstrapAdmin({
                username: initUsername.trim(),
                password: initPassword,
                displayName: initDisplayName.trim() || '系统管理员',
            });
            setNotice('管理员账号初始化成功');
            await load();
        }
        catch (err) {
            setError(err instanceof Error ? err.message : '初始化失败');
        }
        finally {
            setSubmitting(false);
        }
    };
    const handleInlineLogin = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        setError(null);
        try {
            await loginWithPassword(initUsername.trim(), initPassword);
            if (isDesktopTransport()) {
                setInitPassword('');
                setSubmitting(false);
                await load();
            }
            else {
                window.location.reload();
            }
        }
        catch (err) {
            setError(err instanceof Error ? err.message : '登录失败');
            setSubmitting(false);
        }
    };
    const handleToggleEnabled = async (nextEnabled) => {
        if (!nextEnabled && !window.confirm('确认暂停多租户权限隔离？暂停后将不再强制登录校验。'))
            return;
        setSubmitting(true);
        setError(null);
        setNotice(null);
        try {
            await setMultiTenancyEnabled(nextEnabled);
            setNotice(nextEnabled ? '多租户权限隔离已启用' : '已暂停多租户权限拦截');
            await load();
        }
        catch (err) {
            setError(err instanceof Error ? err.message : '切换启用状态失败');
        }
        finally {
            setSubmitting(false);
        }
    };
    if (loading && !authStatus) {
        return _jsx("div", { className: styles.panel, children: "\u6B63\u5728\u52A0\u8F7D\u8D26\u53F7\u4E0E\u591A\u79DF\u6237\u72B6\u6001\u2026" });
    }
    if (authStatus?.desktopUnsupported) {
        return (_jsx("div", { className: styles.panel, children: _jsx(DesktopUnsupportedNotice, {}) }));
    }
    if (authStatus?.needsBootstrap) {
        return (_jsxs("div", { className: styles.panel, children: [_jsxs("div", { children: [_jsx("h2", { className: styles.title, children: "\u591A\u79DF\u6237\u6743\u9650\u7BA1\u63A7 \u00B7 \u9996\u6B21\u521D\u59CB\u5316" }), _jsx("p", { className: styles.subtitle, children: "\u5C1A\u672A\u521B\u5EFA\u7BA1\u7406\u5458\u8D26\u53F7\u3002\u521D\u59CB\u5316\u5B8C\u6210\u524D\u4E0D\u4F1A\u62E6\u622A\u73B0\u6709\u8FDE\u63A5\uFF1B\u521B\u5EFA\u7BA1\u7406\u5458\u540E\uFF0C\u7CFB\u7EDF\u5C06\u542F\u7528\u8D26\u53F7\u5BC6\u7801\u767B\u5F55\u4E0E\u4F1A\u8BDD\u9694\u79BB\u3002" })] }), error && _jsx("div", { className: styles.bannerError, children: error }), notice && _jsx("div", { className: styles.bannerOk, children: notice }), _jsxs("form", { className: styles.card, onSubmit: (e) => void handleBootstrap(e), children: [_jsxs("div", { className: styles.gridTwo, children: [_jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u7BA1\u7406\u5458\u7528\u6237\u540D *" }), _jsx("input", { className: styles.input, value: initUsername, onChange: (e) => setInitUsername(e.target.value), required: true, minLength: 2 })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u663E\u793A\u540D\u79F0" }), _jsx("input", { className: styles.input, value: initDisplayName, onChange: (e) => setInitDisplayName(e.target.value) })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u5BC6\u7801 * (\u81F3\u5C11 6 \u4F4D)" }), _jsx("input", { className: styles.input, type: "password", value: initPassword, onChange: (e) => setInitPassword(e.target.value), required: true, minLength: 6 })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u786E\u8BA4\u5BC6\u7801 *" }), _jsx("input", { className: styles.input, type: "password", value: initConfirm, onChange: (e) => setInitConfirm(e.target.value), required: true, minLength: 6 })] })] }), _jsx("div", { className: styles.btnRow, style: { marginTop: 14 }, children: _jsx("button", { type: "submit", className: `${styles.btn} ${styles.btnPrimary}`, disabled: submitting, children: submitting ? '初始化中…' : '创建管理员并启用多租户' }) })] })] }));
    }
    if (!authStatus?.authenticated) {
        return (_jsxs("div", { className: styles.panel, children: [_jsxs("div", { children: [_jsx("h2", { className: styles.title, children: "\u591A\u79DF\u6237\u8D26\u53F7\u767B\u5F55" }), _jsx("p", { className: styles.subtitle, children: "\u8BF7\u8F93\u5165\u8D26\u53F7\u5BC6\u7801\u4EE5\u767B\u5F55\u5F53\u524D\u591A\u79DF\u6237\u5B9E\u4F8B\u3002" })] }), error && _jsx("div", { className: styles.bannerError, children: error }), _jsxs("form", { className: styles.card, onSubmit: (e) => void handleInlineLogin(e), children: [_jsxs("div", { className: styles.gridTwo, children: [_jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u7528\u6237\u540D" }), _jsx("input", { className: styles.input, value: initUsername, onChange: (e) => setInitUsername(e.target.value), required: true })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u5BC6\u7801" }), _jsx("input", { className: styles.input, type: "password", value: initPassword, onChange: (e) => setInitPassword(e.target.value), required: true })] })] }), _jsx("div", { className: styles.btnRow, style: { marginTop: 14 }, children: _jsx("button", { type: "submit", className: `${styles.btn} ${styles.btnPrimary}`, disabled: submitting, children: submitting ? '登录中…' : '登录' }) })] })] }));
    }
    // 普通子用户
    if (authStatus.user?.role !== 'admin') {
        const me = authStatus.user;
        return (_jsxs("div", { className: styles.panel, children: [_jsx(AccountSettingsCard, { user: me }), _jsxs("div", { className: styles.card, children: [_jsx("strong", { style: { display: 'block', marginBottom: 8 }, children: "\u5F53\u524D\u8D26\u53F7\u914D\u989D\u4E0E\u6743\u9650" }), _jsxs("div", { className: styles.chipRow, children: [_jsxs("span", { className: styles.miniChip, children: ["Shell\uFF1A", me?.allowShell ? '允许' : '禁用'] }), _jsxs("span", { className: styles.miniChip, children: ["\u6A21\u578B\uFF1A", !me || me.allowedModels.length === 0 ? '全部可用' : `${me.allowedModels.length} 个白名单`] }), me && (_jsxs("span", { className: styles.miniChip, children: ["\u77E5\u8BC6\u5E93\uFF1A", (me.allowedKnowledgeBases?.length ?? 0) === 0 ? '未授权' : `${me.allowedKnowledgeBases?.length ?? 0} 个空间`] })), _jsxs("span", { className: styles.miniChip, children: ["\u65E5\u8BF7\u6C42\uFF1A", me?.quota.dailyRequests ? `${me.quota.dailyRequests} 次` : '不限'] }), _jsxs("span", { className: styles.miniChip, children: ["\u6708 Token\uFF1A", me?.quota.monthlyTokens ? formatCompact(me.quota.monthlyTokens) : '不限'] })] }), _jsx("p", { className: styles.subtitle, style: { marginTop: 10 }, children: "\u666E\u901A\u5B50\u7528\u6237\u65E0\u6743\u4FEE\u6539\u5168\u5C40\u591A\u79DF\u6237\u914D\u7F6E\uFF0C\u5982\u9700\u8C03\u6574\u6A21\u578B\u3001\u914D\u989D\u6216\u63D2\u4EF6\u8303\u56F4\uFF0C\u8BF7\u8054\u7CFB\u7CFB\u7EDF\u7BA1\u7406\u5458\u3002" })] })] }));
    }
    // 管理员：精简摘要 + 全局开关 + 控制台引导
    const users = overview?.users ?? [];
    const todayRequests = users.reduce((sum, u) => sum + (u.usage?.daily.requests ?? 0), 0);
    const monthlyTokens = users.reduce((sum, u) => sum + (u.usage?.monthlyTokens ?? 0), 0);
    const enabled = overview?.config.enabled ?? false;
    return (_jsxs("div", { className: styles.panel, children: [_jsx(AccountSettingsCard, { user: authStatus.user }), error && _jsx("div", { className: styles.bannerError, children: error }), notice && _jsx("div", { className: styles.bannerOk, children: notice }), _jsxs("div", { className: styles.card, children: [_jsxs("div", { className: styles.headerRow, style: { flexWrap: 'nowrap' }, children: [_jsxs("div", { style: { minWidth: 0 }, children: [_jsxs("div", { style: { display: 'flex', alignItems: 'center', gap: 8 }, children: [_jsx("strong", { style: { fontSize: 13.5 }, children: "\u591A\u79DF\u6237\u5168\u5C40\u6743\u9650\u9694\u79BB" }), _jsx("span", { className: `${styles.badge} ${enabled ? styles.badgeSuccess : styles.badgeDanger}`, children: enabled ? '已启用' : '已暂停' })] }), _jsx("p", { className: styles.subtitle, children: enabled
                                            ? '已开启账号登录、工作区隔离、工具拦截与 API 配额管控。'
                                            : '当前处于暂停状态，子用户将继承管理员权限。生产环境请保持开启。' })] }), _jsx("button", { type: "button", className: `${styles.btn} ${enabled ? '' : styles.btnPrimary}`, style: { flexShrink: 0 }, onClick: () => void handleToggleEnabled(!enabled), disabled: submitting, children: enabled ? '暂停隔离' : '立即启用' })] }), _jsxs("div", { className: styles.grid, style: { marginTop: 14 }, children: [_jsxs("div", { className: styles.wbStatCard, children: [_jsx("span", { className: styles.wbStatLabel, children: "\u6210\u5458\u603B\u6570" }), _jsx("span", { className: styles.wbStatValue, children: users.length }), _jsxs("span", { className: styles.wbStatSub, children: ["\u542F\u7528 ", users.filter((u) => !u.disabled).length, " \u4EBA"] })] }), _jsxs("div", { className: styles.wbStatCard, children: [_jsx("span", { className: styles.wbStatLabel, children: "\u4ECA\u65E5\u8C03\u7528" }), _jsxs("span", { className: styles.wbStatValue, children: [formatCompact(todayRequests), " \u6B21"] }), _jsxs("span", { className: styles.wbStatSub, children: ["\u672C\u6708 ", formatCompact(monthlyTokens), " tok"] })] }), _jsxs("div", { className: styles.wbStatCard, children: [_jsx("span", { className: styles.wbStatLabel, children: "\u53EF\u5206\u914D\u8D44\u6E90" }), _jsxs("span", { className: styles.wbStatValue, children: [overview?.models.length ?? 0, " / ", overview?.plugins.length ?? 0] }), _jsx("span", { className: styles.wbStatSub, children: "\u6A21\u578B\u6570 / \u63D2\u4EF6\u6570" })] })] })] }), _jsxs("div", { className: styles.bannerInfo, children: ["\u6210\u5458\u7BA1\u7406\u3001\u6743\u9650\u6A21\u677F\u3001API \u767D\u540D\u5355\u3001\u767B\u5F55\u9875\u81EA\u5B9A\u4E49 CSS \u53CA\u5B89\u5168\u5BA1\u8BA1\u65E5\u5FD7\u5DF2\u96C6\u4E2D\u81F3\u5DE6\u4FA7\u5BFC\u822A\u680F\u7684", _jsx("strong", { children: "\u300C\u591A\u79DF\u6237\u63A7\u5236\u53F0\u300D" }), "\u5BBD\u5C4F\u5DE5\u4F5C\u53F0\uFF0C\u5173\u95ED\u6B64\u8BBE\u7F6E\u5F39\u7A97\u540E\u5373\u53EF\u76F4\u63A5\u4F7F\u7528\u3002"] })] }));
}
