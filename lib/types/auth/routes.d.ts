import type { IncomingMessage, ServerResponse } from 'node:http';
import type { MultiTenancyConfig } from '../config.ts';
import type { TenantStore } from '../store/tenant-store.ts';
import { type TenantUser } from '../store/types.ts';
export declare const AUTH_BASE_PATH = "/plugins/dsh-multi-tenancy/auth";
export declare const DESKTOP_AUTH_ROUTE = "/api/dsh-multi-tenancy/auth";
export interface AuthRoutesDeps {
    store: TenantStore;
    getConfig: () => MultiTenancyConfig;
    isSecure: () => boolean;
    authenticateRequest: (req: IncomingMessage) => TenantUser | undefined;
    authenticateFetchRequest?: (request: Request) => TenantUser | undefined;
    onDesktopSessionChange?: (token: string | undefined) => void;
    onUserRevoked: (userId: string) => void;
    onUserCreated?: (user: TenantUser) => Promise<void>;
}
export declare function readJsonBody<T = Record<string, unknown>>(req: IncomingMessage): Promise<T>;
export declare function sendJson(res: ServerResponse, status: number, payload: unknown, extraHeaders?: Record<string, string>): void;
export declare function fetchJsonResponse(status: number, payload: unknown, extraHeaders?: Record<string, string>): Response;
export declare function createAuthHandlers(deps: AuthRoutesDeps): {
    handleLoginPage: (req: IncomingMessage, res: ServerResponse) => Promise<void>;
    handleAuthPrefix: (req: IncomingMessage, res: ServerResponse) => Promise<void>;
    handleDesktopAuthFetch: (request: Request) => Promise<Response>;
};
