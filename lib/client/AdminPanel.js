import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useState } from 'react';
import { AUTH_CHANGED_EVENT, bootstrapAdmin, createTenantUser, deleteTenantUser, fetchAdminOverview, fetchAuthStatus, isDesktopTransport, loginWithPassword, revokeTenantUser, setMultiTenancyEnabled, updateTenantUser, } from "./api.js";
import styles from './styles.module.css';
import { AccountSettingsCard } from "./UserBadge.js";
export function AdminPanel() {
    const [authStatus, setAuthStatus] = useState(null);
    const [overview, setOverview] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [notice, setNotice] = useState(null);
    const [editingUserId, setEditingUserId] = useState(null);
    // 初始化管理员 / 登录表单状态
    const [initUsername, setInitUsername] = useState('admin');
    const [initDisplayName, setInitDisplayName] = useState('系统管理员');
    const [initPassword, setInitPassword] = useState('');
    const [initConfirm, setInitConfirm] = useState('');
    // 新增用户表单状态
    const [newUsername, setNewUsername] = useState('');
    const [newDisplayName, setNewDisplayName] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [newRole, setNewRole] = useState('user');
    const [newAllowShell, setNewAllowShell] = useState(false);
    const [newDailyReq, setNewDailyReq] = useState('0');
    const [newDailyTok, setNewDailyTok] = useState('0');
    const [newMonthlyTok, setNewMonthlyTok] = useState('0');
    const [submitting, setSubmitting] = useState(false);
    // 编辑用户权限状态
    const [editModels, setEditModels] = useState([]);
    const [editPlugins, setEditPlugins] = useState([]);
    const [editDeniedTools, setEditDeniedTools] = useState([]);
    const [editAllowShell, setEditAllowShell] = useState(false);
    const [editDailyReq, setEditDailyReq] = useState('0');
    const [editDailyTok, setEditDailyTok] = useState('0');
    const [editMonthlyTok, setEditMonthlyTok] = useState('0');
    const [editNewPassword, setEditNewPassword] = useState('');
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
            setNotice('管理员账号初始化成功，正在刷新多租户控制台…');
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
    if (loading && !authStatus) {
        return _jsx("div", { className: styles.panel, children: "\u6B63\u5728\u52A0\u8F7D\u591A\u79DF\u6237\u72B6\u6001\u2026" });
    }
    // 场景 1：尚未初始化管理员 -> 直接在设置页提供初始化表单（Web 与 Desktop 通用）
    if (authStatus?.needsBootstrap) {
        return (_jsxs("div", { className: styles.panel, children: [_jsxs("div", { children: [_jsx("h2", { className: styles.title, children: "\u591A\u79DF\u6237\u6743\u9650\u7BA1\u63A7 \u00B7 \u9996\u6B21\u521D\u59CB\u5316" }), _jsx("p", { className: styles.subtitle, children: "\u5C1A\u672A\u521B\u5EFA\u7BA1\u7406\u5458\u8D26\u53F7\u3002\u521D\u59CB\u5316\u5B8C\u6210\u524D\u4E0D\u4F1A\u62E6\u622A\u73B0\u6709\u8FDE\u63A5\uFF1B\u521B\u5EFA\u7BA1\u7406\u5458\u540E\uFF0C\u7CFB\u7EDF\u5C06\u542F\u7528\u8D26\u53F7\u5BC6\u7801\u767B\u5F55\u4E0E\u4F1A\u8BDD\u9694\u79BB\u3002" })] }), error && _jsx("div", { className: styles.bannerError, children: error }), notice && _jsx("div", { className: styles.bannerOk, children: notice }), _jsxs("form", { className: styles.card, onSubmit: (e) => void handleBootstrap(e), children: [_jsxs("div", { className: styles.grid, children: [_jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u7BA1\u7406\u5458\u7528\u6237\u540D *" }), _jsx("input", { className: styles.input, value: initUsername, onChange: (e) => setInitUsername(e.target.value), required: true, minLength: 2 })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u663E\u793A\u540D\u79F0" }), _jsx("input", { className: styles.input, value: initDisplayName, onChange: (e) => setInitDisplayName(e.target.value) })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u5BC6\u7801 * (\u81F3\u5C11 6 \u4F4D)" }), _jsx("input", { className: styles.input, type: "password", value: initPassword, onChange: (e) => setInitPassword(e.target.value), required: true, minLength: 6 })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u786E\u8BA4\u5BC6\u7801 *" }), _jsx("input", { className: styles.input, type: "password", value: initConfirm, onChange: (e) => setInitConfirm(e.target.value), required: true, minLength: 6 })] })] }), _jsx("div", { className: styles.btnRow, style: { marginTop: 12 }, children: _jsx("button", { type: "submit", className: `${styles.btn} ${styles.btnPrimary}`, disabled: submitting, children: submitting ? '初始化中…' : '创建管理员并启用多租户' }) })] })] }));
    }
    // 场景 2：已初始化但当前未登录多租户账号
    if (!authStatus?.authenticated) {
        return (_jsxs("div", { className: styles.panel, children: [_jsxs("div", { children: [_jsx("h2", { className: styles.title, children: "\u591A\u79DF\u6237\u8D26\u53F7\u767B\u5F55" }), _jsx("p", { className: styles.subtitle, children: "\u8BF7\u8F93\u5165\u7BA1\u7406\u5458\u8D26\u53F7\u5BC6\u7801\u4EE5\u7BA1\u7406\u5B50\u7528\u6237\u4E0E\u6743\u9650\u3002" })] }), error && _jsx("div", { className: styles.bannerError, children: error }), _jsxs("form", { className: styles.card, onSubmit: (e) => void handleInlineLogin(e), children: [_jsxs("div", { className: styles.grid, children: [_jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u7528\u6237\u540D" }), _jsx("input", { className: styles.input, value: initUsername, onChange: (e) => setInitUsername(e.target.value), required: true })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u5BC6\u7801" }), _jsx("input", { className: styles.input, type: "password", value: initPassword, onChange: (e) => setInitPassword(e.target.value), required: true })] })] }), _jsx("div", { className: styles.btnRow, style: { marginTop: 12 }, children: _jsx("button", { type: "submit", className: `${styles.btn} ${styles.btnPrimary}`, disabled: submitting, children: submitting ? '登录中…' : '登录' }) })] })] }));
    }
    // 场景 3：普通子用户展示自己的账号卡片（改密 / 退出登录）与只读提示
    if (authStatus.user?.role !== 'admin') {
        return (_jsxs("div", { className: styles.panel, children: [_jsx(AccountSettingsCard, { user: authStatus.user }), _jsxs("div", { className: styles.card, children: [_jsx("strong", { children: "\u6743\u9650\u8BF4\u660E" }), _jsx("p", { className: styles.subtitle, children: "\u666E\u901A\u5B50\u7528\u6237\u65E0\u6743\u4FEE\u6539\u5168\u5C40\u591A\u79DF\u6237\u4E0E\u63D2\u4EF6\u6743\u9650\u914D\u7F6E\uFF0C\u5982\u9700\u8C03\u6574\u53EF\u7528\u6A21\u578B\u3001\u914D\u989D\u6216\u63D2\u4EF6\u8303\u56F4\uFF0C\u8BF7\u8054\u7CFB\u7CFB\u7EDF\u7BA1\u7406\u5458\u3002" })] })] }));
    }
    const startEdit = (u) => {
        setEditingUserId(u.id);
        setEditModels([...u.allowedModels]);
        setEditPlugins([...u.allowedPlugins]);
        setEditDeniedTools([...u.deniedTools]);
        setEditAllowShell(u.allowShell);
        setEditDailyReq(String(u.quota.dailyRequests));
        setEditDailyTok(String(u.quota.dailyTokens));
        setEditMonthlyTok(String(u.quota.monthlyTokens));
        setEditNewPassword('');
        setNotice(null);
        setError(null);
    };
    const toggleInList = (list, item, setter) => {
        if (list.includes(item))
            setter(list.filter((x) => x !== item));
        else
            setter([...list, item]);
    };
    const handleCreate = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        setError(null);
        setNotice(null);
        try {
            await createTenantUser({
                username: newUsername.trim(),
                displayName: newDisplayName.trim() || undefined,
                password: newPassword,
                role: newRole,
                allowShell: newAllowShell,
                allowedModels: [],
                allowedPlugins: [],
                allowedTools: [],
                deniedTools: [],
                quota: {
                    dailyRequests: Math.max(0, Number(newDailyReq) || 0),
                    dailyTokens: Math.max(0, Number(newDailyTok) || 0),
                    monthlyTokens: Math.max(0, Number(newMonthlyTok) || 0),
                },
            });
            setNewUsername('');
            setNewDisplayName('');
            setNewPassword('');
            setNewRole('user');
            setNewAllowShell(false);
            setNotice('用户创建成功，已自动生成隔离工作区');
            await load();
        }
        catch (err) {
            setError(err instanceof Error ? err.message : '创建失败');
        }
        finally {
            setSubmitting(false);
        }
    };
    const handleSaveEdit = async (userId) => {
        setSubmitting(true);
        setError(null);
        setNotice(null);
        try {
            await updateTenantUser(userId, {
                allowShell: editAllowShell,
                allowedModels: editModels,
                allowedPlugins: editPlugins,
                deniedTools: editDeniedTools,
                ...(editNewPassword.trim() ? { password: editNewPassword.trim() } : {}),
                quota: {
                    dailyRequests: Math.max(0, Number(editDailyReq) || 0),
                    dailyTokens: Math.max(0, Number(editDailyTok) || 0),
                    monthlyTokens: Math.max(0, Number(editMonthlyTok) || 0),
                },
            });
            setEditingUserId(null);
            setNotice('用户权限与配额已保存并实时生效');
            await load();
        }
        catch (err) {
            setError(err instanceof Error ? err.message : '保存失败');
        }
        finally {
            setSubmitting(false);
        }
    };
    const handleToggleDisable = async (u) => {
        setError(null);
        setNotice(null);
        try {
            await updateTenantUser(u.id, { disabled: !u.disabled });
            setNotice(u.disabled ? `已重新启用 ${u.username}` : `已禁用并强制下线 ${u.username}`);
            await load();
        }
        catch (err) {
            setError(err instanceof Error ? err.message : '操作失败');
        }
    };
    const handleRevoke = async (u) => {
        setError(null);
        try {
            await revokeTenantUser(u.id);
            setNotice(`已吊销 ${u.username} 的全部登录会话`);
            await load();
        }
        catch (err) {
            setError(err instanceof Error ? err.message : '操作失败');
        }
    };
    const handleDelete = async (u) => {
        if (!window.confirm(`确认删除用户 "${u.username}"？其历史会话文件将保留在磁盘但无法再登录。`))
            return;
        setError(null);
        try {
            await deleteTenantUser(u.id);
            setNotice(`已删除用户 ${u.username}`);
            await load();
        }
        catch (err) {
            setError(err instanceof Error ? err.message : '删除失败');
        }
    };
    const handleToggleEnabled = async (nextEnabled) => {
        setSubmitting(true);
        setError(null);
        setNotice(null);
        try {
            await setMultiTenancyEnabled(nextEnabled);
            setNotice(nextEnabled
                ? '多租户权限隔离已实时启用！子用户刷新页面后将严格按个人工作区、会话与权限隔离。'
                : '已暂停多租户权限拦截（当前所有访问回退为原生模式）。');
            await load();
        }
        catch (err) {
            setError(err instanceof Error ? err.message : '切换启用状态失败');
        }
        finally {
            setSubmitting(false);
        }
    };
    const editingUser = overview?.users.find((u) => u.id === editingUserId);
    return (_jsxs("div", { className: styles.panel, children: [_jsx(AccountSettingsCard, { user: authStatus.user }), _jsxs("div", { className: styles.headerRow, children: [_jsxs("div", { children: [_jsx("h2", { className: styles.title, children: "\u591A\u79DF\u6237\u4E0E\u6743\u9650\u7BA1\u7406" }), _jsx("p", { className: styles.subtitle, children: "\u96C6\u4E2D\u7BA1\u7406\u5B50\u7528\u6237\u8D26\u53F7\u3001\u4F1A\u8BDD\u4E0E\u5DE5\u4F5C\u533A\u9694\u79BB\u3001\u63D2\u4EF6/\u5DE5\u5177\u6388\u6743\u4EE5\u53CA\u7EDF\u4E00\u6A21\u578B API \u914D\u989D" })] }), _jsxs("div", { className: styles.btnRow, children: [overview && (_jsx("button", { type: "button", className: `${styles.btn} ${overview.config.enabled ? '' : styles.btnPrimary}`, onClick: () => void handleToggleEnabled(!overview.config.enabled), disabled: submitting, children: overview.config.enabled ? '暂停隔离' : '立即启用多租户隔离' })), _jsx("button", { type: "button", className: styles.btn, onClick: () => void load(), disabled: loading, children: loading ? '刷新中…' : '刷新数据' })] })] }), overview && !overview.config.enabled && (_jsx("div", { className: styles.bannerError, children: _jsxs("div", { className: styles.headerRow, children: [_jsxs("span", { children: [_jsx("strong", { children: "\u591A\u79DF\u6237\u6743\u9650\u9694\u79BB\u5F53\u524D\u5904\u4E8E\u3010\u672A\u542F\u7528\u3011\u72B6\u6001\uFF08enabled: false\uFF09" }), "\uFF1A \u5B50\u7528\u6237\u6B64\u65F6\u4ECD\u7EE7\u627F\u7BA1\u7406\u5458\u5B8C\u6574\u6743\u9650\uFF0C\u53EF\u770B\u5230\u5168\u90E8\u5DE5\u4F5C\u533A\u3001\u4F1A\u8BDD\u548C\u63D2\u4EF6\u3002\u8BF7\u70B9\u51FB\u53F3\u4FA7\u6309\u94AE\u7ACB\u5373\u542F\u7528\u3002"] }), _jsx("button", { type: "button", className: `${styles.btn} ${styles.btnPrimary}`, onClick: () => void handleToggleEnabled(true), disabled: submitting, children: "\u7ACB\u5373\u542F\u7528" })] }) })), error && _jsx("div", { className: styles.bannerError, children: error }), notice && _jsx("div", { className: styles.bannerOk, children: notice }), _jsxs("form", { className: styles.card, onSubmit: (e) => void handleCreate(e), children: [_jsxs("div", { className: styles.headerRow, style: { marginBottom: 10 }, children: [_jsx("strong", { children: "\u65B0\u589E\u7528\u6237" }), _jsx("span", { className: styles.subtitle, children: "\u666E\u901A\u5B50\u7528\u6237\u9ED8\u8BA4\u7981\u7528\u672C\u5730 Shell \u5DE5\u5177\u5E76\u5206\u914D\u72EC\u7ACB\u5DE5\u4F5C\u533A\u76EE\u5F55" })] }), _jsxs("div", { className: styles.grid, children: [_jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u7528\u6237\u540D *" }), _jsx("input", { className: styles.input, value: newUsername, onChange: (e) => setNewUsername(e.target.value), placeholder: "\u5982 zhangsan", required: true, minLength: 2 })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u663E\u793A\u540D\u79F0" }), _jsx("input", { className: styles.input, value: newDisplayName, onChange: (e) => setNewDisplayName(e.target.value), placeholder: "\u5982 \u5F20\u4E09" })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u521D\u59CB\u5BC6\u7801 * (\u22656\u4F4D)" }), _jsx("input", { className: styles.input, type: "password", value: newPassword, onChange: (e) => setNewPassword(e.target.value), required: true, minLength: 6 })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u89D2\u8272" }), _jsxs("select", { className: styles.select, value: newRole, onChange: (e) => setNewRole(e.target.value), children: [_jsx("option", { value: "user", children: "\u666E\u901A\u5B50\u7528\u6237" }), _jsx("option", { value: "admin", children: "\u7BA1\u7406\u5458" })] })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u6BCF\u65E5\u8BF7\u6C42\u914D\u989D (0=\u4E0D\u9650)" }), _jsx("input", { className: styles.input, type: "number", min: 0, value: newDailyReq, onChange: (e) => setNewDailyReq(e.target.value) })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u6BCF\u65E5 Token \u914D\u989D (0=\u4E0D\u9650)" }), _jsx("input", { className: styles.input, type: "number", min: 0, value: newDailyTok, onChange: (e) => setNewDailyTok(e.target.value) })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u6BCF\u6708 Token \u914D\u989D (0=\u4E0D\u9650)" }), _jsx("input", { className: styles.input, type: "number", min: 0, value: newMonthlyTok, onChange: (e) => setNewMonthlyTok(e.target.value) })] })] }), _jsxs("div", { className: styles.headerRow, style: { marginTop: 12 }, children: [_jsxs("label", { className: styles.checkItem, children: [_jsx("input", { type: "checkbox", checked: newAllowShell, onChange: (e) => setNewAllowShell(e.target.checked) }), "\u5141\u8BB8\u4F7F\u7528\u672C\u5730 Shell/\u7EC8\u7AEF\u5DE5\u5177\uFF08\u9AD8\u5371\uFF0C\u5EFA\u8BAE\u4EC5\u5BF9\u53D7\u4FE1\u4EFB\u7814\u53D1\u5F00\u653E\uFF09"] }), _jsx("button", { type: "submit", className: `${styles.btn} ${styles.btnPrimary}`, disabled: submitting, children: submitting ? '创建中…' : '创建用户' })] })] }), _jsxs("div", { className: styles.card, children: [_jsxs("strong", { style: { display: 'block', marginBottom: 10 }, children: ["\u8D26\u53F7\u5217\u8868\uFF08\u5171 ", overview?.users.length ?? 0, " \u4EBA\uFF09"] }), _jsx("div", { className: styles.tableWrap, children: _jsxs("table", { className: styles.table, children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "\u7528\u6237" }), _jsx("th", { children: "\u89D2\u8272 / \u72B6\u6001" }), _jsx("th", { children: "\u4F1A\u8BDD\u6570" }), _jsx("th", { children: "Shell \u6743\u9650" }), _jsx("th", { children: "\u6A21\u578B\u9650\u5236" }), _jsx("th", { children: "\u4ECA\u65E5 / \u672C\u6708\u7528\u91CF" }), _jsx("th", { children: "\u64CD\u4F5C" })] }) }), _jsx("tbody", { children: (overview?.users ?? []).map((u) => (_jsxs("tr", { children: [_jsxs("td", { children: [_jsx("div", { children: _jsx("strong", { children: u.displayName }) }), _jsx("div", { className: styles.subtitle, children: u.username })] }), _jsxs("td", { children: [_jsx("span", { className: `${styles.badge} ${u.role === 'admin' ? '' : styles.badgeMuted}`, children: u.role === 'admin' ? '管理员' : '子用户' }), ' ', u.disabled && _jsx("span", { className: `${styles.badge} ${styles.badgeDanger}`, children: "\u5DF2\u7981\u7528" })] }), _jsx("td", { children: u.sessionCount ?? 0 }), _jsx("td", { children: u.allowShell ? '允许' : '禁用' }), _jsx("td", { children: u.allowedModels.length === 0 ? '全部模型' : `${u.allowedModels.length} 个模型` }), _jsx("td", { children: u.usage ? `${u.usage.daily.requests} 次 / ${u.usage.daily.totalTokens} tok (月 ${u.usage.monthlyTokens})` : '-' }), _jsx("td", { children: _jsxs("div", { className: styles.btnRow, children: [_jsx("button", { type: "button", className: styles.btn, onClick: () => startEdit(u), children: "\u6743\u9650\u4E0E\u914D\u989D" }), _jsx("button", { type: "button", className: styles.btn, onClick: () => void handleRevoke(u), children: "\u8E22\u4E0B\u7EBF" }), _jsx("button", { type: "button", className: styles.btn, onClick: () => void handleToggleDisable(u), children: u.disabled ? '启用' : '禁用' }), _jsx("button", { type: "button", className: `${styles.btn} ${styles.btnDanger}`, onClick: () => void handleDelete(u), children: "\u5220\u9664" })] }) })] }, u.id))) })] }) })] }), editingUser && overview && (_jsxs("div", { className: styles.card, children: [_jsxs("div", { className: styles.headerRow, style: { marginBottom: 12 }, children: [_jsxs("strong", { children: ["\u7F16\u8F91\u6743\u9650\u4E0E API \u5206\u914D\uFF1A", editingUser.displayName, " (", editingUser.username, ")"] }), _jsx("button", { type: "button", className: styles.btn, onClick: () => setEditingUserId(null), children: "\u53D6\u6D88" })] }), _jsxs("div", { className: styles.grid, style: { marginBottom: 12 }, children: [_jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u91CD\u7F6E\u5BC6\u7801\uFF08\u7559\u7A7A\u4E0D\u4FEE\u6539\uFF09" }), _jsx("input", { className: styles.input, type: "password", value: editNewPassword, onChange: (e) => setEditNewPassword(e.target.value), placeholder: "\u8F93\u5165\u65B0\u5BC6\u7801 (\u22656\u4F4D)" })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u6BCF\u65E5\u8BF7\u6C42\u4E0A\u9650 (0=\u4E0D\u9650)" }), _jsx("input", { className: styles.input, type: "number", min: 0, value: editDailyReq, onChange: (e) => setEditDailyReq(e.target.value) })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u6BCF\u65E5 Token \u4E0A\u9650 (0=\u4E0D\u9650)" }), _jsx("input", { className: styles.input, type: "number", min: 0, value: editDailyTok, onChange: (e) => setEditDailyTok(e.target.value) })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u6BCF\u6708 Token \u4E0A\u9650 (0=\u4E0D\u9650)" }), _jsx("input", { className: styles.input, type: "number", min: 0, value: editMonthlyTok, onChange: (e) => setEditMonthlyTok(e.target.value) })] })] }), _jsx("div", { style: { marginBottom: 12 }, children: _jsxs("label", { className: styles.checkItem, children: [_jsx("input", { type: "checkbox", checked: editAllowShell, onChange: (e) => setEditAllowShell(e.target.checked) }), _jsx("strong", { children: "\u5141\u8BB8\u672C\u5730 Shell / Terminal \u5DE5\u5177" })] }) }), overview.models.length > 0 && (_jsxs("div", { style: { marginBottom: 12 }, children: [_jsx("strong", { children: "\u53EF\u7528\u6A21\u578B\u767D\u540D\u5355" }), _jsx("span", { className: styles.subtitle, children: "\uFF08\u4E0D\u52FE\u9009\u4EFB\u4F55\u9879\u8868\u793A\u5141\u8BB8\u5168\u90E8\u5DF2\u914D\u7F6E\u6A21\u578B\uFF09" }), _jsx("div", { className: styles.checkGrid, children: overview.models.map((m) => (_jsxs("label", { className: styles.checkItem, children: [_jsx("input", { type: "checkbox", checked: editModels.includes(m.id), onChange: () => toggleInList(editModels, m.id, setEditModels) }), m.label] }, m.id))) })] })), overview.tools.length > 0 && (_jsxs("div", { style: { marginBottom: 12 }, children: [_jsx("strong", { children: "\u7981\u7528\u7279\u5B9A\u5DE5\u5177\uFF08\u52FE\u9009\u5373\u5BF9\u8BE5\u7528\u6237\u9690\u85CF\u5E76\u62E6\u622A\uFF09" }), _jsx("div", { className: styles.checkGrid, children: overview.tools.map((t) => (_jsxs("label", { className: styles.checkItem, children: [_jsx("input", { type: "checkbox", checked: editDeniedTools.includes(t.name), onChange: () => toggleInList(editDeniedTools, t.name, setEditDeniedTools) }), t.name, t.highRisk ? ' (高危)' : ''] }, t.name))) })] })), overview.plugins.length > 0 && (_jsxs("div", { style: { marginBottom: 12 }, children: [_jsx("strong", { children: "\u5141\u8BB8\u4F7F\u7528\u7684\u6269\u5C55\u63D2\u4EF6" }), _jsx("div", { className: styles.checkGrid, children: overview.plugins.map((p) => (_jsxs("label", { className: styles.checkItem, children: [_jsx("input", { type: "checkbox", checked: editPlugins.includes(p.id), onChange: () => toggleInList(editPlugins, p.id, setEditPlugins) }), p.name] }, p.id))) })] })), _jsx("div", { className: styles.btnRow, children: _jsx("button", { type: "button", className: `${styles.btn} ${styles.btnPrimary}`, onClick: () => void handleSaveEdit(editingUser.id), disabled: submitting, children: submitting ? '保存中…' : '保存更改' }) })] }))] }));
}
