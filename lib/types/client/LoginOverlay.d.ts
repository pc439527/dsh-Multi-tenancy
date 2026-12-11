/**
 * 挂载在 `shell.overlay`：
 * 当多租户已启用且管理员已初始化，但当前桌面端/Web 窗口尚未登录多租户账号时，
 * 弹出模态登录框（避免 Desktop 端因不自动跳转 /login 而出现 401 卡死）。
 */
export declare function LoginOverlay(): import("react").JSX.Element | null;
