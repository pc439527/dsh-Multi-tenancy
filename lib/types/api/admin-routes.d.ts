import type { IncomingMessage, ServerResponse } from 'node:http';
import type { MultiTenancyConfig } from '../config.ts';
import type { ToolCatalogItem } from '../plugins/catalog.ts';
import type { TenantStore } from '../store/tenant-store.ts';
import { type KnowledgeBaseCatalogItem, type TenantUser } from '../store/types.ts';
export declare const ADMIN_API_BASE_PATH = "/plugins/dsh-multi-tenancy/api";
export declare const DESKTOP_ADMIN_ROUTE = "/api/dsh-multi-tenancy/admin";
export interface AdminRoutesDeps {
    store: TenantStore;
    getConfig: () => MultiTenancyConfig;
    authenticateRequest: (req: IncomingMessage) => TenantUser | undefined;
    authenticateFetchRequest?: (request: Request) => TenantUser | undefined;
    onUserRevoked: (userId: string) => void;
    onPolicyChanged: (userId?: string) => void;
    onUserCreated: (user: TenantUser) => Promise<void>;
    listTools: () => ToolCatalogItem[];
    listModels: () => Promise<Array<{
        id: string;
        provider: string;
        model: string;
        label: string;
    }>>;
    listPlugins: () => Promise<Array<{
        id: string;
        name: string;
        enabled: boolean;
    }>>;
    listKnowledgeBases?: () => Promise<{
        available: boolean;
        items: KnowledgeBaseCatalogItem[];
    }>;
}
export declare function createAdminApiHandler(deps: AdminRoutesDeps): (req: IncomingMessage, res: ServerResponse) => Promise<void>;
/**
 * 传输层无关的 WHATWG Fetch 管理员处理器，挂载在 `ctx.connection.fetch.register('/api/dsh-multi-tenancy/admin')`，
 * 仅使用 GET / POST 动作分发以兼容 DSH Desktop（Electron IPC）的 `ConnectionFetchRoute` 约束。
 */
export declare function createDesktopAdminFetchHandler(deps: AdminRoutesDeps): (request: Request) => Promise<Response>;
