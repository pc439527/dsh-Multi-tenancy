import { createElement } from 'react';
import { AdminPanel } from "./AdminPanel.js";
import { readInjectedUser } from "./api.js";
import { LoginOverlay } from "./LoginOverlay.js";
import { SetupCard } from "./SetupCard.js";
import { TenantWorkbench } from "./TenantWorkbench.js";
export const name = 'dsh-multi-tenancy';
export const inject = ['slots'];
const WORKBENCH_PANEL_ID = 'multi-tenancy-console';
/** 始终允许普通子用户看到的内置核心面板 ID（不包含仅管理员可见的 plugins 插件市场） */
const SUBUSER_CORE_PANEL_IDS = new Set([
    WORKBENCH_PANEL_ID,
    'automations',
    'code-review',
    'review',
]);
function normalizeToken(raw) {
    return raw
        .trim()
        .toLowerCase()
        .replace(/^@[^/]+\//, '')
        .replace(/^dsh-/, '')
        .replace(/-panel$/, '')
        .replace(/-visual$/, '');
}
function isSidebarPanelAllowedForSubUser(panelId, user) {
    const id = panelId.trim().toLowerCase();
    if (!id)
        return false;
    if (id === 'plugins')
        return false;
    if (SUBUSER_CORE_PANEL_IDS.has(id))
        return true;
    const panelNorm = normalizeToken(id);
    for (const rawEntry of user.allowedPlugins) {
        const entry = rawEntry.trim().toLowerCase();
        if (!entry)
            continue;
        if (entry === '*')
            return true;
        if (entry === id)
            return true;
        const entryNorm = normalizeToken(entry.split('/')[0] === entry ? entry : entry);
        if (entryNorm &&
            panelNorm &&
            (entryNorm === panelNorm ||
                entryNorm.includes(panelNorm) ||
                panelNorm.includes(entryNorm))) {
            return true;
        }
    }
    return false;
}
function MultiTenancySectionIcon(props) {
    const size = props.size ?? 16;
    return createElement('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 2,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
    }, createElement('path', { d: 'M12 2L4 5v6c0 5.25 3.4 10.15 8 11 4.6-.85 8-5.75 8-11V5l-8-3z' }), createElement('circle', { cx: 12, cy: 11, r: 2.5 }));
}
export function apply(ctx) {
    try {
        const slots = ctx.slots;
        if (!slots)
            return;
        const injectedUser = readInjectedUser();
        const isSubUser = Boolean(injectedUser && injectedUser.role !== 'admin');
        // 对普通子用户过滤侧边栏未授权的第三方插件与插件管理面板（后端 RBAC 与 Fetch 守卫同步强制拦截）
        if (isSubUser && injectedUser && typeof slots.entriesOfSlot === 'function') {
            const origEntriesOfSlot = slots.entriesOfSlot.bind(slots);
            slots.entriesOfSlot = (slotName) => {
                const entries = origEntriesOfSlot(slotName);
                if (slotName !== 'sidebar.panellist')
                    return entries;
                return entries.filter((entry) => {
                    const id = typeof entry?.options?.id === 'string' ? entry.options.id : '';
                    return isSidebarPanelAllowedForSubUser(id, injectedUser);
                });
            };
        }
        // 0. 左侧导航栏独立入口 + 主内容区全屏工作台
        slots.inject('main', () => slots.register({
            name: 'main',
            key: WORKBENCH_PANEL_ID,
        }, TenantWorkbench));
        slots.inject('sidebar.panellist', () => slots.register({
            name: 'sidebar.panellist',
            id: WORKBENCH_PANEL_ID,
            order: 29,
            label: () => (isSubUser ? '我的账号与配额' : '多租户控制台'),
        }, MultiTenancySectionIcon));
        // 1. 全局浮层：已启用多租户但未登录时弹出模态登录框（兼容 Desktop 与 Web 端）
        slots.inject('shell.overlay', () => slots.register({
            name: 'shell.overlay',
            id: 'multi-tenancy-login-overlay',
            order: 100,
        }, LoginOverlay));
        // 2. DSH 原生设置页导航与主面板（账号信息、改密、退出、初始化向导与管理台）
        slots.inject('settings.section', () => slots.register({
            name: 'settings.section',
            id: 'multi-tenancy-admin',
            order: 45,
            label: () => '账号与多租户',
        }, AdminPanel));
        slots.inject('settings.section.icon', () => slots.register({
            name: 'settings.section.icon',
            id: 'multi-tenancy-admin',
            order: 45,
        }, MultiTenancySectionIcon));
        // 3. DSH 原生「通用设置」中的当前登录账号卡片（支持所有已登录用户查看账号、修改密码与退出登录）
        slots.inject('settings.general.item', () => slots.register({
            name: 'settings.general.item',
            id: 'multi-tenancy-setup-card',
            order: 15,
        }, SetupCard));
    }
    catch (error) {
        // 遵循 dsh-plugin-dev-guide all-or-nothing boot 防护：客户端插件初始化失败不阻塞整页渲染
        console.error('[dsh-multi-tenancy/client] init failed:', error);
    }
}
