import type { TenantStore } from '../store/tenant-store.ts';
import type { TenantUser } from '../store/types.ts';
export interface SessionControllerLike {
    ctx?: {
        invocation?: {
            peer?: {
                principal?: unknown;
            };
        };
    };
    create(request: Record<string, unknown>): Promise<{
        sessionId?: string;
    } & Record<string, unknown>>;
    fork(request: Record<string, unknown>): Promise<{
        sessionId?: string;
    } & Record<string, unknown>>;
}
export interface RemoteAccessInvalidator {
    invalidate(principal?: unknown): void;
}
/**
 * 包装 `SessionController.create` 与 `SessionController.fork`：
 * 1. 对普通子用户强制将新建会话绑定到其专属工作区目录；
 * 2. 创建或 Fork 成功后立即将 `sessionId` 归属到当前 `principal.userId` 并刷新 `remoteAccess` 快照。
 */
export declare function installSessionOwnershipHook(controller: SessionControllerLike, store: TenantStore, remoteAccess?: RemoteAccessInvalidator, getDesktopActiveUser?: () => TenantUser | undefined): () => void;
