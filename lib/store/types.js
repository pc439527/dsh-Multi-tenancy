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
export function toPublicUser(user) {
    const { passwordHash: _passwordHash, ...rest } = user;
    return rest;
}
