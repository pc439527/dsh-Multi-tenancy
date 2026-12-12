import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { AUTH_CHANGED_EVENT, fetchAuthStatus } from "./api.js";
import styles from './styles.module.css';
import { AccountSettingsCard } from "./UserBadge.js";
export function SetupCard() {
    const [status, setStatus] = useState(null);
    useEffect(() => {
        const refresh = () => {
            void fetchAuthStatus()
                .then(setStatus)
                .catch(() => { });
        };
        refresh();
        window.addEventListener(AUTH_CHANGED_EVENT, refresh);
        return () => {
            window.removeEventListener(AUTH_CHANGED_EVENT, refresh);
        };
    }, []);
    if (!status)
        return null;
    if (status.needsBootstrap) {
        return (_jsx("div", { className: styles.card, children: _jsxs("div", { className: styles.headerRow, children: [_jsxs("div", { children: [_jsx("strong", { children: "\u591A\u79DF\u6237\u6743\u9650\u7BA1\u63A7\uFF08\u5F85\u521D\u59CB\u5316\uFF09" }), _jsx("p", { className: styles.subtitle, children: "\u5C1A\u672A\u521B\u5EFA\u7BA1\u7406\u5458\u8D26\u53F7\uFF08\u5F53\u524D\u4E0D\u62E6\u622A\u73B0\u6709\u8FDE\u63A5\uFF09\u3002\u8BF7\u524D\u5F80\u300C\u8BBE\u7F6E \u2192 \u8D26\u53F7\u4E0E\u591A\u79DF\u6237\u300D\u5B8C\u6210\u7BA1\u7406\u5458\u521D\u59CB\u5316\u3002" })] }), _jsx("span", { className: `${styles.badge} ${styles.badgeMuted}`, children: "\u5F85\u521D\u59CB\u5316" })] }) }));
    }
    if (status.authenticated && status.user) {
        return (_jsx(AccountSettingsCard, { user: status.user, description: status.user.role === 'admin'
                ? `账号：${status.user.username} · 多租户管控${status.enabled ? '已启用' : '已暂停'}，可在左侧「多租户控制台」管理成员与登录页`
                : `账号：${status.user.username} · 由管理员统一托管模型与权限` }));
    }
    return null;
}
