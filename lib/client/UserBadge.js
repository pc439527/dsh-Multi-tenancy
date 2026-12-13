import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useState } from 'react';
import { AUTH_CHANGED_EVENT, changeMyPassword, fetchCurrentUser, logoutCurrentUser, readInjectedUser, } from "./api.js";
import styles from './styles.module.css';
/**
 * 嵌入 DSH 原生设置页（通用设置 / 账号与多租户）的当前登录账号行组件，
 * 提供账号信息展示、修改密码与退出登录，不再占用侧边栏左下角空间。
 */
export function AccountSettingsCard(props = {}) {
    const [loadedUser, setLoadedUser] = useState(() => props.user !== undefined ? props.user : readInjectedUser());
    const [showPwdModal, setShowPwdModal] = useState(false);
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [pwdError, setPwdError] = useState(null);
    const [pwdNotice, setPwdNotice] = useState(null);
    const [changing, setChanging] = useState(false);
    const refreshUser = useCallback(() => {
        if (props.user !== undefined)
            return;
        void fetchCurrentUser().then((loaded) => {
            setLoadedUser(loaded);
        });
    }, [props.user]);
    useEffect(() => {
        if (props.user !== undefined) {
            setLoadedUser(props.user);
            return;
        }
        refreshUser();
        window.addEventListener(AUTH_CHANGED_EVENT, refreshUser);
        return () => {
            window.removeEventListener(AUTH_CHANGED_EVENT, refreshUser);
        };
    }, [props.user, refreshUser]);
    const user = props.user !== undefined ? props.user : loadedUser;
    if (!user)
        return null;
    const openPwdModal = () => {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setPwdError(null);
        setPwdNotice(null);
        setShowPwdModal(true);
    };
    const handleChangePassword = async (e) => {
        e.preventDefault();
        if (newPassword.length < 6) {
            setPwdError('新密码长度不能少于 6 位');
            return;
        }
        if (newPassword !== confirmPassword) {
            setPwdError('两次输入的新密码不一致');
            return;
        }
        setChanging(true);
        setPwdError(null);
        setPwdNotice(null);
        try {
            await changeMyPassword(currentPassword, newPassword);
            setPwdNotice('密码修改成功，旧设备登录态已自动吊销。');
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
        }
        catch (err) {
            setPwdError(err instanceof Error ? err.message : '修改密码失败');
        }
        finally {
            setChanging(false);
        }
    };
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: props.variant === 'inline' ? styles.settingsAccountInline : styles.settingsAccountRow, children: [_jsxs("div", { className: styles.settingsAccountLeft, children: [_jsx("span", { className: styles.wbAvatar, children: (user.displayName || user.username).slice(0, 1).toUpperCase() }), _jsxs("div", { style: { minWidth: 0, flex: 1 }, children: [_jsxs("div", { style: { display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'nowrap' }, children: [_jsx("strong", { className: styles.ellipsis, style: { fontSize: 13.5 }, children: user.displayName }), _jsx("span", { className: `${styles.badge} ${user.role === 'admin' ? '' : styles.badgeMuted}`, children: user.role === 'admin' ? '管理员' : '子用户' })] }), _jsx("div", { className: `${styles.subtitle} ${styles.ellipsis}`, children: props.description ?? `账号：${user.username}` })] })] }), _jsxs("div", { className: styles.btnRow, style: { flexWrap: 'nowrap', flexShrink: 0 }, children: [_jsx("button", { type: "button", className: styles.btn, onClick: openPwdModal, disabled: changing, children: "\u4FEE\u6539\u5BC6\u7801" }), _jsx("button", { type: "button", className: `${styles.btn} ${styles.btnDanger}`, onClick: () => void logoutCurrentUser(), children: "\u9000\u51FA\u767B\u5F55" })] })] }), showPwdModal && (_jsx("div", { className: styles.overlayBackdrop, children: _jsxs("form", { className: styles.overlayCard, onSubmit: (e) => void handleChangePassword(e), children: [_jsxs("div", { className: styles.headerRow, children: [_jsx("h3", { className: styles.title, children: "\u4FEE\u6539\u767B\u5F55\u5BC6\u7801" }), _jsx("button", { type: "button", className: `${styles.btn} ${styles.btnGhost}`, onClick: () => setShowPwdModal(false), children: "\u5173\u95ED" })] }), _jsxs("p", { className: styles.subtitle, children: ["\u5F53\u524D\u8D26\u53F7\uFF1A", user.displayName, " (", user.username, ")"] }), pwdError && _jsx("div", { className: styles.bannerError, children: pwdError }), pwdNotice && _jsx("div", { className: styles.bannerOk, children: pwdNotice }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u5F53\u524D\u5BC6\u7801" }), _jsx("input", { className: styles.input, type: "password", value: currentPassword, onChange: (e) => setCurrentPassword(e.target.value), required: true, autoFocus: true })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u65B0\u5BC6\u7801\uFF08\u81F3\u5C11 6 \u4F4D\uFF09" }), _jsx("input", { className: styles.input, type: "password", value: newPassword, onChange: (e) => setNewPassword(e.target.value), required: true, minLength: 6 })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u786E\u8BA4\u65B0\u5BC6\u7801" }), _jsx("input", { className: styles.input, type: "password", value: confirmPassword, onChange: (e) => setConfirmPassword(e.target.value), required: true, minLength: 6 })] }), _jsxs("div", { className: styles.btnRow, style: { justifyContent: 'flex-end' }, children: [_jsx("button", { type: "button", className: styles.btn, onClick: () => setShowPwdModal(false), children: "\u53D6\u6D88" }), _jsx("button", { type: "submit", className: `${styles.btn} ${styles.btnPrimary}`, disabled: changing, children: changing ? '保存中…' : '确认修改' })] })] }) }))] }));
}
/** 保持兼容导出 */
export const UserBadge = AccountSettingsCard;
