import type { IncomingMessage, ServerResponse } from 'node:http';
import type { MultiTenancyConfig } from '../config.ts';
import type { ToolCatalogItem } from '../plugins/catalog.ts';
import type { TenantStore } from '../store/tenant-store.ts';
import { type TenantUser } from '../store/types.ts';
export declare const ADMIN_API_BASE_PATH = "/plugins/dsh-multi-tenancy/api";
export interface AdminRoutesDeps {
    store: TenantStore;
    getConfig: () => MultiTenancyConfig;
    authenticateRequest: (req: IncomingMessage) => TenantUser | undefined;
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
}
export declare function createAdminApiHandler(deps: AdminRoutesDeps): (req: IncomingMessage, res: ServerResponse) => Promise<void>;
