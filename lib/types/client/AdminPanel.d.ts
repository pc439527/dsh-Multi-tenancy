/**
 * DSH 原生「设置 → 账号与多租户」精简面板：
 * - 未初始化 / 未登录时提供初始化与登录入口（兼容 Desktop 与 Web）
 * - 已登录时提供当前账号信息、改密、退出、全局多租户开关与核心指标摘要
 * - 完整的成员、权限、额度、插件、登录页配置与安全审计均收敛在左侧宽屏「多租户控制台」中
 */
export declare function AdminPanel(): import("react").JSX.Element;
