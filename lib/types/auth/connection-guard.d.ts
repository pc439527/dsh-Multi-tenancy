import type { IncomingMessage, ServerResponse } from 'node:http';
import type { MultiTenancyConfig } from '../config.ts';
import type { TenantStore } from '../store/tenant-store.ts';
import { type TenantPrincipal, type TenantUser } from '../store/types.ts';
export interface PeerLike {
    readonly id: string;
    readonly principal: unknown;
    dispose(): Promise<void>;
}
/**
 * Connection 服务的宽松签名，同时覆盖旧版（authorizeIndex/admitConnection）与
 * 0.2.2-rc.2+ 的新版（authentication provider / admit(ConnectionTrustRequest)）。
 * 插件通过可选调用兼容两种形态。
 */
export interface ConnectionLike {
    readonly browserPeer?: PeerLike;
    readonly fetchRoutes?: ReadonlyMap<string, unknown>;
    readonly authentication?: {
        register(provider: {
            authenticate(request: ConnectionTrustRequestLike): PeerLike | undefined;
        }): () => void | Promise<void>;
        authenticate?(request: ConnectionTrustRequestLike): {
            peer: PeerLike;
        } | {
            rejection: number;
        };
    };
    authorizeIndex?(req: IncomingMessage, res: ServerResponse): boolean;
    admit(request: IncomingMessage | ConnectionTrustRequestLike): {
        peer: PeerLike;
    } | {
        rejection: number;
    };
    admitConnection?(req: IncomingMessage): {
        peer: PeerLike;
        release: () => Promise<void>;
    } | {
        rejection: number;
    };
    isTrusted?(req: IncomingMessage): boolean;
    isTrustedRequest?(req: ConnectionTrustRequestLike): boolean;
    createPeer(options: {
        principal: unknown;
        interactions?: 'answer' | 'none';
    }): PeerLike;
}
/** 新版 Connection 准入请求：同时兼容 node:http IncomingMessage 与 Fetch Headers。 */
export interface ConnectionTrustRequestLike {
    readonly headers: Headers | Readonly<Record<string, string | readonly string[] | undefined>>;
    readonly method?: string;
    readonly url?: string | URL;
    readonly signal?: AbortSignal;
}
/** 事件订阅函数签名（来自 ctx.on）。 */
export type OnHandler = (event: string, listener: (...args: any[]) => unknown, prepend?: boolean) => () => void;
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
     * 根据请求路径决定返回租户 Peer 还是 `connection.browserPeer`：
     * DSH 的 `connection.fetch.register` 精确路由（如 WeKnora `/api/weknora-visual/*`、
     * DSH 运维面板 `/dsh-service/*`）在核心层硬编码要求 `peer.principal.kind === 'owner'`，
     * 否则直接返回 403 "forbidden"。对管理员以及在 `allowedPlugins` 白名单中已授权的子用户，
     * 放行对应插件的精确 Fetch 路由。
     */
    resolvePeerForRequest(connection: ConnectionLike, user: TenantUser, reqUrl?: string | URL): PeerLike;
    /**
     * 从新版 connection.authentication provider 收到的请求中解析租户用户。
     * 兼容原生 WHATWG Headers、跨 realm Headers-like（带 .get() 方法）以及 node:http IncomingHttpHeaders。
     */
    authenticateTrustRequest(request: ConnectionTrustRequestLike): TenantUser | undefined;
    /**
     * 构造新版 `connection.authentication` 凭证校验器（DSH 0.3+）。
     * 返回已认证用户的租户 Peer（或对已授权插件 Fetch 路由返回 `browserPeer`）；未认证时返回 undefined。
     */
    createAuthenticationProvider(connection: ConnectionLike): {
        authenticate(request: ConnectionTrustRequestLike): PeerLike | undefined;
    };
    /**
     * 包装 `connection.authentication.authenticate`（DSH 0.3+ 核心统一认证入口）：
     * 同时覆盖根页面 `readRoot`、HTTP `/api/*` 以及 WebSocket `/api/remote.mux`，
     * 确保多租户 Cookie 始终优先于 DSH 内置 `dsh-host-authentication-token`（避免残留原生 owner Cookie 绕过隔离）。
     */
    installOnAuthentication(connection: ConnectionLike, authService?: ConnectionLike['authentication']): () => void;
    /**
     * 构造挂载在 `webserver/authorize`（prepend = true）的前置准入处理器（DSH 0.3+）。
     * 必须优先于 DSH 内置 `dsh-host-authentication-token` 执行，避免浏览器残留原生 owner Cookie
     * 将普通子用户的 HTTP / WebSocket（/api/remote.mux）请求误判为 owner 而绕过工作区与会话隔离。
     */
    createWebAuthorizeHandler(getConnection: () => ConnectionLike | undefined): (request: {
        headers: unknown;
        method?: string;
        url?: URL | string;
        [key: string]: unknown;
    }, policy: string) => {
        kind: "allow";
        peer?: PeerLike;
    } | {
        kind: "deny";
        status: number;
    } | undefined;
    /**
     * 从新版 webserver/index-inject 提供的 Peer 中解析当前登录用户。
     */
    userFromPeer(peer?: PeerLike): TenantUser | undefined;
    /**
     * 在 WebServer 上安装页面准入拦截（替代旧版 authorizeIndex）：
     * 未登录访问根路径/受保护页面时重定向到 /login 引导认证。
     */
    installWebAuthRedirect(on: OnHandler): () => void;
    /**
     * 包装 `ctx.connection`（旧版形态），返回 disposer 用于卸载时无痕还原。
     * 0.3.0 运行时改用 createAuthenticationProvider + installWebAuthRedirect，
     * 此方法保留用于旧版兼容与其单元测试。
     */
    installOnConnection(connection: ConnectionLike): () => void;
    /**
     * 构造 index.html 注入行：把当前登录用户的脱敏信息与权限快照写入页面全局。
     * 新版通过 webserver/index-inject 的 peer 参数识别用户；旧版回退到 AsyncLocalStorage。
     */
    appendIndexInjections(table: Array<{
        kind: string;
        name: string;
        value: unknown;
    }>, remoteAccess?: RemoteAccessLike, peer?: PeerLike): void;
}
