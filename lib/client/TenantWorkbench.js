import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DEFAULT_LOGIN_PAGE_CONFIG } from "../store/types.js";
import { AUTH_CHANGED_EVENT, bootstrapAdmin, createTenantUser, deleteTenantUser, fetchAdminOverview, fetchAuthStatus, fetchFeedbackList, isDesktopTransport, loginWithPassword, revokeTenantUser, setMultiTenancyEnabled, updateTenantUser, } from "./api.js";
import { AuditLogsTab } from "./AuditLogsTab.js";
import { DesktopUnsupportedNotice } from "./DesktopUnsupportedNotice.js";
import { AdminFeedbackTab, SubUserFeedbackTab } from "./FeedbackTab.js";
import { LoginPageSettingsTab } from "./LoginPageSettingsTab.js";
import styles from './styles.module.css';
import { UsageTrendChart } from "./UsageTrendChart.js";
import { AccountSettingsCard } from "./UserBadge.js";
const PERMISSION_TEMPLATES = [
    {
        id: 'readonly-qa',
        label: '仅问答（安全只读）',
        role: 'user',
        allowShell: false,
        denyHighRisk: true,
        dailyRequests: 200,
        dailyTokens: 500_000,
        monthlyTokens: 5_000_000,
    },
    {
        id: 'dev-member',
        label: '研发成员（含 Shell）',
        role: 'user',
        allowShell: true,
        denyHighRisk: false,
        dailyRequests: 0,
        dailyTokens: 0,
        monthlyTokens: 0,
    },
    {
        id: 'temp-trial',
        label: '临时试用（7 天）',
        role: 'user',
        allowShell: false,
        denyHighRisk: true,
        dailyRequests: 50,
        dailyTokens: 200_000,
        monthlyTokens: 1_000_000,
        expireDays: 7,
    },
    {
        id: 'sys-admin',
        label: '系统管理员',
        role: 'admin',
        allowShell: true,
        denyHighRisk: false,
        dailyRequests: 0,
        dailyTokens: 0,
        monthlyTokens: 0,
    },
];
function formatNumber(n) {
    if (!Number.isFinite(n) || n <= 0)
        return '0';
    if (n >= 1_000_000)
        return `${(n / 1_000_000).toFixed(2)}M`;
    if (n >= 10_000)
        return `${(n / 1_000).toFixed(1)}K`;
    return String(n);
}
function usageRatio(used, limit) {
    if (!limit || limit <= 0)
        return 0;
    return Math.min(100, Math.round((used / limit) * 100));
}
function progressClass(pct) {
    const base = styles.wbProgressFill ?? '';
    if (pct >= 90)
        return `${base} ${styles.wbProgressDanger ?? ''}`.trim();
    if (pct >= 70)
        return `${base} ${styles.wbProgressWarn ?? ''}`.trim();
    return base;
}
function parseListInput(raw) {
    return raw
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
}
/** 保留路径尾部关键目录（如 .../tenants/alice），避免公共前缀占满列宽 */
function formatTailPath(raw) {
    if (!raw)
        return '默认隔离目录';
    const normalized = raw.replaceAll('\\', '/');
    const parts = normalized.split('/').filter(Boolean);
    if (parts.length <= 2)
        return normalized;
    return `…/${parts.slice(-2).join('/')}`;
}
function toDateInputValue(ts) {
    if (!ts || !Number.isFinite(ts) || ts <= 0)
        return '';
    const d = new Date(ts);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function fromDateInputValue(val) {
    const trimmed = val.trim();
    if (!trimmed)
        return null;
    const [y, m, d] = trimmed.split('-').map(Number);
    if (!y || !m || !d)
        return null;
    return new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
}
function daysFromNowDateInput(days) {
    return toDateInputValue(Date.now() + days * 24 * 60 * 60 * 1000);
}
function getExpiryMeta(expiresAt) {
    if (!expiresAt || !Number.isFinite(expiresAt) || expiresAt <= 0) {
        return { label: '永久', kind: 'none' };
    }
    const diffMs = expiresAt - Date.now();
    if (diffMs <= 0) {
        return { label: '已过期', kind: 'expired' };
    }
    const days = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
    if (days <= 7) {
        return { label: `剩 ${days} 天`, kind: 'warn' };
    }
    return { label: `${toDateInputValue(expiresAt)} 止`, kind: 'ok' };
}
export function TenantWorkbench() {
    const [activeTab, setActiveTab] = useState('users');
    const [subUserTab, setSubUserTab] = useState('quota');
    const [openFeedbackCount, setOpenFeedbackCount] = useState(0);
    const [authStatus, setAuthStatus] = useState(null);
    const [overview, setOverview] = useState(null);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState(null);
    const [notice, setNotice] = useState(null);
    // 初始化 / 登录表单
    const [initUsername, setInitUsername] = useState('admin');
    const [initDisplayName, setInitDisplayName] = useState('系统管理员');
    const [initPassword, setInitPassword] = useState('');
    const [initConfirm, setInitConfirm] = useState('');
    // 用户列表筛选与固定定位的行内更多菜单
    const [searchQuery, setSearchQuery] = useState('');
    const [roleFilter, setRoleFilter] = useState('all');
    const [statusFilter, setStatusFilter] = useState('all');
    const [rowMenu, setRowMenu] = useState(null);
    // 工具与模型筛选
    const [toolSearch, setToolSearch] = useState('');
    const [modelSearch, setModelSearch] = useState('');
    const [modelProviderFilter, setModelProviderFilter] = useState('all');
    // 新增用户弹窗
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [newUsername, setNewUsername] = useState('');
    const [newDisplayName, setNewDisplayName] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [newRole, setNewRole] = useState('user');
    const [newAllowShell, setNewAllowShell] = useState(false);
    const [newDeniedTools, setNewDeniedTools] = useState([]);
    const [newDailyReq, setNewDailyReq] = useState('0');
    const [newDailyTok, setNewDailyTok] = useState('0');
    const [newMonthlyTok, setNewMonthlyTok] = useState('0');
    const [newExpiresDate, setNewExpiresDate] = useState('');
    // 重置密码弹窗
    const [resetPwdUser, setResetPwdUser] = useState(null);
    const [resetPwdValue, setResetPwdValue] = useState('');
    // 左右分栏选中用户
    const [selectedUserId, setSelectedUserId] = useState(null);
    const [pickerSearch, setPickerSearch] = useState('');
    // 选中用户的草稿编辑态
    const [draftRole, setDraftRole] = useState('user');
    const [draftAllowShell, setDraftAllowShell] = useState(false);
    const [draftExpiresDate, setDraftExpiresDate] = useState('');
    const [draftDeniedTools, setDraftDeniedTools] = useState([]);
    const [draftAllowedToolsText, setDraftAllowedToolsText] = useState('');
    const [draftModels, setDraftModels] = useState([]);
    const [draftDailyReq, setDraftDailyReq] = useState('0');
    const [draftDailyTok, setDraftDailyTok] = useState('0');
    const [draftMonthlyTok, setDraftMonthlyTok] = useState('0');
    const [draftPlugins, setDraftPlugins] = useState([]);
    const [draftCustomPluginsText, setDraftCustomPluginsText] = useState('');
    const [draftKnowledgeBases, setDraftKnowledgeBases] = useState([]);
    const [draftWeknoraAllowWrite, setDraftWeknoraAllowWrite] = useState(false);
    const [kbSearch, setKbSearch] = useState('');
    const syncDraftFromUser = useCallback((u, installedPluginIds) => {
        if (!u)
            return;
        setDraftRole(u.role);
        setDraftAllowShell(u.allowShell);
        setDraftExpiresDate(toDateInputValue(u.expiresAt));
        setDraftDeniedTools([...u.deniedTools]);
        setDraftAllowedToolsText(u.allowedTools.join('\n'));
        setDraftModels([...u.allowedModels]);
        setDraftDailyReq(String(u.quota.dailyRequests));
        setDraftDailyTok(String(u.quota.dailyTokens));
        setDraftMonthlyTok(String(u.quota.monthlyTokens));
        const known = u.allowedPlugins.filter((p) => installedPluginIds.has(p));
        const custom = u.allowedPlugins.filter((p) => !installedPluginIds.has(p));
        setDraftPlugins(known);
        setDraftCustomPluginsText(custom.join('\n'));
        setDraftKnowledgeBases([...(u.allowedKnowledgeBases ?? [])]);
        setDraftWeknoraAllowWrite(typeof u.weknoraAllowWrite === 'boolean' ? u.weknoraAllowWrite : u.role === 'admin');
    }, []);
    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const status = await fetchAuthStatus();
            setAuthStatus(status);
            if (status.authenticated && status.user?.role === 'admin') {
                const data = await fetchAdminOverview();
                setOverview(data);
                void fetchFeedbackList()
                    .then((res) => setOpenFeedbackCount(res.openCount))
                    .catch(() => { });
                const installedSet = new Set(data.plugins.map((p) => p.id));
                setSelectedUserId((prev) => {
                    const exists = prev && data.users.some((u) => u.id === prev);
                    const nextId = exists
                        ? prev
                        : (data.users.find((u) => u.role === 'user')?.id ?? data.users[0]?.id ?? null);
                    const target = data.users.find((u) => u.id === nextId);
                    syncDraftFromUser(target, installedSet);
                    return nextId;
                });
            }
            else {
                setOverview(null);
            }
        }
        catch (err) {
            setError(err instanceof Error ? err.message : '加载多租户数据失败');
        }
        finally {
            setLoading(false);
        }
    }, [syncDraftFromUser]);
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
    // 点击空白处、滚动或缩放窗口时关闭固定定位的行内菜单
    useEffect(() => {
        if (!rowMenu)
            return;
        const close = () => setRowMenu(null);
        window.addEventListener('click', close);
        window.addEventListener('resize', close);
        window.addEventListener('scroll', close, true);
        return () => {
            window.removeEventListener('click', close);
            window.removeEventListener('resize', close);
            window.removeEventListener('scroll', close, true);
        };
    }, [rowMenu]);
    const installedPluginIds = useMemo(() => new Set((overview?.plugins ?? []).map((p) => p.id)), [overview?.plugins]);
    const highRiskToolNames = useMemo(() => (overview?.tools ?? []).filter((t) => t.highRisk).map((t) => t.name), [overview?.tools]);
    const selectedUser = useMemo(() => overview?.users.find((u) => u.id === selectedUserId) ?? null, [overview?.users, selectedUserId]);
    const selectUser = (u) => {
        setSelectedUserId(u.id);
        syncDraftFromUser(u, installedPluginIds);
        setNotice(null);
        setError(null);
    };
    const jumpToUserTab = (u, tab) => {
        selectUser(u);
        setActiveTab(tab);
    };
    const openRowDropdown = (e, user) => {
        e.stopPropagation();
        if (rowMenu?.user.id === user.id) {
            setRowMenu(null);
            return;
        }
        const rect = e.currentTarget.getBoundingClientRect();
        const menuHeight = 166;
        const openUp = rect.bottom + menuHeight + 12 > window.innerHeight;
        const top = openUp ? Math.max(8, rect.top - menuHeight - 4) : rect.bottom + 4;
        const right = Math.max(8, window.innerWidth - rect.right);
        setRowMenu({ user, top, right });
    };
    const handleCopyPath = async (path) => {
        if (!path)
            return;
        try {
            await navigator.clipboard.writeText(path);
            setError(null);
            setNotice(`已复制工作区路径：${path}`);
        }
        catch {
            setNotice(`工作区路径：${path}`);
        }
    };
    const applyTemplateToCreate = (tpl) => {
        setNewRole(tpl.role);
        setNewAllowShell(tpl.allowShell);
        setNewDeniedTools(tpl.denyHighRisk ? [...highRiskToolNames] : []);
        setNewDailyReq(String(tpl.dailyRequests));
        setNewDailyTok(String(tpl.dailyTokens));
        setNewMonthlyTok(String(tpl.monthlyTokens));
        setNewExpiresDate(tpl.expireDays ? daysFromNowDateInput(tpl.expireDays) : '');
    };
    const applyTemplateToDraft = (tpl) => {
        setDraftRole(tpl.role);
        setDraftAllowShell(tpl.allowShell);
        setDraftDeniedTools(tpl.denyHighRisk ? [...highRiskToolNames] : []);
        setDraftDailyReq(String(tpl.dailyRequests));
        setDraftDailyTok(String(tpl.dailyTokens));
        setDraftMonthlyTok(String(tpl.monthlyTokens));
        setDraftExpiresDate(tpl.expireDays ? daysFromNowDateInput(tpl.expireDays) : '');
        setNotice(`已套用「${tpl.label}」模板（记得点击右上角保存生效）`);
    };
    const filteredUsers = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return (overview?.users ?? []).filter((u) => {
            const expired = getExpiryMeta(u.expiresAt).kind === 'expired';
            if (roleFilter !== 'all' && u.role !== roleFilter)
                return false;
            if (statusFilter === 'active' && (u.disabled || expired))
                return false;
            if (statusFilter === 'disabled' && !u.disabled)
                return false;
            if (statusFilter === 'expired' && !expired)
                return false;
            if (!q)
                return true;
            return (u.username.toLowerCase().includes(q) ||
                u.displayName.toLowerCase().includes(q) ||
                (u.workspaceDir ?? '').toLowerCase().includes(q));
        });
    }, [overview?.users, searchQuery, roleFilter, statusFilter]);
    const pickerUsers = useMemo(() => {
        const q = pickerSearch.trim().toLowerCase();
        return (overview?.users ?? []).filter((u) => {
            if (!q)
                return true;
            return u.username.toLowerCase().includes(q) || u.displayName.toLowerCase().includes(q);
        });
    }, [overview?.users, pickerSearch]);
    const groupedTools = useMemo(() => {
        const q = toolSearch.trim().toLowerCase();
        const map = new Map();
        for (const tool of overview?.tools ?? []) {
            if (q &&
                !tool.name.toLowerCase().includes(q) &&
                !(tool.description ?? '').toLowerCase().includes(q) &&
                !(tool.category ?? '').toLowerCase().includes(q)) {
                continue;
            }
            const key = tool.category || '其他工具';
            const arr = map.get(key) ?? [];
            arr.push(tool);
            map.set(key, arr);
        }
        return [...map.entries()];
    }, [overview?.tools, toolSearch]);
    const modelProviders = useMemo(() => {
        const counts = new Map();
        for (const m of overview?.models ?? []) {
            const p = m.provider || 'other';
            counts.set(p, (counts.get(p) ?? 0) + 1);
        }
        return [...counts.entries()];
    }, [overview?.models]);
    const filteredModels = useMemo(() => {
        const q = modelSearch.trim().toLowerCase();
        return (overview?.models ?? []).filter((m) => {
            if (modelProviderFilter !== 'all' && m.provider !== modelProviderFilter)
                return false;
            if (!q)
                return true;
            return (m.label.toLowerCase().includes(q) ||
                m.id.toLowerCase().includes(q) ||
                m.provider.toLowerCase().includes(q));
        });
    }, [overview?.models, modelSearch, modelProviderFilter]);
    const stats = useMemo(() => {
        const users = overview?.users ?? [];
        const activeCount = users.filter((u) => !u.disabled && getExpiryMeta(u.expiresAt).kind !== 'expired').length;
        const adminCount = users.filter((u) => u.role === 'admin').length;
        const todayRequests = users.reduce((sum, u) => sum + (u.usage?.daily.requests ?? 0), 0);
        const todayTokens = users.reduce((sum, u) => sum + (u.usage?.daily.totalTokens ?? 0), 0);
        const monthlyTokens = users.reduce((sum, u) => sum + (u.usage?.monthlyTokens ?? 0), 0);
        return {
            totalUsers: users.length,
            activeCount,
            adminCount,
            normalCount: users.length - adminCount,
            todayRequests,
            todayTokens,
            monthlyTokens,
            modelCount: overview?.models.length ?? 0,
            pluginCount: overview?.plugins.length ?? 0,
        };
    }, [overview]);
    const toggleItem = (list, value, setter) => {
        if (list.includes(value))
            setter(list.filter((item) => item !== value));
        else
            setter([...list, value]);
    };
    // ===== 认证操作 =====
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
    const handleLogin = async (e) => {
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
    // ===== 管理员操作 =====
    const handleToggleGlobalEnabled = async () => {
        if (!overview)
            return;
        const next = !overview.config.enabled;
        if (!next && !window.confirm('确认临时停用多租户拦截？停用后将不再强制登录校验。'))
            return;
        setSubmitting(true);
        setError(null);
        setNotice(null);
        try {
            await setMultiTenancyEnabled(next);
            setNotice(next ? '已启用多租户权限管控' : '已临时停用多租户拦截');
            await load();
        }
        catch (err) {
            setError(err instanceof Error ? err.message : '切换失败');
        }
        finally {
            setSubmitting(false);
        }
    };
    const handleCreateUser = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        setError(null);
        setNotice(null);
        try {
            const created = await createTenantUser({
                username: newUsername.trim(),
                displayName: newDisplayName.trim() || undefined,
                password: newPassword,
                role: newRole,
                allowShell: newAllowShell,
                allowedModels: [],
                allowedPlugins: [],
                allowedTools: [],
                deniedTools: newDeniedTools,
                expiresAt: fromDateInputValue(newExpiresDate),
                quota: {
                    dailyRequests: Math.max(0, Number(newDailyReq) || 0),
                    dailyTokens: Math.max(0, Number(newDailyTok) || 0),
                    monthlyTokens: Math.max(0, Number(newMonthlyTok) || 0),
                },
            });
            setShowCreateModal(false);
            setNewUsername('');
            setNewDisplayName('');
            setNewPassword('');
            setNewRole('user');
            setNewAllowShell(false);
            setNewDeniedTools([]);
            setNewDailyReq('0');
            setNewDailyTok('0');
            setNewMonthlyTok('0');
            setNewExpiresDate('');
            setSelectedUserId(created.id);
            setNotice(`用户 ${created.displayName} (${created.username}) 创建成功，已自动初始化隔离工作区`);
            await load();
        }
        catch (err) {
            setError(err instanceof Error ? err.message : '创建用户失败');
        }
        finally {
            setSubmitting(false);
        }
    };
    const handleResetPassword = async (e) => {
        e.preventDefault();
        if (!resetPwdUser)
            return;
        setSubmitting(true);
        setError(null);
        setNotice(null);
        try {
            await updateTenantUser(resetPwdUser.id, { password: resetPwdValue });
            setNotice(`已重置 ${resetPwdUser.username} 的密码并强制下线旧会话`);
            setResetPwdUser(null);
            setResetPwdValue('');
            await load();
        }
        catch (err) {
            setError(err instanceof Error ? err.message : '重置密码失败');
        }
        finally {
            setSubmitting(false);
        }
    };
    const handleSavePermissions = async () => {
        if (!selectedUser)
            return;
        setSubmitting(true);
        setError(null);
        setNotice(null);
        try {
            await updateTenantUser(selectedUser.id, {
                role: draftRole,
                allowShell: draftAllowShell,
                expiresAt: fromDateInputValue(draftExpiresDate),
                deniedTools: draftDeniedTools,
                allowedTools: parseListInput(draftAllowedToolsText),
                quota: {
                    dailyRequests: Math.max(0, Number(draftDailyReq) || 0),
                    dailyTokens: Math.max(0, Number(draftDailyTok) || 0),
                    monthlyTokens: Math.max(0, Number(draftMonthlyTok) || 0),
                },
            });
            setNotice(`已保存 ${selectedUser.displayName} 的角色、有效期与工具权限`);
            await load();
        }
        catch (err) {
            setError(err instanceof Error ? err.message : '保存权限失败');
        }
        finally {
            setSubmitting(false);
        }
    };
    const handleSaveQuotas = async () => {
        if (!selectedUser)
            return;
        setSubmitting(true);
        setError(null);
        setNotice(null);
        try {
            await updateTenantUser(selectedUser.id, {
                allowedModels: draftModels,
                quota: {
                    dailyRequests: Math.max(0, Number(draftDailyReq) || 0),
                    dailyTokens: Math.max(0, Number(draftDailyTok) || 0),
                    monthlyTokens: Math.max(0, Number(draftMonthlyTok) || 0),
                },
            });
            setNotice(`已保存 ${selectedUser.displayName} 的模型白名单与 API 配额`);
            await load();
        }
        catch (err) {
            setError(err instanceof Error ? err.message : '保存配额失败');
        }
        finally {
            setSubmitting(false);
        }
    };
    const filteredKnowledgeBases = useMemo(() => {
        const q = kbSearch.trim().toLowerCase();
        return (overview?.knowledgeBases ?? []).filter((kb) => {
            if (!q)
                return true;
            return (kb.name.toLowerCase().includes(q) ||
                kb.id.toLowerCase().includes(q) ||
                (kb.description ?? '').toLowerCase().includes(q));
        });
    }, [overview?.knowledgeBases, kbSearch]);
    const weknoraPluginId = useMemo(() => (overview?.plugins ?? []).find((p) => p.id.includes('weknora'))?.id ?? null, [overview?.plugins]);
    const showKnowledgeBaseSection = Boolean(overview?.weknoraAvailable ||
        weknoraPluginId ||
        (overview?.knowledgeBases?.length ?? 0) > 0 ||
        (selectedUser?.allowedKnowledgeBases?.length ?? 0) > 0);
    const toggleKnowledgeBase = (kbId) => {
        const exists = draftKnowledgeBases.includes(kbId);
        const next = exists ? draftKnowledgeBases.filter((id) => id !== kbId) : [...draftKnowledgeBases, kbId];
        setDraftKnowledgeBases(next);
        // 勾选知识库空间时自动勾选 WeKnora 插件，避免管理员漏开插件白名单
        if (!exists && weknoraPluginId && !draftPlugins.includes(weknoraPluginId)) {
            setDraftPlugins([...draftPlugins, weknoraPluginId]);
        }
    };
    const handleSavePlugins = async () => {
        if (!selectedUser)
            return;
        setSubmitting(true);
        setError(null);
        setNotice(null);
        try {
            const merged = Array.from(new Set([...draftPlugins, ...parseListInput(draftCustomPluginsText)]));
            await updateTenantUser(selectedUser.id, {
                allowedPlugins: merged,
                allowedKnowledgeBases: draftKnowledgeBases,
                weknoraAllowWrite: draftWeknoraAllowWrite,
            });
            setNotice(`已保存 ${selectedUser.displayName} 的插件与知识库空间授权`);
            await load();
        }
        catch (err) {
            setError(err instanceof Error ? err.message : '保存插件与知识库授权失败');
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
            setNotice(u.disabled ? `已启用 ${u.username}` : `已禁用并踢下线 ${u.username}`);
            await load();
        }
        catch (err) {
            setError(err instanceof Error ? err.message : '操作失败');
        }
    };
    const handleRevoke = async (u) => {
        setError(null);
        setNotice(null);
        try {
            await revokeTenantUser(u.id);
            setNotice(`已吊销 ${u.username} 的全部登录会话`);
            await load();
        }
        catch (err) {
            setError(err instanceof Error ? err.message : '强制下线失败');
        }
    };
    const handleDelete = async (u) => {
        if (!window.confirm(`确认删除用户 "${u.username}"？其历史会话文件将保留在磁盘但无法再登录。`))
            return;
        setError(null);
        setNotice(null);
        try {
            await deleteTenantUser(u.id);
            setNotice(`已删除用户 ${u.username}`);
            await load();
        }
        catch (err) {
            setError(err instanceof Error ? err.message : '删除失败');
        }
    };
    // ===== 非管理员 / 未初始化 / 未登录状态 =====
    if (loading && !authStatus) {
        return (_jsx("div", { className: styles.workbench, children: _jsx("div", { className: styles.wbBody, children: "\u6B63\u5728\u52A0\u8F7D\u591A\u79DF\u6237\u63A7\u5236\u53F0\u2026" }) }));
    }
    if (authStatus?.desktopUnsupported) {
        return (_jsxs("div", { className: styles.workbench, children: [_jsx("div", { className: styles.wbHeader, children: _jsx("div", { className: styles.wbBrand, children: "\u591A\u79DF\u6237\u63A7\u5236\u53F0 \u00B7 Desktop \u6A21\u5F0F\u5DF2\u4F11\u7720" }) }), _jsx("div", { className: styles.wbBody, children: _jsx(DesktopUnsupportedNotice, {}) })] }));
    }
    if (authStatus?.needsBootstrap) {
        return (_jsxs("div", { className: styles.workbench, children: [_jsx("div", { className: styles.wbHeader, children: _jsx("div", { className: styles.wbBrand, children: "\u591A\u79DF\u6237\u63A7\u5236\u53F0 \u00B7 \u9996\u6B21\u521D\u59CB\u5316" }) }), _jsx("div", { className: styles.wbBody, children: _jsxs("div", { style: { maxWidth: 540 }, children: [_jsx("h2", { className: styles.title, children: "\u521D\u59CB\u5316\u7CFB\u7EDF\u7BA1\u7406\u5458" }), _jsx("p", { className: styles.subtitle, children: "\u521D\u59CB\u5316\u5B8C\u6210\u524D\u4E0D\u4F1A\u62E6\u622A\u73B0\u6709\u8FDE\u63A5\uFF1B\u521B\u5EFA\u7BA1\u7406\u5458\u540E\uFF0C\u5373\u53EF\u5728\u672C\u63A7\u5236\u53F0\u96C6\u4E2D\u7BA1\u7406\u7528\u6237\u3001\u6743\u9650\u3001API \u989D\u5EA6\u3001\u63D2\u4EF6\u4E0E\u767B\u5F55\u9875\u5916\u89C2\u3002" }), error && _jsx("div", { className: styles.bannerError, style: { marginTop: 12 }, children: error }), _jsxs("form", { className: styles.card, style: { marginTop: 14 }, onSubmit: (e) => void handleBootstrap(e), children: [_jsxs("div", { className: styles.gridTwo, children: [_jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u7BA1\u7406\u5458\u7528\u6237\u540D *" }), _jsx("input", { className: styles.input, value: initUsername, onChange: (e) => setInitUsername(e.target.value), required: true, minLength: 2 })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u663E\u793A\u540D\u79F0" }), _jsx("input", { className: styles.input, value: initDisplayName, onChange: (e) => setInitDisplayName(e.target.value) })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u5BC6\u7801 * (\u81F3\u5C11 6 \u4F4D)" }), _jsx("input", { className: styles.input, type: "password", value: initPassword, onChange: (e) => setInitPassword(e.target.value), required: true, minLength: 6 })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u786E\u8BA4\u5BC6\u7801 *" }), _jsx("input", { className: styles.input, type: "password", value: initConfirm, onChange: (e) => setInitConfirm(e.target.value), required: true, minLength: 6 })] })] }), _jsx("div", { className: styles.btnRow, style: { marginTop: 16 }, children: _jsx("button", { type: "submit", className: `${styles.btn} ${styles.btnPrimary}`, disabled: submitting, children: submitting ? '初始化中…' : '创建管理员并启用多租户' }) })] })] }) })] }));
    }
    if (!authStatus?.authenticated) {
        return (_jsxs("div", { className: styles.workbench, children: [_jsx("div", { className: styles.wbHeader, children: _jsx("div", { className: styles.wbBrand, children: "\u591A\u79DF\u6237\u63A7\u5236\u53F0 \u00B7 \u8D26\u53F7\u767B\u5F55" }) }), _jsx("div", { className: styles.wbBody, children: _jsxs("div", { style: { maxWidth: 400 }, children: [_jsx("h2", { className: styles.title, children: "\u767B\u5F55\u591A\u79DF\u6237\u63A7\u5236\u53F0" }), _jsx("p", { className: styles.subtitle, children: "\u8BF7\u4F7F\u7528\u7BA1\u7406\u5458\u8D26\u53F7\u767B\u5F55\u4EE5\u7BA1\u7406\u7528\u6237\u3001\u5DE5\u5177\u6743\u9650\u3001API \u989D\u5EA6\u4E0E\u767B\u5F55\u9875\u6837\u5F0F\u3002" }), error && _jsx("div", { className: styles.bannerError, style: { marginTop: 12 }, children: error }), _jsxs("form", { className: styles.card, style: { marginTop: 14 }, onSubmit: (e) => void handleLogin(e), children: [_jsxs("div", { className: styles.field, style: { marginBottom: 12 }, children: [_jsx("label", { children: "\u7528\u6237\u540D" }), _jsx("input", { className: styles.input, value: initUsername, onChange: (e) => setInitUsername(e.target.value), required: true })] }), _jsxs("div", { className: styles.field, style: { marginBottom: 16 }, children: [_jsx("label", { children: "\u5BC6\u7801" }), _jsx("input", { className: styles.input, type: "password", value: initPassword, onChange: (e) => setInitPassword(e.target.value), required: true })] }), _jsx("button", { type: "submit", className: `${styles.btn} ${styles.btnPrimary}`, disabled: submitting, children: submitting ? '登录中…' : '登录' })] })] }) })] }));
    }
    // 普通子用户视图：展示账号操作（改密/退出登录）、个人配额进度、用量统计与近 14 天趋势
    if (authStatus.user?.role !== 'admin') {
        const me = authStatus.user;
        const exp = getExpiryMeta(me?.expiresAt);
        const daily = me?.usage?.daily ?? { requests: 0, inputTokens: 0, outputTokens: 0, totalTokens: 0 };
        const monthlyTokens = me?.usage?.monthlyTokens ?? 0;
        const trend = me?.usage?.trend ?? [];
        const dailyReqLimit = me?.quota.dailyRequests ?? 0;
        const dailyTokenLimit = me?.quota.dailyTokens ?? 0;
        const monthlyTokenLimit = me?.quota.monthlyTokens ?? 0;
        const reqPct = usageRatio(daily.requests, dailyReqLimit);
        const dailyTokenPct = usageRatio(daily.totalTokens, dailyTokenLimit);
        const monthlyTokenPct = usageRatio(monthlyTokens, monthlyTokenLimit);
        const remainingReqs = dailyReqLimit > 0 ? Math.max(0, dailyReqLimit - daily.requests) : null;
        const remainingDailyTokens = dailyTokenLimit > 0 ? Math.max(0, dailyTokenLimit - daily.totalTokens) : null;
        const remainingMonthlyTokens = monthlyTokenLimit > 0 ? Math.max(0, monthlyTokenLimit - monthlyTokens) : null;
        return (_jsxs("div", { className: styles.workbench, children: [_jsxs("div", { className: styles.wbHeader, children: [_jsxs("div", { className: styles.wbHeaderLeft, children: [_jsx("div", { className: styles.wbBrand, children: "\u6211\u7684\u8D26\u53F7\u4E0E\u914D\u989D" }), _jsxs("div", { className: styles.wbTabs, role: "tablist", children: [_jsx("button", { type: "button", role: "tab", "aria-selected": subUserTab === 'quota', className: `${styles.wbTab} ${subUserTab === 'quota' ? styles.wbTabActive : ''}`, onClick: () => setSubUserTab('quota'), children: "\u8D26\u53F7\u4E0E\u914D\u989D" }), _jsx("button", { type: "button", role: "tab", "aria-selected": subUserTab === 'feedback', className: `${styles.wbTab} ${subUserTab === 'feedback' ? styles.wbTabActive : ''}`, onClick: () => setSubUserTab('feedback'), children: "\u95EE\u9898\u53CD\u9988" })] })] }), _jsx("div", { className: styles.wbHeaderRight, children: _jsx("button", { type: "button", className: styles.btn, onClick: () => void load(), disabled: loading, children: loading ? '刷新中…' : '刷新' }) })] }), _jsx("div", { className: styles.wbBody, children: subUserTab === 'feedback' ? (_jsx(SubUserFeedbackTab, {})) : (_jsxs(_Fragment, { children: [_jsx(AccountSettingsCard, { user: me, description: `${me?.username ?? ''} · 有效期：${exp.label}` }), _jsxs("div", { className: styles.wbStats, children: [_jsxs("div", { className: styles.wbStatCard, children: [_jsx("span", { className: styles.wbStatLabel, children: "\u4ECA\u65E5 API \u8C03\u7528" }), _jsxs("span", { className: styles.wbStatValue, children: [daily.requests, " \u6B21"] }), _jsx("span", { className: styles.wbStatSub, children: dailyReqLimit > 0
                                                    ? `上限 ${dailyReqLimit} 次 · 剩余 ${remainingReqs} 次`
                                                    : '日请求次数不限' })] }), _jsxs("div", { className: styles.wbStatCard, children: [_jsx("span", { className: styles.wbStatLabel, children: "\u4ECA\u65E5 Token \u6D88\u8017" }), _jsx("span", { className: styles.wbStatValue, children: formatNumber(daily.totalTokens) }), _jsxs("span", { className: styles.wbStatSub, children: ["\u8F93\u5165 ", formatNumber(daily.inputTokens), " \u00B7 \u8F93\u51FA ", formatNumber(daily.outputTokens)] })] }), _jsxs("div", { className: styles.wbStatCard, children: [_jsx("span", { className: styles.wbStatLabel, children: "\u672C\u6708\u7D2F\u8BA1\u6D88\u8017" }), _jsx("span", { className: styles.wbStatValue, children: formatNumber(monthlyTokens) }), _jsx("span", { className: styles.wbStatSub, children: monthlyTokenLimit > 0
                                                    ? `月上限 ${formatNumber(monthlyTokenLimit)} · 剩余 ${formatNumber(remainingMonthlyTokens ?? 0)}`
                                                    : '月 Token 额度不限' })] }), _jsxs("div", { className: styles.wbStatCard, children: [_jsx("span", { className: styles.wbStatLabel, children: "\u6388\u6743\u4E0E\u6743\u9650" }), _jsx("span", { className: styles.wbStatValue, children: !me || me.allowedModels.length === 0 ? '全部模型' : `${me.allowedModels.length} 个模型` }), _jsxs("span", { className: styles.wbStatSub, children: ["Shell ", me?.allowShell ? '已开放' : '已禁用', " \u00B7 ", me?.sessionCount ?? 0, " \u4F1A\u8BDD"] })] })] }), _jsxs("div", { className: styles.card, children: [_jsxs("div", { className: styles.headerRow, style: { marginBottom: 12 }, children: [_jsx("strong", { style: { fontSize: 13 }, children: "\u4E2A\u4EBA\u989D\u5EA6\u4F7F\u7528\u60C5\u51B5" }), _jsx("span", { className: styles.subtitle, children: "\u914D\u989D\u7531\u7BA1\u7406\u5458\u7EDF\u4E00\u5206\u914D\u4E0E\u8C03\u6574" })] }), _jsxs("div", { style: { display: 'flex', flexDirection: 'column', gap: 14 }, children: [_jsxs("div", { children: [_jsxs("div", { className: styles.headerRow, style: { marginBottom: 6 }, children: [_jsx("span", { style: { fontSize: 12.5, fontWeight: 500 }, children: "\u4ECA\u65E5\u8BF7\u6C42\u6B21\u6570" }), _jsxs("span", { className: styles.subtitle, children: [daily.requests, " / ", dailyReqLimit > 0 ? `${dailyReqLimit} 次（已用 ${reqPct}%）` : '不限'] })] }), _jsx("div", { className: styles.wbProgressTrack, style: { width: '100%' }, children: _jsx("div", { className: progressClass(reqPct), style: { width: `${dailyReqLimit > 0 ? reqPct : daily.requests > 0 ? 12 : 0}%` } }) })] }), _jsxs("div", { children: [_jsxs("div", { className: styles.headerRow, style: { marginBottom: 6 }, children: [_jsx("span", { style: { fontSize: 12.5, fontWeight: 500 }, children: "\u4ECA\u65E5 Token \u989D\u5EA6" }), _jsxs("span", { className: styles.subtitle, children: [formatNumber(daily.totalTokens), " /", ' ', dailyTokenLimit > 0
                                                                        ? `${formatNumber(dailyTokenLimit)}（已用 ${dailyTokenPct}% · 剩余 ${formatNumber(remainingDailyTokens ?? 0)}）`
                                                                        : '不限'] })] }), _jsx("div", { className: styles.wbProgressTrack, style: { width: '100%' }, children: _jsx("div", { className: progressClass(dailyTokenPct), style: { width: `${dailyTokenLimit > 0 ? dailyTokenPct : daily.totalTokens > 0 ? 12 : 0}%` } }) })] }), _jsxs("div", { children: [_jsxs("div", { className: styles.headerRow, style: { marginBottom: 6 }, children: [_jsx("span", { style: { fontSize: 12.5, fontWeight: 500 }, children: "\u672C\u6708 Token \u989D\u5EA6" }), _jsxs("span", { className: styles.subtitle, children: [formatNumber(monthlyTokens), " /", ' ', monthlyTokenLimit > 0
                                                                        ? `${formatNumber(monthlyTokenLimit)}（已用 ${monthlyTokenPct}% · 剩余 ${formatNumber(remainingMonthlyTokens ?? 0)}）`
                                                                        : '不限'] })] }), _jsx("div", { className: styles.wbProgressTrack, style: { width: '100%' }, children: _jsx("div", { className: progressClass(monthlyTokenPct), style: { width: `${monthlyTokenLimit > 0 ? monthlyTokenPct : monthlyTokens > 0 ? 12 : 0}%` } }) })] })] })] }), trend.length > 0 && _jsx(UsageTrendChart, { title: "\u6211\u7684\u7528\u91CF\u8D8B\u52BF", series: trend }), me?.workspaceDir && (_jsxs("div", { className: styles.card, children: [_jsx("strong", { children: "\u4E13\u5C5E\u9694\u79BB\u5DE5\u4F5C\u533A" }), _jsx("p", { className: styles.mono, style: { margin: '6px 0 0', wordBreak: 'break-all' }, children: me.workspaceDir })] }))] })) })] }));
    }
    // ===== 管理员主工作台 =====
    const renderUserPicker = (metaRenderer) => (_jsxs("div", { className: styles.wbUserList, children: [_jsxs("div", { className: styles.wbUserListHeader, children: [_jsxs("strong", { style: { fontSize: 12 }, children: ["\u6210\u5458\u5217\u8868\uFF08", pickerUsers.length, "\uFF09"] }), _jsx("input", { className: styles.input, style: { height: 30, fontSize: 12 }, placeholder: "\u7B5B\u9009\u7528\u6237\u540D\u6216\u59D3\u540D\u2026", value: pickerSearch, onChange: (e) => setPickerSearch(e.target.value) })] }), pickerUsers.map((u) => (_jsxs("button", { type: "button", className: `${styles.wbUserItem} ${u.id === selectedUserId ? styles.wbUserItemActive : ''}`, onClick: () => selectUser(u), children: [_jsxs("div", { style: { display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }, children: [_jsx("span", { className: styles.wbAvatar, children: (u.displayName || u.username).slice(0, 1).toUpperCase() }), _jsxs("div", { style: { minWidth: 0 }, children: [_jsx("div", { className: styles.ellipsis, style: { fontWeight: 600, fontSize: 12.5 }, children: u.displayName }), _jsxs("div", { className: `${styles.subtitle} ${styles.ellipsis}`, children: [u.username, " \u00B7 ", metaRenderer(u)] })] })] }), _jsx("span", { className: `${styles.badge} ${u.role === 'admin' ? '' : styles.badgeMuted}`, children: u.role === 'admin' ? '管' : '子' })] }, u.id)))] }));
    return (_jsxs("div", { className: styles.workbench, children: [_jsxs("div", { className: styles.wbHeader, children: [_jsxs("div", { className: styles.wbHeaderLeft, children: [_jsxs("div", { className: styles.wbBrand, children: [_jsxs("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", children: [_jsx("path", { d: "M12 2L4 5v6c0 5.25 3.4 10.15 8 11 4.6-.85 8-5.75 8-11V5l-8-3z" }), _jsx("circle", { cx: 12, cy: 11, r: 2.5 })] }), _jsx("span", { children: "\u591A\u79DF\u6237\u63A7\u5236\u53F0" })] }), _jsx("div", { className: styles.wbTabs, role: "tablist", children: [
                                    ['users', '用户管理'],
                                    ['permissions', '权限与工具'],
                                    ['quotas', 'API 与额度'],
                                    ['plugins', '插件开放范围'],
                                    ['login-page', '登录页配置'],
                                    ['feedback', '用户反馈'],
                                    ['audit', '安全审计'],
                                ].map(([key, label]) => (_jsxs("button", { type: "button", role: "tab", "aria-selected": activeTab === key, className: `${styles.wbTab} ${activeTab === key ? styles.wbTabActive : ''}`, onClick: () => {
                                        setActiveTab(key);
                                        setNotice(null);
                                        setError(null);
                                    }, children: [label, key === 'feedback' && openFeedbackCount > 0 && (_jsx("span", { className: styles.fbTabBadge, children: openFeedbackCount }))] }, key))) })] }), _jsxs("div", { className: styles.btnRow, children: [overview && (_jsxs("button", { type: "button", className: `${styles.btn} ${overview.config.enabled ? styles.btnStatusOn : styles.btnDanger}`, onClick: () => void handleToggleGlobalEnabled(), disabled: submitting, title: "\u70B9\u51FB\u5207\u6362\u591A\u79DF\u6237\u5168\u5C40\u62E6\u622A\u72B6\u6001", children: [_jsx("span", { className: `${styles.dot} ${overview.config.enabled ? styles.dotOk : styles.dotDanger}` }), overview.config.enabled ? '管控已启用' : '管控已停用'] })), _jsx("button", { type: "button", className: `${styles.btn} ${styles.btnPrimary}`, onClick: () => {
                                    setError(null);
                                    setNotice(null);
                                    setShowCreateModal(true);
                                }, children: "+ \u65B0\u589E\u7528\u6237" }), _jsx("button", { type: "button", className: styles.btn, onClick: () => void load(), disabled: loading, children: loading ? '刷新中…' : '刷新' })] })] }), _jsxs("div", { className: styles.wbBody, children: [error && _jsx("div", { className: styles.bannerError, children: error }), notice && _jsx("div", { className: styles.bannerOk, children: notice }), activeTab === 'users' && (_jsxs(_Fragment, { children: [_jsxs("div", { className: styles.wbStats, children: [_jsxs("div", { className: styles.wbStatCard, children: [_jsx("span", { className: styles.wbStatLabel, children: "\u8D26\u53F7\u603B\u6570" }), _jsx("span", { className: styles.wbStatValue, children: stats.totalUsers }), _jsxs("span", { className: styles.wbStatSub, children: ["\u6709\u6548 ", stats.activeCount, " \u00B7 \u7BA1\u7406\u5458 ", stats.adminCount, " \u00B7 \u5B50\u7528\u6237 ", stats.normalCount] })] }), _jsxs("div", { className: styles.wbStatCard, children: [_jsx("span", { className: styles.wbStatLabel, children: "\u4ECA\u65E5 API \u8C03\u7528" }), _jsxs("span", { className: styles.wbStatValue, children: [formatNumber(stats.todayRequests), " \u6B21"] }), _jsxs("span", { className: styles.wbStatSub, children: ["\u4ECA\u65E5\u6D88\u8017 ", formatNumber(stats.todayTokens), " tokens"] })] }), _jsxs("div", { className: styles.wbStatCard, children: [_jsx("span", { className: styles.wbStatLabel, children: "\u672C\u6708\u7D2F\u8BA1\u6D88\u8017" }), _jsx("span", { className: styles.wbStatValue, children: formatNumber(stats.monthlyTokens) }), _jsx("span", { className: styles.wbStatSub, children: "Tokens\uFF08\u5168\u5458\u6C47\u603B\uFF09" })] }), _jsxs("div", { className: styles.wbStatCard, children: [_jsx("span", { className: styles.wbStatLabel, children: "\u53EF\u5206\u914D\u8D44\u6E90" }), _jsxs("span", { className: styles.wbStatValue, children: [stats.modelCount, " \u6A21\u578B \u00B7 ", stats.pluginCount, " \u63D2\u4EF6"] }), _jsx("span", { className: styles.wbStatSub, children: "\u652F\u6301\u6A21\u677F\u5FEB\u901F\u5206\u914D\u4E0E\u72EC\u7ACB\u767D\u540D\u5355" })] })] }), overview?.usageTrend && overview.usageTrend.length > 0 && (_jsx(UsageTrendChart, { title: "\u5168\u5458\u7528\u91CF\u8D8B\u52BF", series: overview.usageTrend })), _jsxs("div", { className: styles.card, children: [_jsxs("div", { className: styles.wbToolbar, style: { marginBottom: 14 }, children: [_jsxs("div", { className: styles.btnRow, children: [_jsxs("strong", { style: { fontSize: 13.5 }, children: ["\u6210\u5458\u5217\u8868\uFF08", filteredUsers.length, "\uFF09"] }), _jsxs("select", { className: styles.select, style: { height: 30, fontSize: 12 }, value: roleFilter, onChange: (e) => setRoleFilter(e.target.value), children: [_jsx("option", { value: "all", children: "\u5168\u90E8\u89D2\u8272" }), _jsx("option", { value: "admin", children: "\u7BA1\u7406\u5458" }), _jsx("option", { value: "user", children: "\u666E\u901A\u5B50\u7528\u6237" })] }), _jsxs("select", { className: styles.select, style: { height: 30, fontSize: 12 }, value: statusFilter, onChange: (e) => setStatusFilter(e.target.value), children: [_jsx("option", { value: "all", children: "\u5168\u90E8\u72B6\u6001" }), _jsx("option", { value: "active", children: "\u6B63\u5E38" }), _jsx("option", { value: "disabled", children: "\u5DF2\u7981\u7528" }), _jsx("option", { value: "expired", children: "\u5DF2\u8FC7\u671F" })] })] }), _jsx("input", { className: styles.wbSearch, placeholder: "\u641C\u7D22\u7528\u6237\u540D\u3001\u59D3\u540D\u6216\u5DE5\u4F5C\u533A\u8DEF\u5F84\u2026", value: searchQuery, onChange: (e) => setSearchQuery(e.target.value) })] }), _jsx("div", { className: styles.tableWrap, children: _jsxs("table", { className: styles.table, children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "\u6210\u5458" }), _jsx("th", { children: "\u89D2\u8272 / \u72B6\u6001" }), _jsx("th", { children: "\u9694\u79BB\u5DE5\u4F5C\u533A" }), _jsx("th", { children: "\u6743\u9650\u6458\u8981" }), _jsx("th", { children: "\u7528\u91CF\uFF08\u4ECA\u65E5 / \u672C\u6708\uFF09" }), _jsx("th", { style: { textAlign: 'right' }, children: "\u64CD\u4F5C" })] }) }), _jsxs("tbody", { children: [filteredUsers.map((u) => {
                                                            const exp = getExpiryMeta(u.expiresAt);
                                                            return (_jsxs("tr", { children: [_jsx("td", { children: _jsxs("div", { style: { display: 'flex', alignItems: 'center', gap: 10 }, children: [_jsx("span", { className: styles.wbAvatar, children: (u.displayName || u.username).slice(0, 1).toUpperCase() }), _jsxs("div", { children: [_jsx("div", { style: { fontWeight: 600 }, children: u.displayName }), _jsxs("div", { className: styles.subtitle, children: [u.username, " \u00B7 ", u.sessionCount ?? 0, " \u4F1A\u8BDD"] })] })] }) }), _jsx("td", { children: _jsxs("div", { className: styles.chipRow, children: [_jsx("span", { className: `${styles.badge} ${u.role === 'admin' ? '' : styles.badgeMuted}`, children: u.role === 'admin' ? '管理员' : '子用户' }), u.disabled ? (_jsx("span", { className: `${styles.badge} ${styles.badgeDanger}`, children: "\u5DF2\u7981\u7528" })) : exp.kind === 'expired' ? (_jsx("span", { className: `${styles.badge} ${styles.badgeDanger}`, children: "\u5DF2\u8FC7\u671F" })) : (_jsx("span", { className: `${styles.badge} ${styles.badgeSuccess}`, children: "\u6B63\u5E38" })), exp.kind === 'warn' && (_jsx("span", { className: `${styles.badge} ${styles.badgeWarn}`, children: exp.label })), exp.kind === 'ok' && (_jsx("span", { className: `${styles.badge} ${styles.badgeMuted}`, children: exp.label }))] }) }), _jsx("td", { children: _jsx("button", { type: "button", className: styles.pathBtn, title: u.workspaceDir ? `${u.workspaceDir}（点击复制）` : '默认隔离目录', onClick: () => void handleCopyPath(u.workspaceDir), children: _jsx("span", { className: `${styles.mono} ${styles.ellipsis}`, children: formatTailPath(u.workspaceDir) }) }) }), _jsx("td", { children: _jsxs("div", { className: styles.chipRow, children: [_jsxs("span", { className: styles.miniChip, children: [_jsx("span", { className: `${styles.dot} ${u.allowShell ? styles.dotWarn : styles.dotMuted}` }), "Shell ", u.allowShell ? '开' : '关'] }), _jsxs("span", { className: styles.miniChip, children: ["\u6A21\u578B ", u.allowedModels.length === 0 ? '全部' : u.allowedModels.length] }), _jsxs("span", { className: styles.miniChip, children: ["\u63D2\u4EF6 ", u.allowedPlugins.length === 0 ? '默认' : u.allowedPlugins.length] })] }) }), _jsxs("td", { style: { fontVariantNumeric: 'tabular-nums' }, children: [_jsx("div", { children: u.usage ? `${u.usage.daily.requests} 次 / ${formatNumber(u.usage.daily.totalTokens)}` : '0 次 / 0' }), _jsxs("div", { className: styles.subtitle, children: ["\u6708 ", formatNumber(u.usage?.monthlyTokens ?? 0)] })] }), _jsx("td", { style: { textAlign: 'right' }, children: _jsxs("div", { className: styles.btnRow, style: { justifyContent: 'flex-end', gap: 4 }, children: [_jsx("button", { type: "button", className: `${styles.btn} ${styles.btnGhost}`, onClick: () => jumpToUserTab(u, 'permissions'), children: "\u6743\u9650" }), _jsx("button", { type: "button", className: `${styles.btn} ${styles.btnGhost}`, onClick: () => jumpToUserTab(u, 'quotas'), children: "\u989D\u5EA6" }), _jsx("button", { type: "button", className: `${styles.btn} ${styles.btnGhost}`, onClick: () => jumpToUserTab(u, 'plugins'), children: "\u63D2\u4EF6" }), _jsx("button", { type: "button", className: `${styles.btn} ${styles.btnGhost}`, "aria-label": "\u66F4\u591A\u64CD\u4F5C", onClick: (e) => openRowDropdown(e, u), children: "\u22EF" })] }) })] }, u.id));
                                                        }), filteredUsers.length === 0 && (_jsx("tr", { children: _jsx("td", { colSpan: 6, style: { textAlign: 'center', padding: 28, opacity: 0.6 }, children: "\u6CA1\u6709\u5339\u914D\u7684\u6210\u5458\u8D26\u53F7" }) }))] })] }) })] })] })), activeTab === 'permissions' && (_jsxs("div", { className: styles.wbSplit, children: [renderUserPicker((u) => (u.allowShell ? 'Shell 开' : 'Shell 关')), selectedUser ? (_jsxs("div", { className: styles.wbDetailCard, children: [_jsxs("div", { className: styles.headerRow, children: [_jsxs("div", { children: [_jsxs("h3", { className: styles.title, children: [selectedUser.displayName, " (", selectedUser.username, ") \u00B7 \u6743\u9650\u4E0E\u5DE5\u5177\u7BA1\u63A7"] }), _jsx("p", { className: styles.subtitle, children: "\u63A7\u5236\u6210\u5458\u89D2\u8272\u3001\u8D26\u53F7\u6709\u6548\u671F\u3001\u672C\u5730\u7EC8\u7AEF\u6743\u9650\u4EE5\u53CA\u5177\u4F53\u5DE5\u5177\u9ED1\u767D\u540D\u5355\u3002" })] }), _jsx("button", { type: "button", className: `${styles.btn} ${styles.btnPrimary}`, onClick: () => void handleSavePermissions(), disabled: submitting, children: submitting ? '保存中…' : '保存权限配置' })] }), _jsxs("div", { className: styles.templateBar, children: [_jsx("span", { style: { fontSize: 12, fontWeight: 600 }, children: "\u5FEB\u6377\u6743\u9650\u6A21\u677F\uFF1A" }), PERMISSION_TEMPLATES.map((tpl) => (_jsx("button", { type: "button", className: styles.btn, style: { height: 26, fontSize: 11.5 }, onClick: () => applyTemplateToDraft(tpl), children: tpl.label }, tpl.id)))] }), _jsxs("div", { className: styles.gridTwo, children: [_jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u8D26\u53F7\u89D2\u8272" }), _jsxs("select", { className: styles.select, value: draftRole, onChange: (e) => setDraftRole(e.target.value), children: [_jsx("option", { value: "user", children: "\u666E\u901A\u5B50\u7528\u6237\uFF08\u53D7\u9650\u9694\u79BB\uFF09" }), _jsx("option", { value: "admin", children: "\u7CFB\u7EDF\u7BA1\u7406\u5458\uFF08\u5168\u5C40\u7BA1\u7406\u6743\u9650\uFF09" })] })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u8D26\u53F7\u6709\u6548\u671F\uFF08\u7559\u7A7A\u8868\u793A\u6C38\u4E45\u6709\u6548\uFF09" }), _jsxs("div", { className: styles.btnRow, style: { flexWrap: 'nowrap' }, children: [_jsx("input", { className: styles.input, style: { flex: 1 }, type: "date", value: draftExpiresDate, onChange: (e) => setDraftExpiresDate(e.target.value) }), _jsx("button", { type: "button", className: styles.btn, onClick: () => setDraftExpiresDate(''), children: "\u6C38\u4E45" }), _jsx("button", { type: "button", className: styles.btn, onClick: () => setDraftExpiresDate(daysFromNowDateInput(7)), children: "7\u5929" }), _jsx("button", { type: "button", className: styles.btn, onClick: () => setDraftExpiresDate(daysFromNowDateInput(30)), children: "30\u5929" })] })] })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u672C\u5730 Shell / Terminal \u6743\u9650" }), _jsxs("div", { className: styles.switchRow, role: "switch", "aria-checked": draftAllowShell, tabIndex: 0, onClick: () => setDraftAllowShell((v) => !v), onKeyDown: (e) => {
                                                    if (e.key === 'Enter' || e.key === ' ') {
                                                        e.preventDefault();
                                                        setDraftAllowShell((v) => !v);
                                                    }
                                                }, children: [_jsx("span", { style: { fontSize: 12.5 }, children: "\u5141\u8BB8\u4F7F\u7528 bash / pwsh / terminal \u7B49\u9AD8\u5371\u7EC8\u7AEF\u5DE5\u5177" }), _jsx("span", { className: `${styles.switchTrack} ${draftAllowShell ? styles.switchTrackOn : ''}`, children: _jsx("span", { className: `${styles.switchThumb} ${draftAllowShell ? styles.switchThumbOn : ''}` }) })] })] }), draftRole === 'admin' && (_jsx("div", { className: styles.bannerInfo, children: "\u63D0\u793A\uFF1A\u7BA1\u7406\u5458\u9ED8\u8BA4\u62E5\u6709\u5168\u90E8\u5DE5\u5177\u6743\u9650\uFF08\u4E0B\u65B9\u663E\u5F0F\u52FE\u9009\u7684\u9ED1\u540D\u5355\u9664\u5916\uFF09\u3002" })), _jsxs("div", { className: styles.wbSection, children: [_jsxs("div", { className: styles.headerRow, children: [_jsxs("div", { children: [_jsxs("h4", { className: styles.wbSectionTitle, children: ["\u7981\u7528\u5DE5\u5177\u9ED1\u540D\u5355\uFF08\u5DF2\u7981 ", draftDeniedTools.length, " \u9879\uFF09"] }), _jsx("span", { className: styles.subtitle, children: "\u70B9\u51FB\u52FE\u9009\u5373\u53EF\u5BF9\u8BE5\u6210\u5458\u9690\u85CF\u5E76\u5F3A\u5236\u62E6\u622A" })] }), _jsxs("div", { className: styles.btnRow, children: [_jsx("input", { className: styles.wbSearch, style: { minWidth: 170, height: 28 }, placeholder: "\u641C\u7D22\u5DE5\u5177\u540D\u2026", value: toolSearch, onChange: (e) => setToolSearch(e.target.value) }), _jsx("button", { type: "button", className: styles.btn, onClick: () => setDraftDeniedTools([...highRiskToolNames]), children: "\u4E00\u952E\u7981\u7528\u9AD8\u5371" }), _jsx("button", { type: "button", className: styles.btn, onClick: () => setDraftDeniedTools([]), children: "\u6E05\u7A7A" })] })] }), groupedTools.length > 0 ? (groupedTools.map(([category, list]) => (_jsxs("div", { className: styles.toolGroup, children: [_jsx("div", { className: styles.toolGroupTitle, children: category }), _jsx("div", { className: styles.toolGrid, children: list.map((t) => {
                                                            const denied = draftDeniedTools.includes(t.name);
                                                            return (_jsxs("label", { className: `${styles.toolChip} ${denied ? styles.toolChipDenied : ''}`, title: t.description || t.name, children: [_jsxs("span", { style: { display: 'inline-flex', alignItems: 'center', gap: 7, minWidth: 0 }, children: [_jsx("input", { type: "checkbox", checked: denied, onChange: () => toggleItem(draftDeniedTools, t.name, setDraftDeniedTools) }), _jsx("span", { className: styles.toolChipName, children: t.name })] }), t.highRisk && _jsx("span", { className: `${styles.badge} ${styles.badgeDanger}`, children: "\u9AD8\u5371" })] }, t.name));
                                                        }) })] }, category)))) : (_jsx("p", { className: styles.subtitle, children: "\u672A\u5339\u914D\u5230\u5DF2\u6CE8\u518C\u5DE5\u5177\u3002" }))] }), _jsx("div", { className: styles.wbSection, children: _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u5DE5\u5177\u767D\u540D\u5355\uFF08\u53EF\u9009\uFF0C\u6BCF\u884C\u4E00\u4E2A\u5DE5\u5177\u540D\u6216\u524D\u7F00\u901A\u914D\u5982 `weknora_*`\uFF1B\u7559\u7A7A\u8868\u793A\u5141\u8BB8\u9664\u9ED1\u540D\u5355\u5916\u7684\u6240\u6709\u5DE5\u5177\uFF09" }), _jsx("textarea", { className: styles.textarea, value: draftAllowedToolsText, onChange: (e) => setDraftAllowedToolsText(e.target.value), placeholder: '例如：\nread_file\nweknora_*' })] }) })] })) : (_jsx("div", { className: styles.wbDetailCard, children: "\u8BF7\u5148\u5728\u5DE6\u4FA7\u9009\u62E9\u4E00\u540D\u6210\u5458" }))] })), activeTab === 'quotas' && (_jsxs("div", { className: styles.wbSplit, children: [renderUserPicker((u) => u.allowedModels.length === 0 ? '全部模型' : `${u.allowedModels.length} 模型`), selectedUser ? (_jsxs("div", { className: styles.wbDetailCard, children: [_jsxs("div", { className: styles.headerRow, children: [_jsxs("div", { children: [_jsxs("h3", { className: styles.title, children: [selectedUser.displayName, " (", selectedUser.username, ") \u00B7 API \u6A21\u578B\u4E0E\u914D\u989D"] }), _jsx("p", { className: styles.subtitle, children: "\u516C\u53F8\u7EA7 API Key \u5BF9\u5B50\u7528\u6237\u5B8C\u5168\u9690\u85CF\uFF0C\u5728\u6B64\u6309\u6210\u5458\u5206\u914D\u53EF\u7528\u6A21\u578B\u767D\u540D\u5355\u53CA\u65E5/\u6708\u6D88\u8017\u4E0A\u9650\u3002" })] }), _jsx("button", { type: "button", className: `${styles.btn} ${styles.btnPrimary}`, onClick: () => void handleSaveQuotas(), disabled: submitting, children: submitting ? '保存中…' : '保存模型与额度' })] }), _jsxs("div", { className: styles.quotaGrid, children: [_jsxs("div", { className: styles.quotaCard, children: [_jsxs("div", { className: styles.headerRow, children: [_jsx("span", { className: styles.wbStatLabel, children: "\u4ECA\u65E5\u8BF7\u6C42\u6B21\u6570" }), _jsxs("span", { className: styles.mono, children: [selectedUser.usage?.daily.requests ?? 0, " / ", Number(draftDailyReq) > 0 ? draftDailyReq : '不限'] })] }), _jsx("div", { className: styles.wbProgressTrack, children: _jsx("div", { className: progressClass(usageRatio(selectedUser.usage?.daily.requests ?? 0, Number(draftDailyReq) || 0)), style: {
                                                                width: `${usageRatio(selectedUser.usage?.daily.requests ?? 0, Number(draftDailyReq) || 0)}%`,
                                                            } }) }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u6BCF\u65E5\u8BF7\u6C42\u4E0A\u9650\uFF080 = \u4E0D\u9650\uFF09" }), _jsx("input", { className: styles.input, type: "number", min: 0, value: draftDailyReq, onChange: (e) => setDraftDailyReq(e.target.value) })] })] }), _jsxs("div", { className: styles.quotaCard, children: [_jsxs("div", { className: styles.headerRow, children: [_jsx("span", { className: styles.wbStatLabel, children: "\u4ECA\u65E5 Token \u6D88\u8017" }), _jsxs("span", { className: styles.mono, children: [formatNumber(selectedUser.usage?.daily.totalTokens ?? 0), " /", ' ', Number(draftDailyTok) > 0 ? formatNumber(Number(draftDailyTok)) : '不限'] })] }), _jsx("div", { className: styles.wbProgressTrack, children: _jsx("div", { className: progressClass(usageRatio(selectedUser.usage?.daily.totalTokens ?? 0, Number(draftDailyTok) || 0)), style: {
                                                                width: `${usageRatio(selectedUser.usage?.daily.totalTokens ?? 0, Number(draftDailyTok) || 0)}%`,
                                                            } }) }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u6BCF\u65E5 Token \u4E0A\u9650\uFF080 = \u4E0D\u9650\uFF09" }), _jsx("input", { className: styles.input, type: "number", min: 0, value: draftDailyTok, onChange: (e) => setDraftDailyTok(e.target.value) })] })] }), _jsxs("div", { className: styles.quotaCard, children: [_jsxs("div", { className: styles.headerRow, children: [_jsx("span", { className: styles.wbStatLabel, children: "\u672C\u6708 Token \u6D88\u8017" }), _jsxs("span", { className: styles.mono, children: [formatNumber(selectedUser.usage?.monthlyTokens ?? 0), " /", ' ', Number(draftMonthlyTok) > 0 ? formatNumber(Number(draftMonthlyTok)) : '不限'] })] }), _jsx("div", { className: styles.wbProgressTrack, children: _jsx("div", { className: progressClass(usageRatio(selectedUser.usage?.monthlyTokens ?? 0, Number(draftMonthlyTok) || 0)), style: {
                                                                width: `${usageRatio(selectedUser.usage?.monthlyTokens ?? 0, Number(draftMonthlyTok) || 0)}%`,
                                                            } }) }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u6BCF\u6708 Token \u4E0A\u9650\uFF080 = \u4E0D\u9650\uFF09" }), _jsx("input", { className: styles.input, type: "number", min: 0, value: draftMonthlyTok, onChange: (e) => setDraftMonthlyTok(e.target.value) })] })] })] }), selectedUser.usage?.trend && selectedUser.usage.trend.length > 0 && (_jsx(UsageTrendChart, { title: `${selectedUser.displayName} 近期消耗趋势`, series: selectedUser.usage.trend })), _jsxs("div", { className: styles.wbSection, children: [_jsxs("div", { className: styles.headerRow, children: [_jsxs("div", { children: [_jsxs("h4", { className: styles.wbSectionTitle, children: ["\u53EF\u7528\u6A21\u578B\u767D\u540D\u5355\uFF08", draftModels.length === 0 ? '不限 · 全部可用' : `已选 ${draftModels.length} 个`, "\uFF09"] }), _jsx("span", { className: styles.subtitle, children: "\u4E0D\u52FE\u9009\u4EFB\u4F55\u6A21\u578B\u65F6\uFF0C\u9ED8\u8BA4\u5141\u8BB8\u4F7F\u7528\u7BA1\u7406\u5458\u5DF2\u914D\u7F6E\u7684\u5168\u90E8\u6A21\u578B\u3002" })] }), _jsxs("div", { className: styles.btnRow, children: [_jsx("input", { className: styles.wbSearch, style: { minWidth: 180, height: 28 }, placeholder: "\u641C\u7D22\u6A21\u578B\u540D\u79F0\u6216 ID\u2026", value: modelSearch, onChange: (e) => setModelSearch(e.target.value) }), _jsx("button", { type: "button", className: styles.btn, onClick: () => setDraftModels(filteredModels.map((m) => m.id)), children: "\u5168\u9009\u5F53\u524D" }), _jsx("button", { type: "button", className: styles.btn, onClick: () => setDraftModels([]), children: "\u4E0D\u9650\uFF08\u6E05\u7A7A\uFF09" })] })] }), modelProviders.length > 1 && (_jsxs("div", { className: styles.filterPills, children: [_jsxs("button", { type: "button", className: `${styles.filterPill} ${modelProviderFilter === 'all' ? styles.filterPillActive : ''}`, onClick: () => setModelProviderFilter('all'), children: ["\u5168\u90E8 (", overview?.models.length ?? 0, ")"] }), modelProviders.map(([provider, count]) => (_jsxs("button", { type: "button", className: `${styles.filterPill} ${modelProviderFilter === provider ? styles.filterPillActive : ''}`, onClick: () => setModelProviderFilter(provider), children: [provider, " (", count, ")"] }, provider)))] })), filteredModels.length > 0 ? (_jsx("div", { className: styles.wbPluginGrid, children: filteredModels.map((m) => {
                                                    const checked = draftModels.includes(m.id);
                                                    return (_jsxs("label", { className: `${styles.wbPluginCard} ${checked ? styles.wbPluginCardActive : ''}`, title: `${m.label}\n${m.id}`, children: [_jsxs("div", { style: { minWidth: 0, flex: 1 }, children: [_jsx("div", { className: styles.ellipsis, style: { fontWeight: 600, fontSize: 12.5 }, children: m.label }), _jsx("div", { className: `${styles.mono} ${styles.ellipsis}`, children: m.id })] }), _jsx("input", { type: "checkbox", checked: checked, onChange: () => toggleItem(draftModels, m.id, setDraftModels) })] }, m.id));
                                                }) })) : (_jsx("p", { className: styles.subtitle, children: "\u6CA1\u6709\u5339\u914D\u7684\u53EF\u7528\u6A21\u578B\uFF0C\u8BF7\u8C03\u6574\u641C\u7D22\u6761\u4EF6\u6216\u5148\u5728\u8BBE\u7F6E\u4E2D\u914D\u7F6E\u6A21\u578B\u63D0\u4F9B\u65B9\u3002" }))] })] })) : (_jsx("div", { className: styles.wbDetailCard, children: "\u8BF7\u5148\u5728\u5DE6\u4FA7\u9009\u62E9\u4E00\u540D\u6210\u5458" }))] })), activeTab === 'plugins' && (_jsxs("div", { className: styles.wbSplit, children: [renderUserPicker((u) => {
                                const pluginLabel = u.allowedPlugins.length === 0 ? '未额外开放' : `${u.allowedPlugins.length} 插件`;
                                if (!showKnowledgeBaseSection)
                                    return pluginLabel;
                                const kbLabel = u.role === 'admin'
                                    ? '全库'
                                    : (u.allowedKnowledgeBases?.length ?? 0) === 0
                                        ? '0 库'
                                        : `${u.allowedKnowledgeBases?.length ?? 0} 库`;
                                return `${pluginLabel} · ${kbLabel}`;
                            }), selectedUser ? (_jsxs("div", { className: styles.wbDetailCard, children: [_jsxs("div", { className: styles.headerRow, children: [_jsxs("div", { children: [_jsxs("h3", { className: styles.title, children: [selectedUser.displayName, " (", selectedUser.username, ") \u00B7 \u63D2\u4EF6\u4E0E\u77E5\u8BC6\u5E93\u6388\u6743"] }), _jsx("p", { className: styles.subtitle, children: "\u9009\u62E9\u5411\u8BE5\u6210\u5458\u5F00\u653E\u7684\u5DF2\u5B89\u88C5\u6269\u5C55\u63D2\u4EF6\u3001Remote \u52A8\u4F5C\u547D\u540D\u7A7A\u95F4\u4EE5\u53CA WeKnora \u77E5\u8BC6\u5E93\u7A7A\u95F4\u6388\u6743\u3002" })] }), _jsx("button", { type: "button", className: `${styles.btn} ${styles.btnPrimary}`, onClick: () => void handleSavePlugins(), disabled: submitting, children: submitting ? '保存中…' : '保存插件与知识库授权' })] }), _jsxs("div", { children: [_jsxs("div", { className: styles.headerRow, style: { marginBottom: 10 }, children: [_jsxs("h4", { className: styles.wbSectionTitle, children: ["\u5DF2\u5B89\u88C5\u63D2\u4EF6\u5217\u8868\uFF08", overview?.plugins.length ?? 0, "\uFF09"] }), _jsxs("div", { className: styles.btnRow, children: [_jsx("button", { type: "button", className: styles.btn, onClick: () => setDraftPlugins((overview?.plugins ?? []).map((p) => p.id)), children: "\u5168\u90E8\u5F00\u653E" }), _jsx("button", { type: "button", className: styles.btn, onClick: () => setDraftPlugins([]), children: "\u5168\u90E8\u53D6\u6D88" })] })] }), (overview?.plugins ?? []).length > 0 ? (_jsx("div", { className: styles.wbPluginGrid, children: (overview?.plugins ?? []).map((p) => {
                                                    const checked = draftPlugins.includes(p.id);
                                                    return (_jsxs("label", { className: `${styles.wbPluginCard} ${checked ? styles.wbPluginCardActive : ''}`, children: [_jsxs("div", { style: { minWidth: 0, flex: 1 }, children: [_jsx("div", { className: styles.ellipsis, style: { fontWeight: 600, fontSize: 12.5 }, children: p.name }), _jsx("div", { className: `${styles.mono} ${styles.ellipsis}`, children: p.id }), _jsx("div", { style: { marginTop: 6 }, children: _jsx("span", { className: `${styles.badge} ${p.enabled ? styles.badgeSuccess : styles.badgeMuted}`, children: p.enabled ? '实例已启用' : '实例未启用' }) })] }), _jsx("input", { type: "checkbox", checked: checked, onChange: () => toggleItem(draftPlugins, p.id, setDraftPlugins) })] }, p.id));
                                                }) })) : (_jsx("p", { className: styles.subtitle, children: "\u5F53\u524D\u672A\u68C0\u6D4B\u5230\u53EF\u6269\u5C55\u7684\u7B2C\u4E09\u65B9\u63D2\u4EF6\u5217\u8868\uFF0C\u53EF\u5728\u4E0B\u65B9\u624B\u52A8\u6DFB\u52A0 Remote \u52A8\u4F5C\u767D\u540D\u5355\u3002" }))] }), showKnowledgeBaseSection && (_jsxs("div", { className: styles.wbSection, children: [_jsxs("div", { className: styles.headerRow, style: { marginBottom: 10 }, children: [_jsxs("div", { children: [_jsxs("h4", { className: styles.wbSectionTitle, children: ["WeKnora \u77E5\u8BC6\u5E93\u7A7A\u95F4\u6388\u6743\uFF08", selectedUser.role === 'admin'
                                                                        ? '管理员 · 全部空间可用'
                                                                        : `已授权 ${draftKnowledgeBases.length}/${overview?.knowledgeBases?.length ?? 0} 个空间`, "\uFF09"] }), _jsx("span", { className: styles.subtitle, children: selectedUser.role === 'admin'
                                                                    ? '系统管理员默认拥有全部 WeKnora 知识库空间的读写及插件配置权限。'
                                                                    : '按最小权限原则：未勾选任何知识库空间时，该成员将无法查看、检索或问答任何知识库。' })] }), selectedUser.role !== 'admin' && (overview?.knowledgeBases?.length ?? 0) > 0 && (_jsxs("div", { className: styles.btnRow, children: [(overview?.knowledgeBases?.length ?? 0) > 4 && (_jsx("input", { className: styles.wbSearch, style: { minWidth: 160, height: 28 }, placeholder: "\u641C\u7D22\u77E5\u8BC6\u5E93\u540D\u79F0\u2026", value: kbSearch, onChange: (e) => setKbSearch(e.target.value) })), _jsx("button", { type: "button", className: styles.btn, onClick: () => {
                                                                    const allIds = filteredKnowledgeBases.map((kb) => kb.id);
                                                                    setDraftKnowledgeBases(Array.from(new Set([...draftKnowledgeBases, ...allIds])));
                                                                    if (allIds.length > 0 && weknoraPluginId && !draftPlugins.includes(weknoraPluginId)) {
                                                                        setDraftPlugins([...draftPlugins, weknoraPluginId]);
                                                                    }
                                                                }, children: "\u5168\u9009\u5F53\u524D" }), _jsx("button", { type: "button", className: styles.btn, onClick: () => setDraftKnowledgeBases([]), children: "\u6E05\u7A7A\u6388\u6743" })] }))] }), selectedUser.role !== 'admin' && (_jsxs(_Fragment, { children: [filteredKnowledgeBases.length > 0 ? (_jsx("div", { className: styles.wbPluginGrid, children: filteredKnowledgeBases.map((kb) => {
                                                            const checked = draftKnowledgeBases.includes(kb.id);
                                                            return (_jsxs("label", { className: `${styles.wbPluginCard} ${checked ? styles.wbPluginCardActive : ''}`, title: kb.description ? `${kb.name}\n${kb.description}` : kb.name, children: [_jsxs("div", { style: { minWidth: 0, flex: 1 }, children: [_jsx("div", { className: styles.ellipsis, style: { fontWeight: 600, fontSize: 12.5 }, children: kb.name }), _jsx("div", { className: `${styles.mono} ${styles.ellipsis}`, children: kb.id }), _jsxs("div", { style: { marginTop: 6, display: 'flex', gap: 6, flexWrap: 'wrap' }, children: [kb.type && (_jsx("span", { className: `${styles.badge} ${styles.badgeMuted}`, children: kb.type === 'faq' ? 'FAQ 库' : '文档库' })), typeof kb.knowledgeCount === 'number' && (_jsxs("span", { className: `${styles.badge} ${styles.badgeMuted}`, children: [kb.knowledgeCount, " \u7BC7"] }))] })] }), _jsx("input", { type: "checkbox", checked: checked, onChange: () => toggleKnowledgeBase(kb.id) })] }, kb.id));
                                                        }) })) : (_jsx("p", { className: styles.subtitle, children: overview?.weknoraAvailable
                                                            ? '未检测到可用知识库空间，请先在「设置 → WeKnora 知识库」完成服务地址与 API Key 配置。'
                                                            : '当前未连接到 WeKnora 知识库插件服务。' })), _jsxs("label", { style: {
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: 8,
                                                            marginTop: 12,
                                                            fontSize: 12.5,
                                                            cursor: 'pointer',
                                                        }, children: [_jsx("input", { type: "checkbox", checked: draftWeknoraAllowWrite, onChange: (e) => setDraftWeknoraAllowWrite(e.target.checked) }), _jsx("span", { children: "\u5141\u8BB8\u5728\u5DF2\u6388\u6743\u77E5\u8BC6\u5E93\u5185\u5199\u5165\uFF08\u4E0A\u4F20\u6587\u4EF6 / \u7F51\u9875\u5BFC\u5165 / \u7B14\u8BB0\u5165\u5E93 / \u6807\u7B7E\u7BA1\u7406\u4E0E\u5220\u9664\uFF1B\u540C\u65F6\u53D7\u5168\u5C40\u53EA\u8BFB\u4FDD\u62A4\u7EA6\u675F\uFF09" })] })] }))] })), _jsx("div", { className: styles.wbSection, children: _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u81EA\u5B9A\u4E49\u5F00\u653E\u7684\u63D2\u4EF6 Remote \u52A8\u4F5C\uFF08\u6BCF\u884C\u4E00\u6761\uFF0C\u683C\u5F0F `namespace/method`\uFF0C\u4F8B\u5982 `weknora/query`\uFF09" }), _jsx("textarea", { className: styles.textarea, value: draftCustomPluginsText, onChange: (e) => setDraftCustomPluginsText(e.target.value), placeholder: "\u6BCF\u884C\u8F93\u5165\u4E00\u6761\u81EA\u5B9A\u4E49\u63D2\u4EF6 ID \u6216 Remote \u52A8\u4F5C\u540D\u2026" })] }) })] })) : (_jsx("div", { className: styles.wbDetailCard, children: "\u8BF7\u5148\u5728\u5DE6\u4FA7\u9009\u62E9\u4E00\u540D\u6210\u5458" }))] })), activeTab === 'login-page' && (_jsx(LoginPageSettingsTab, { initialConfig: overview?.loginPage ?? DEFAULT_LOGIN_PAGE_CONFIG, onSaved: (saved) => {
                            setOverview((prev) => (prev ? { ...prev, loginPage: saved } : prev));
                        }, onError: (msg) => {
                            setNotice(null);
                            setError(msg);
                        }, onNotice: (msg) => {
                            setError(null);
                            setNotice(msg);
                        } })), activeTab === 'feedback' && (_jsx(AdminFeedbackTab, { onOpenCountChange: setOpenFeedbackCount, onError: (msg) => {
                            setNotice(null);
                            setError(msg);
                        }, onNotice: (msg) => {
                            setError(null);
                            setNotice(msg);
                        } })), activeTab === 'audit' && _jsx(AuditLogsTab, { logs: overview?.auditLogs ?? [] })] }), rowMenu && (_jsxs("div", { className: styles.menuDropdownFixed, style: { top: rowMenu.top, right: rowMenu.right }, onClick: (e) => e.stopPropagation(), children: [_jsx("button", { type: "button", className: styles.menuItem, onClick: () => {
                            const target = rowMenu.user;
                            setRowMenu(null);
                            setResetPwdUser(target);
                            setResetPwdValue('');
                        }, children: "\u91CD\u7F6E\u5BC6\u7801" }), _jsx("button", { type: "button", className: styles.menuItem, onClick: () => {
                            const target = rowMenu.user;
                            setRowMenu(null);
                            void handleRevoke(target);
                        }, children: "\u5F3A\u5236\u4E0B\u7EBF" }), _jsx("button", { type: "button", className: styles.menuItem, onClick: () => {
                            const target = rowMenu.user;
                            setRowMenu(null);
                            void handleToggleDisable(target);
                        }, children: rowMenu.user.disabled ? '重新启用' : '禁用账号' }), _jsx("div", { className: styles.menuDivider }), _jsx("button", { type: "button", className: `${styles.menuItem} ${styles.menuItemDanger}`, onClick: () => {
                            const target = rowMenu.user;
                            setRowMenu(null);
                            void handleDelete(target);
                        }, children: "\u5220\u9664\u7528\u6237" })] })), showCreateModal && (_jsx("div", { className: styles.overlayBackdrop, children: _jsxs("form", { className: styles.modalCard, onSubmit: (e) => void handleCreateUser(e), children: [_jsxs("div", { className: styles.headerRow, children: [_jsx("h3", { className: styles.title, children: "\u65B0\u589E\u6210\u5458\u8D26\u53F7" }), _jsx("button", { type: "button", className: `${styles.btn} ${styles.btnGhost}`, onClick: () => setShowCreateModal(false), children: "\u5173\u95ED" })] }), _jsx("p", { className: styles.subtitle, children: "\u652F\u6301\u4E00\u952E\u5957\u7528\u6743\u9650\u6A21\u677F\uFF0C\u666E\u901A\u5B50\u7528\u6237\u9ED8\u8BA4\u5206\u914D\u72EC\u7ACB\u9694\u79BB\u5DE5\u4F5C\u533A\u3002" }), _jsxs("div", { className: styles.templateBar, children: [_jsx("span", { style: { fontSize: 11.5, fontWeight: 600 }, children: "\u5957\u7528\u6A21\u677F\uFF1A" }), PERMISSION_TEMPLATES.map((tpl) => (_jsx("button", { type: "button", className: styles.btn, style: { height: 24, fontSize: 11 }, onClick: () => applyTemplateToCreate(tpl), children: tpl.label }, tpl.id)))] }), _jsxs("div", { className: styles.gridTwo, children: [_jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u7528\u6237\u540D *" }), _jsx("input", { className: styles.input, value: newUsername, onChange: (e) => setNewUsername(e.target.value), required: true, minLength: 2, placeholder: "\u5982 zhangsan", autoFocus: true })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u663E\u793A\u540D\u79F0" }), _jsx("input", { className: styles.input, value: newDisplayName, onChange: (e) => setNewDisplayName(e.target.value), placeholder: "\u5982 \u5F20\u4E09" })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u521D\u59CB\u5BC6\u7801 * (\u81F3\u5C11 6 \u4F4D)" }), _jsx("input", { className: styles.input, type: "password", value: newPassword, onChange: (e) => setNewPassword(e.target.value), required: true, minLength: 6 })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u89D2\u8272" }), _jsxs("select", { className: styles.select, value: newRole, onChange: (e) => setNewRole(e.target.value), children: [_jsx("option", { value: "user", children: "\u666E\u901A\u5B50\u7528\u6237" }), _jsx("option", { value: "admin", children: "\u7BA1\u7406\u5458" })] })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u6BCF\u65E5\u8BF7\u6C42\u4E0A\u9650 (0=\u4E0D\u9650)" }), _jsx("input", { className: styles.input, type: "number", min: 0, value: newDailyReq, onChange: (e) => setNewDailyReq(e.target.value) })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u6BCF\u65E5 Token \u4E0A\u9650 (0=\u4E0D\u9650)" }), _jsx("input", { className: styles.input, type: "number", min: 0, value: newDailyTok, onChange: (e) => setNewDailyTok(e.target.value) })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u6BCF\u6708 Token \u4E0A\u9650 (0=\u4E0D\u9650)" }), _jsx("input", { className: styles.input, type: "number", min: 0, value: newMonthlyTok, onChange: (e) => setNewMonthlyTok(e.target.value) })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u8D26\u53F7\u6709\u6548\u671F\uFF08\u7559\u7A7A\u6C38\u4E45\uFF09" }), _jsx("input", { className: styles.input, type: "date", value: newExpiresDate, onChange: (e) => setNewExpiresDate(e.target.value) })] })] }), _jsxs("label", { className: styles.checkItem, children: [_jsx("input", { type: "checkbox", checked: newAllowShell, onChange: (e) => setNewAllowShell(e.target.checked) }), "\u5141\u8BB8\u4F7F\u7528\u672C\u5730 Shell / Terminal \u5DE5\u5177\uFF08\u9AD8\u5371\uFF0C\u5EFA\u8BAE\u4EC5\u5BF9\u53D7\u4FE1\u4EFB\u7814\u53D1\u5F00\u653E\uFF09"] }), _jsxs("div", { className: styles.btnRow, style: { justifyContent: 'flex-end' }, children: [_jsx("button", { type: "button", className: styles.btn, onClick: () => setShowCreateModal(false), children: "\u53D6\u6D88" }), _jsx("button", { type: "submit", className: `${styles.btn} ${styles.btnPrimary}`, disabled: submitting, children: submitting ? '创建中…' : '确认创建' })] })] }) })), resetPwdUser && (_jsx("div", { className: styles.overlayBackdrop, children: _jsxs("form", { className: styles.modalCard, style: { maxWidth: 400 }, onSubmit: (e) => void handleResetPassword(e), children: [_jsxs("div", { className: styles.headerRow, children: [_jsx("h3", { className: styles.title, children: "\u91CD\u7F6E\u767B\u5F55\u5BC6\u7801" }), _jsx("button", { type: "button", className: `${styles.btn} ${styles.btnGhost}`, onClick: () => setResetPwdUser(null), children: "\u5173\u95ED" })] }), _jsxs("p", { className: styles.subtitle, children: ["\u76EE\u6807\u8D26\u53F7\uFF1A", resetPwdUser.displayName, " (", resetPwdUser.username, ")\u3002\u91CD\u7F6E\u540E\u5C06\u81EA\u52A8\u8E22\u4E0B\u7EBF\u65E7\u4F1A\u8BDD\u3002"] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u65B0\u5BC6\u7801 *\uFF08\u81F3\u5C11 6 \u4F4D\uFF09" }), _jsx("input", { className: styles.input, type: "password", value: resetPwdValue, onChange: (e) => setResetPwdValue(e.target.value), required: true, minLength: 6, autoFocus: true })] }), _jsxs("div", { className: styles.btnRow, style: { justifyContent: 'flex-end' }, children: [_jsx("button", { type: "button", className: styles.btn, onClick: () => setResetPwdUser(null), children: "\u53D6\u6D88" }), _jsx("button", { type: "submit", className: `${styles.btn} ${styles.btnPrimary}`, disabled: submitting, children: submitting ? '提交中…' : '确认重置' })] })] }) }))] }));
}
