import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { changeMyPassword, fetchCurrentUser, logoutCurrentUser, readInjectedUser, } from "./api.js";
import styles from './styles.module.css';
export function UserBadge() {
    const [user, setUser] = useState(() => readInjectedUser());
    const [changing, setChanging] = useState(false);
    useEffect(() => {
        if (!user) {
            void fetchCurrentUser().then((loaded) => {
                if (loaded)
                    setUser(loaded);
            });
        }
    }, [user]);
    if (!user)
        return null;
    const handleChangePassword = async () => {
        const currentPassword = window.prompt('请输入当前密码：');
        if (!currentPassword)
            return;
        const newPassword = window.prompt('请输入新密码（至少 6 位）：');
        if (!newPassword || newPassword.length < 6) {
            window.alert('新密码长度不能少于 6 位');
            return;
        }
        setChanging(true);
        try {
            await changeMyPassword(currentPassword, newPassword);
            window.alert('密码修改成功，旧设备登录态已自动吊销。');
        }
        catch (err) {
            window.alert(err instanceof Error ? err.message : '修改密码失败');
        }
        finally {
            setChanging(false);
        }
    };
    return (_jsxs("div", { className: styles.footerWidget, children: [_jsx("span", { className: styles.userChip, title: `${user.displayName} (${user.username})`, children: user.displayName }), _jsx("button", { type: "button", className: styles.btn, onClick: () => void handleChangePassword(), disabled: changing, title: "\u4FEE\u6539\u767B\u5F55\u5BC6\u7801", children: "\u6539\u5BC6" }), _jsx("button", { type: "button", className: `${styles.btn} ${styles.btnDanger}`, onClick: () => void logoutCurrentUser(), title: "\u9000\u51FA\u5F53\u524D\u8D26\u53F7", children: "\u9000\u51FA" })] }));
}
