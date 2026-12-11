import type { TenantStore } from '../store/tenant-store.ts';
import type { TenantUser } from '../store/types.ts';
export interface WorkspaceRecordLike {
    readonly id?: string;
    readonly workspaceId?: string;
    setTitle?(title: string): Promise<void>;
}
export interface WorkspaceRegistryLike {
    resolveByPath?(path: string): Promise<WorkspaceRecordLike | undefined>;
    create?(path: string): Promise<WorkspaceRecordLike>;
    ensureWorkspace?(path: string): Promise<WorkspaceRecordLike>;
}
/**
 * 为指定用户准备独立的隔离工作区目录 `<workspaceRoot>/<username>`，
 * 并在 DSH WorkspaceRegistry 可用时自动注册并绑定归属。
 */
export declare function ensureUserWorkspace(user: TenantUser, workspaceRoot: string, store: TenantStore, workspaceRegistry?: WorkspaceRegistryLike): Promise<{
    workspaceDir: string;
    workspaceId?: string;
}>;
export interface DirectoryPickerControllerLike {
    ctx?: {
        invocation?: {
            peer?: {
                principal?: unknown;
            };
        };
    };
    list(path?: string, signal?: AbortSignal): Promise<unknown>;
    createDirectory(path: string, name: string): Promise<unknown>;
}
export interface WorkspaceControllerLike {
    ctx?: {
        invocation?: {
            peer?: {
                principal?: unknown;
            };
        };
    };
    create(request: {
        path?: string;
    } & Record<string, unknown>): Promise<{
        workspace?: {
            workspaceId?: string;
            id?: string;
        };
    } & Record<string, unknown>>;
}
/**
 * 限制普通子用户的目录浏览与新建目录在个人隔离工作区 `user.workspaceDir` 范围内；
 * 管理员不受路径限制。
 */
export declare function installDirectoryPickerGuard(controller: DirectoryPickerControllerLike, store: TenantStore, getDesktopActiveUser?: () => TenantUser | undefined): () => void;
/**
 * 包装 `workspaceController.create`：
 * 1. 普通子用户仅允许在个人隔离目录内添加工作区；
 * 2. 创建成功后自动将新 `workspaceId` 绑定给当前用户并刷新 `remoteAccess`，使侧边栏立即可见。
 */
export declare function installWorkspaceCreationGuard(controller: WorkspaceControllerLike, store: TenantStore, onWorkspaceBound?: () => void, getDesktopActiveUser?: () => TenantUser | undefined): () => void;
