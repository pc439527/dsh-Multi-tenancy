import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { AUTH_CHANGED_EVENT, fetchAuthStatus, isDesktopClientOrigin, isDesktopTransport, loginWithPassword, } from "./api.js";
import styles from './styles.module.css';
/**
 * 挂载在 `shell.overlay`：
 * 当多租户已启用且管理员已初始化，但当前桌面端/Web 窗口尚未登录多租户账号时，
 * 弹出模态登录框（避免 Desktop 端因不自动跳转 /login 而出现 401 卡死）。
 */
export function LoginOverlay() {
    const [status, setStatus] = useState(null);
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState(null);
    const [submitting, setSubmitting] = useState(false);
    useEffect(() => {
        let active = true;
        const check = () => {
            void fetchAuthStatus()
                .then((res) => {
                if (active)
                    setStatus(res);
            })
                .catch(() => {
                // 忽略网络瞬断
            });
        };
        check();
        const onAuthChanged = () => check();
        window.addEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
        const timer = window.setInterval(check, 15_000);
        return () => {
            active = false;
            window.removeEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
            window.clearInterval(timer);
        };
    }, []);
    if (isDesktopClientOrigin()) {
        return null;
    }
    if (!status || status.desktopUnsupported || !status.enabled || status.needsBootstrap || status.authenticated) {
        return null;
    }
    const handleLogin = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        setError(null);
        try {
            await loginWithPassword(username.trim(), password);
            if (isDesktopTransport()) {
                setUsername('');
                setPassword('');
                setSubmitting(false);
            }
            else {
                window.location.reload();
            }
        }
        catch (err) {
            setError(err instanceof Error ? err.message : '登录失败，请检查账号密码');
            setSubmitting(false);
        }
    };
    return (_jsx("div", { className: styles.overlayBackdrop, children: _jsxs("form", { className: styles.overlayCard, onSubmit: (e) => void handleLogin(e), children: [_jsxs("div", { children: [_jsx("h3", { className: styles.title, children: "DeepSeek Harness \u591A\u79DF\u6237\u767B\u5F55" }), _jsx("p", { className: styles.subtitle, children: "\u5F53\u524D\u5B9E\u4F8B\u5DF2\u542F\u7528\u591A\u79DF\u6237\u6743\u9650\u7BA1\u63A7\uFF0C\u8BF7\u4F7F\u7528\u7BA1\u7406\u5458\u5206\u914D\u7684\u8D26\u53F7\u5BC6\u7801\u767B\u5F55\u3002" })] }), error && _jsx("div", { className: styles.bannerError, children: error }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u7528\u6237\u540D" }), _jsx("input", { className: styles.input, value: username, onChange: (e) => setUsername(e.target.value), required: true, autoFocus: true, placeholder: "\u8BF7\u8F93\u5165\u7528\u6237\u540D" })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u5BC6\u7801" }), _jsx("input", { className: styles.input, type: "password", value: password, onChange: (e) => setPassword(e.target.value), required: true, placeholder: "\u8BF7\u8F93\u5165\u5BC6\u7801" })] }), _jsx("button", { type: "submit", className: `${styles.btn} ${styles.btnPrimary}`, disabled: submitting, children: submitting ? '登录中…' : '登录' })] }) }));
}
