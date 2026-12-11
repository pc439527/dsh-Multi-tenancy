import type { TenantStore } from '../store/tenant-store.ts';
import type { TenantUser } from '../store/types.ts';
export interface WorkspaceRegistryLike {
    create?(input: {
        path: string;
        name?: string;
    }): Promise<{
        workspaceId?: string;
        id?: string;
    }>;
    ensureWorkspace?(path: string): Promise<{
        workspaceId?: string;
        id?: string;
    }>;
}
/**
 * 为指定用户准备独立的隔离工作区目录 `<workspaceRoot>/<username>`，
 * 并在 DSH WorkspaceRegistry 可用时自动注册并绑定归属。
 */
export declare function ensureUserWorkspace(user: TenantUser, workspaceRoot: string, store: TenantStore, workspaceRegistry?: WorkspaceRegistryLike): Promise<{
    workspaceDir: string;
    workspaceId?: string;
}>;
