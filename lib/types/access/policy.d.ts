import type { MultiTenancyConfig } from '../config.ts';
import type { TenantStore } from '../store/tenant-store.ts';
import { type TenantPrincipal, type TenantUser } from '../store/types.ts';
/** 普通子用户在 global 资源上允许调用的基础只读/会话入口动作 */
export declare const USER_GLOBAL_ACTIONS: readonly string[];
/** 管理员在以 tenant-user 身份登录（开启侧边栏会话隔离）时额外允许的管理动作 */
export declare const ADMIN_EXTRA_GLOBAL_ACTIONS: readonly string[];
/** 用户对自己拥有的单个 Session 允许调用的全部动作 */
export declare const OWNED_SESSION_ACTIONS: readonly string[];
/** 用户对自己拥有的 Workspace 允许调用的动作 */
export declare const OWNED_WORKSPACE_ACTIONS: readonly string[];
/**
 * 判断用户是否被授权访问指定的插件命名空间或动作（如 `weknora`、`@local/dsh-weknora-visual` 或 `weknora/query`）。
 */
export declare function isPluginAllowedForUser(user: TenantUser, namespaceOrAction: string): boolean;
export interface RemoteAccessBindingLike {
    readonly role: {
        readonly name: string;
        readonly resource: 'global' | 'session' | 'workspace';
        readonly actions: readonly string[];
    };
    readonly resource: {
        readonly kind: 'global';
    } | {
        readonly kind: 'session';
        readonly id: string;
    } | {
        readonly kind: 'workspace';
        readonly id: string;
    };
    readonly condition?: (request: {
        readonly action: string;
        readonly resource: unknown;
        readonly args?: Readonly<Record<string, unknown>>;
    }) => {
        readonly kind: 'allow';
    } | {
        readonly kind: 'deny';
        readonly reason: string;
    };
}
export interface RemoteAccessPolicyLike {
    bindings(principal: TenantPrincipal): readonly RemoteAccessBindingLike[];
    explain?(request: {
        principal: TenantPrincipal;
        action: string;
    }): string | undefined;
}
/**
 * 构建注册到 `ctx.remoteAccess.registerPolicy('tenant-user', ...)` 的多租户 RBAC 策略。
 */
export declare function createMultiTenancyPolicy(store: TenantStore, getConfig: () => MultiTenancyConfig): RemoteAccessPolicyLike;
export interface RemoteAccessDecideRequestLike {
    readonly principal: {
        readonly kind: string;
        readonly userId?: string;
    };
    readonly action: string;
    readonly resources: readonly {
        readonly kind: string;
        readonly id?: string;
    }[];
    readonly args?: Readonly<Record<string, unknown>>;
}
export interface RemoteAccessDeciderLike {
    decide?(request: RemoteAccessDecideRequestLike): {
        readonly kind: 'allow';
    } | {
        readonly kind: 'deny';
        readonly reason: string;
    };
}
/**
 * 包装 `remoteAccess.decide`，解决 `session/create` 的两类合法请求被静态绑定误拒的问题：
 * 1. 前端调用 `session/create` 时可能预先携带客户端生成的新 `sessionId`（尚未落盘归属任何用户）；
 * 2. 管理员以 `tenant-user` 身份登录时允许在任意工作区创建会话。
 */
export declare function installSessionCreateAccessGuard(remoteAccess: RemoteAccessDeciderLike, store: TenantStore, getConfig: () => MultiTenancyConfig): () => void;
export interface SettingsDescribeResultLike {
    writable?: boolean;
    hasDocument?: boolean;
    namespaces?: Array<{
        ns?: string;
        [k: string]: unknown;
    }>;
    [k: string]: unknown;
}
export interface SettingsControllerLike {
    ctx?: {
        invocation?: {
            peer?: {
                principal?: {
                    kind?: string;
                    userId?: string;
                };
            };
        };
    };
    describe(): SettingsDescribeResultLike | Promise<SettingsDescribeResultLike>;
}
/**
 * 包装 `SettingsController.describe`：
 * 允许子用户只读读取管理员配置好的插件与皮肤设置（如 `dsh-claude-style`），
 * 同时强制返回 `writable: false` 并隐藏多租户自身配置命名空间。
 */
export declare function installSettingsDescribeGuard(controller: SettingsControllerLike, store: TenantStore, getDesktopActiveUser?: () => TenantUser | undefined): () => void;
