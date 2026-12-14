export const DEFAULT_LOGIN_PAGE_CONFIG = {
    brandName: 'DeepSeek Harness',
    title: '工作台',
    subtitle: '登录账户以继续访问业务工作台',
    heroKicker: 'ENTERPRISE AI WORKSPACE',
    heroTitle: '让每一次智能协作\n更清晰、更高效',
    heroDesc: '统一模型接入、知识库权限与团队工作区，让业务决策建立在安全、可控的数据之上。',
    backgroundImageUrl: '',
    submitLabel: '登录',
    footerHint: '如需开通账号、重置密码或调整权限，请联系系统管理员。',
    logoUrl: '',
    theme: 'minimal-light',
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
