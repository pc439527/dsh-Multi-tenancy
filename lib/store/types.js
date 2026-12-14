export const DEFAULT_LOGIN_PAGE_CONFIG = {
    title: 'DeepSeek Harness',
    subtitle: '企业多租户统一工作台',
    submitLabel: '登录',
    footerHint: '如需开通账号、重置密码或调整模型/插件权限，请联系系统管理员。',
    logoUrl: '',
    theme: 'obsidian',
    customCss: '',
};
export const DEFAULT_USER_QUOTA = {
    dailyRequests: 0,
    dailyTokens: 0,
    monthlyTokens: 0,
};
export const SHELL_TOOL_NAMES = new Set([
    'bash',
    'bash_persistent',
    'pwsh',
    'pwsh_persistent',
    'terminal',
    'run_command',
    'shell',
]);
export function isUserExpired(user, now = Date.now()) {
    return typeof user.expiresAt === 'number' && Number.isFinite(user.expiresAt) && user.expiresAt > 0 && now >= user.expiresAt;
}
export const PLUGIN_BRIDGE_SYMBOL = Symbol.for('dsh.plugin.bridge.v1');
export function toPublicUser(user) {
    const { passwordHash: _passwordHash, ...rest } = user;
    return rest;
}
