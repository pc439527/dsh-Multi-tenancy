import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { AUTH_CHANGED_EVENT, fetchAuthStatus } from "./api.js";
import styles from './styles.module.css';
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
        return (_jsx("div", { className: styles.card, children: _jsxs("div", { className: styles.headerRow, children: [_jsxs("div", { children: [_jsx("strong", { children: "\u591A\u79DF\u6237\u6743\u9650\u7BA1\u63A7\uFF08\u5F85\u521D\u59CB\u5316\uFF09" }), _jsx("p", { className: styles.subtitle, children: "\u5C1A\u672A\u521B\u5EFA\u7BA1\u7406\u5458\u8D26\u53F7\uFF08\u5F53\u524D\u4E0D\u62E6\u622A\u73B0\u6709\u8FDE\u63A5\uFF09\u3002\u8BF7\u524D\u5F80\u5DE6\u4FA7\u201C\u8BBE\u7F6E \u2192 \u591A\u79DF\u6237\u4E0E\u6743\u9650\u201D\u5B8C\u6210\u7BA1\u7406\u5458\u521D\u59CB\u5316\u3002" })] }), _jsx("span", { className: `${styles.badge} ${styles.badgeMuted}`, children: "\u5F85\u521D\u59CB\u5316" })] }) }));
    }
    if (status.user?.role !== 'admin')
        return null;
    return (_jsx("div", { className: styles.card, children: _jsxs("div", { className: styles.headerRow, children: [_jsxs("div", { children: [_jsx("strong", { children: "\u591A\u79DF\u6237\u6743\u9650\u7BA1\u63A7\uFF08\u5DF2\u542F\u7528\uFF09" }), _jsxs("p", { className: styles.subtitle, children: ["\u5F53\u524D\u7BA1\u7406\u5458\uFF1A", status.user.displayName, " (", status.user.username, ")\u3002\u8BF7\u5728\u5DE6\u4FA7\u201C\u8BBE\u7F6E \u2192 \u591A\u79DF\u6237\u4E0E\u6743\u9650\u201D\u4E2D\u7BA1\u7406\u5B50\u7528\u6237\u3001\u63D2\u4EF6\u5DE5\u5177\u6743\u9650\u4E0E API \u914D\u989D\u3002"] })] }), _jsx("span", { className: styles.badge, children: "\u5DF2\u6FC0\u6D3B" })] }) }));
}
