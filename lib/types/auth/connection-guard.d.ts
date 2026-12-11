import type { IncomingMessage, ServerResponse } from 'node:http';
import type { MultiTenancyConfig } from '../config.ts';
import type { TenantStore } from '../store/tenant-store.ts';
import { type TenantPrincipal, type TenantUser } from '../store/types.ts';
export interface PeerLike {
    readonly id: string;
    readonly principal: unknown;
    dispose(): Promise<void>;
}
export interface ConnectionLike {
    readonly browserPeer?: PeerLike;
    readonly fetchRoutes?: ReadonlyMap<string, unknown>;
    authorizeIndex(req: IncomingMessage, res: ServerResponse): boolean;
    admit(req: IncomingMessage): {
        peer: PeerLike;
    } | {
        rejection: number;
    };
    admitConnection(req: IncomingMessage): {
        peer: PeerLike;
        release: () => Promise<void>;
    } | {
        rejection: number;
    };
    isTrusted(req: IncomingMessage): boolean;
    createPeer(options: {
        principal: unknown;
        interactions?: 'answer' | 'none';
    }): PeerLike;
}
export interface RemoteAccessLike {
    snapshotFor(principal: unknown): unknown;
    invalidate(principal?: unknown): void;
}
export declare const TENANT_USER_GLOBAL_KEY = "__DSH_TENANT_USER__";
export declare const TENANT_TOKEN_HEADER = "x-dsh-tenant-token";
/**
 * 负责解析多租户 Cookie / Desktop 令牌、管理每用户 Peer 生命周期，并安全包装 `ctx.connection` 的入口方法。
 */
export declare class TenantConnectionGuard {
    private readonly store;
    private readonly getConfig;
    private readonly peersByUserId;
    private readonly indexUserStorage;
    private lastAuthorizedUser;
    private desktopSessionToken;
    constructor(store: TenantStore, getConfig: () => MultiTenancyConfig);
    authenticateToken(rawToken: string | undefined): TenantUser | undefined;
    authenticateRequest(req: IncomingMessage): TenantUser | undefined;
    authenticateFetchRequest(request: Request): TenantUser | undefined;
    setDesktopSessionToken(token: string | undefined): void;
    getDesktopActiveUser(): TenantUser | undefined;
    principalForUser(user: TenantUser): TenantPrincipal | {
        readonly kind: 'owner';
        readonly userId: string;
    };
    getOrCreatePeer(connection: ConnectionLike, user: TenantUser): PeerLike;
    /** 吊销指定用户的活跃 Peer（踢下线/改密/禁用/角色变更时调用） */
    revokeUser(userId: string): void;
    /** 释放全部 Peer（插件卸载时调用） */
    disposeAll(): Promise<void>;
    /** 读取当前正在渲染 index.html 的用户 */
    getCurrentIndexUser(): TenantUser | undefined;
    /**
     * 包装 `ctx.connection`，返回 disposer 用于卸载时无痕还原。
     */
    installOnConnection(connection: ConnectionLike): () => void;
    /**
     * 构造 index.html 注入行：把当前登录用户的脱敏信息与权限快照写入页面全局。
     */
    appendIndexInjections(table: Array<{
        kind: string;
        name: string;
        value: unknown;
    }>, remoteAccess?: RemoteAccessLike): void;
}
