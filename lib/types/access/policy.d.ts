import type { MultiTenancyConfig } from '../config.ts';
import type { TenantStore } from '../store/tenant-store.ts';
import type { TenantPrincipal } from '../store/types.ts';
/** 普通子用户在 global 资源上允许调用的基础只读/会话入口动作 */
export declare const USER_GLOBAL_ACTIONS: readonly string[];
/** 管理员在以 tenant-user 身份登录（开启侧边栏会话隔离）时额外允许的管理动作 */
export declare const ADMIN_EXTRA_GLOBAL_ACTIONS: readonly string[];
/** 用户对自己拥有的单个 Session 允许调用的全部动作 */
export declare const OWNED_SESSION_ACTIONS: readonly string[];
/** 用户对自己拥有的 Workspace 允许调用的动作 */
export declare const OWNED_WORKSPACE_ACTIONS: readonly string[];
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
