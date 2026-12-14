import { type LoginPageConfig } from '../store/types.ts';
export interface RenderLoginPageOptions {
    needsBootstrap: boolean;
    title?: string;
    loginPage?: Partial<LoginPageConfig>;
    /** 仅用于控制台预览模式：禁用真实提交，展示交互样式 */
    preview?: boolean;
}
/**
 * 自包含独立登录页与首次初始化管理员向导 HTML（零外部 CDN 依赖，适用于公司内网离线环境）。
 *
 * 固定登录核心字段与 DOM 钩子（自定义 CSS 可安全覆盖样式，不会破坏登录流程）：
 * - 页面容器: `body.dsh-login-page` (`data-theme`, `data-mode`)
 * - 左右分栏容器: `.dsh-login-shell`
 * - 左侧视觉面板: `.dsh-login-hero` / `.dsh-login-brand` / `.dsh-login-logo` / `.dsh-login-brand-name` / `.dsh-login-kicker` / `.dsh-login-hero-title` / `.dsh-login-hero-desc` / `.dsh-login-hero-meta`
 * - 右侧登录面板: `main.dsh-login-card` / `.dsh-login-title` / `.dsh-login-subtitle`
 * - 错误提示: `#errorBox.dsh-login-error`
 * - 固定表单: `form#authForm.dsh-login-form`
 *   - 用户名字段: `.dsh-login-field[data-field="username"]` -> `input#username[name="username"]`
 *   - 密码字段: `.dsh-login-field[data-field="password"]` -> `input#password[name="password"]`
 *   - 提交按钮: `button#submitBtn.dsh-login-submit[type="submit"]`
 * - 页脚提示: `.dsh-login-footer`
 */
export declare function renderLoginPageHtml(options: RenderLoginPageOptions): string;
