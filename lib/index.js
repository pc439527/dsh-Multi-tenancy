import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { Context } from '@deepseek-ai/cordis';
import { createMultiTenancyPolicy, installSessionCreateAccessGuard, } from "./access/policy.js";
import { installSessionOwnershipHook } from "./access/session-owner.js";
import { ensureUserWorkspace, installDirectoryPickerGuard, installWorkspaceCreationGuard, } from "./access/workspace-isolator.js";
import { ADMIN_API_BASE_PATH, DESKTOP_ADMIN_ROUTE, createAdminApiHandler, createDesktopAdminFetchHandler, } from "./api/admin-routes.js";
import { TenantConnectionGuard } from "./auth/connection-guard.js";
import { AUTH_BASE_PATH, DESKTOP_AUTH_ROUTE, createAuthHandlers } from "./auth/routes.js";
import { Config, resolveConfig } from "./config.js";
import { installModelGovernanceHook, } from "./llm/model-governor.js";
import { createLlmQuotaInterceptor } from "./llm/quota-tracker.js";
import { collectToolCatalog, discoverInstalledPlugins, } from "./plugins/catalog.js";
import { installGlobalToolGuard } from "./plugins/tool-governor.js";
import { TenantStore } from "./store/tenant-store.js";
export const name = 'multi-tenancy';
export const inject = [];
export { Config };
function resolveDshDataRoot(ctx) {
    const homePaths = ctx.get('homePaths');
    if (homePaths?.home)
        return homePaths.home;
    return join(homedir(), '.dsh');
}
export async function apply(rawCtx, rawConfig) {
    const ctx = rawCtx;
    const dataRoot = resolveDshDataRoot(ctx);
    const storePath = join(dataRoot, 'storages', 'multi-tenancy.json');
    const store = new TenantStore(storePath);
    await store.load();
    const getConfig = () => {
        const base = resolveConfig(rawConfig);
        const override = store.getEnabledOverride();
        return override === undefined ? base : { ...base, enabled: override };
    };
    const cfg = getConfig();
    const workspaceRoot = cfg.tenantWorkspaceRoot
        ? resolve(cfg.tenantWorkspaceRoot)
        : join(dataRoot, 'tenants');
    // 如果插件设置里填了初始管理员账号密码且尚无管理员，自动初始化
    if (cfg.initialAdminUsername && cfg.initialAdminPassword) {
        try {
            const bootstrapped = await store.ensureBootstrapAdmin(cfg.initialAdminUsername, cfg.initialAdminPassword);
            if (bootstrapped) {
                ctx.logger?.info(`[multi-tenancy] 已从插件配置初始化管理员账号: ${bootstrapped.username}`);
            }
        }
        catch (error) {
            ctx.logger?.warn('[multi-tenancy] 从配置初始化管理员失败:', error);
        }
    }
    const guard = new TenantConnectionGuard(store, getConfig);
    let remoteAccessRef;
    let workspaceRegistryRef;
    let toolsRef;
    let sessionControllerRef;
    let modelControllerRef;
    let webServerRef;
    let connectionRef;
    const getDesktopActiveUser = () => (webServerRef ? undefined : guard.getDesktopActiveUser());
    const provisionUserWorkspace = async (user) => {
        try {
            await ensureUserWorkspace(user, workspaceRoot, store, workspaceRegistryRef);
        }
        catch (error) {
            ctx.logger?.warn(`[multi-tenancy] 为用户 ${user.username} 创建隔离工作区失败:`, error);
        }
    };
    // 确保已有用户都已初始化隔离工作区
    for (const user of store.listUsers()) {
        if (!user.workspaceDir) {
            void provisionUserWorkspace(user);
        }
    }
    const isSecure = () => webServerRef?.protocol === 'https:';
    const authHandlers = createAuthHandlers({
        store,
        getConfig,
        isSecure,
        authenticateRequest: (req) => guard.authenticateRequest(req),
        authenticateFetchRequest: (req) => guard.authenticateFetchRequest(req),
        onDesktopSessionChange: (token) => guard.setDesktopSessionToken(token),
        onUserRevoked: (userId) => guard.revokeUser(userId),
        onUserCreated: provisionUserWorkspace,
    });
    const adminDeps = {
        store,
        getConfig,
        authenticateRequest: (req) => guard.authenticateRequest(req),
        authenticateFetchRequest: (req) => guard.authenticateFetchRequest(req),
        onUserRevoked: (userId) => guard.revokeUser(userId),
        onPolicyChanged: () => remoteAccessRef?.invalidate(),
        onUserCreated: provisionUserWorkspace,
        listTools: () => collectToolCatalog(toolsRef),
        listModels: async () => {
            let catalog;
            if (modelControllerRef) {
                try {
                    catalog = await modelControllerRef.catalog();
                }
                catch {
                    catalog = undefined;
                }
            }
            if (!catalog && sessionControllerRef && typeof sessionControllerRef.modelCatalog === 'function') {
                try {
                    catalog = await sessionControllerRef.modelCatalog();
                }
                catch {
                    catalog = undefined;
                }
            }
            if (!catalog)
                return [];
            const rows = [];
            for (const group of catalog.groups) {
                const groupLabel = group.label ?? group.name ?? group.id;
                for (const m of group.models) {
                    const modelLabel = m.label ?? m.name ?? m.id;
                    rows.push({
                        id: `${group.id}/${m.id}`,
                        provider: group.id,
                        model: m.id,
                        label: `${groupLabel} / ${modelLabel}`,
                    });
                }
            }
            return rows;
        },
        listPlugins: () => {
            const rootSymbol = Context.root;
            const rootCtx = rootSymbol
                ? (rawCtx[rootSymbol])
                : rawCtx.root;
            return discoverInstalledPlugins({
                services: [
                    ctx.get('pluginManager'),
                    ctx.get('pluginInventory'),
                ],
                fetchRoutes: connectionRef?.fetchRoutes,
                registry: rootCtx?.registry,
                pluginDirs: [join(dataRoot, 'plugins'), join(dataRoot, 'local-plugins')],
            });
        },
    };
    const adminHandler = createAdminApiHandler(adminDeps);
    const desktopAdminHandler = createDesktopAdminFetchHandler(adminDeps);
    // 1. 注册 remoteAccess RBAC 策略 & session/create 新会话放行守卫
    ctx.inject(['remoteAccess'], (raCtx) => {
        const remoteAccess = raCtx.get('remoteAccess');
        remoteAccessRef = remoteAccess;
        const policy = createMultiTenancyPolicy(store, getConfig);
        raCtx.effect(() => remoteAccess.registerPolicy('tenant-user', policy), 'multi-tenancy: remoteAccess policy');
        raCtx.effect(() => installSessionCreateAccessGuard(remoteAccess, store, getConfig), 'multi-tenancy: session/create access guard');
    });
    // 2. 包装 connection 鉴权网关，并注册传输层无关的 Fetch 路由（兼容 DSH Desktop / Electron IPC）
    ctx.inject(['connection'], (connCtx) => {
        const connection = connCtx.get('connection');
        connectionRef = connection;
        connCtx.effect(() => () => {
            if (connectionRef === connection)
                connectionRef = undefined;
        });
        // 0.3.0+ 新架构：注册 connection.authentication 凭证校验器，
        // 由 DSH 在 webserver/authorize 时调用，返回租户 Peer（或对已授权插件 Fetch 路由返回 browserPeer）。
        if (connection.authentication?.register) {
            const provider = guard.createAuthenticationProvider(connection);
            const dispose = connection.authentication.register(provider);
            connCtx.effect(() => () => {
                void dispose();
            }, 'multi-tenancy: authentication provider');
        }
        else {
            connCtx.effect(() => guard.installOnConnection(connection), 'multi-tenancy: connection guard');
        }
        connCtx.effect(() => () => guard.disposeAll(), 'multi-tenancy: peer pool cleanup');
        if (connection.fetch?.register) {
            connCtx.effect(() => connection.fetch.register({
                path: DESKTOP_AUTH_ROUTE,
                methods: ['GET', 'POST'],
                requestBody: 'buffered',
                fetch: authHandlers.handleDesktopAuthFetch,
            }), 'multi-tenancy: desktop auth fetch route');
            connCtx.effect(() => connection.fetch.register({
                path: DESKTOP_ADMIN_ROUTE,
                methods: ['GET', 'POST'],
                requestBody: 'buffered',
                fetch: desktopAdminHandler,
            }), 'multi-tenancy: desktop admin fetch route');
        }
    });
    // 3. Web 模式下挂载登录页、认证路由与管理员 API 路由 + index 注入
    ctx.inject(['webServer'], (webCtx) => {
        const webServer = webCtx.get('webServer');
        webServerRef = webServer;
        webCtx.effect(() => () => {
            if (webServerRef === webServer)
                webServerRef = undefined;
        });
        // 0.2.2-rc.2+：webServer.register 默认 auth: 'required'，
        // 登录页与未登录即可访问的认证端点必须显式声明 anonymous。
        webCtx.effect(() => webServer.register({
            kind: 'exact',
            path: '/login',
            auth: 'anonymous',
            handler: authHandlers.handleLoginPage,
        }), 'multi-tenancy: /login route');
        webCtx.effect(() => webServer.register({
            kind: 'prefix',
            path: AUTH_BASE_PATH,
            auth: 'anonymous',
            handler: authHandlers.handleAuthPrefix,
        }), 'multi-tenancy: auth routes');
        webCtx.effect(() => webServer.register({
            kind: 'prefix',
            path: ADMIN_API_BASE_PATH,
            auth: 'anonymous',
            handler: adminHandler,
        }), 'multi-tenancy: admin api routes');
        // 未登录访问受保护页面时重定向到 /login（替代旧版 authorizeIndex）
        webCtx.effect(() => webCtx.on('webserver/authorize', (...args) => {
            const request = args[0];
            const policy = args[1];
            if (!getConfig().enabled)
                return undefined;
            if (policy !== 'required')
                return undefined;
            const url = typeof request.url === 'string' ? request.url : (request.url?.pathname ?? '/');
            if (url.startsWith('/login') || url.startsWith('/plugins/') || url.startsWith('/api/'))
                return undefined;
            const pathOnly = url.split('?')[0];
            const isPagePath = pathOnly === '/' || pathOnly === '/index.html';
            const headers = request.headers;
            const accept = Array.isArray(headers?.accept) ? headers?.accept.join(',') : headers?.accept;
            if (!isPagePath && (!accept || !accept.includes('text/html')))
                return undefined;
            const user = guard.authenticateTrustRequest({ headers: request.headers });
            if (user)
                return undefined;
            const peer = connectionRef?.browserPeer;
            return peer ? { kind: 'allow', peer } : undefined;
        }, true));
        webCtx.effect(() => guard.installWebAuthRedirect((evt, listener) => webCtx.on(evt, listener, true)));
        webCtx.on('webserver/index-inject', (table, peer) => {
            if (Array.isArray(table)) {
                guard.appendIndexInjections(table, remoteAccessRef, peer);
            }
        });
    });
    // 4. 捕获工作区注册表引用，并为所有尚未绑定 workspaceId 的用户自动注册隔离工作区
    ctx.inject(['workspaceRegistry'], (wsCtx) => {
        workspaceRegistryRef = wsCtx.get('workspaceRegistry');
        for (const user of store.listUsers()) {
            if (!user.workspaceId) {
                void provisionUserWorkspace(user).then(() => remoteAccessRef?.invalidate());
            }
        }
    });
    // 4b. 目录选择与新建目录守卫（管理员全放行，普通子用户限制在个人隔离目录内）
    ctx.inject(['directoryPickerController'], (dpCtx) => {
        const controller = dpCtx.get('directoryPickerController');
        dpCtx.effect(() => installDirectoryPickerGuard(controller, store, getDesktopActiveUser), 'multi-tenancy: directoryPicker guard');
    });
    // 4c. 工作区创建守卫与归属自动绑定
    ctx.inject(['workspaceController'], (wcCtx) => {
        const controller = wcCtx.get('workspaceController');
        wcCtx.effect(() => installWorkspaceCreationGuard(controller, store, () => remoteAccessRef?.invalidate(), getDesktopActiveUser), 'multi-tenancy: workspace creation guard');
    });
    // 5. 会话归属自动绑定 & 模型白名单过滤
    ctx.inject(['sessionController'], (scCtx) => {
        const controller = scCtx.get('sessionController');
        sessionControllerRef = controller;
        scCtx.effect(() => installSessionOwnershipHook(controller, store, remoteAccessRef, getDesktopActiveUser), 'multi-tenancy: session ownership hook');
        scCtx.effect(() => installModelGovernanceHook(controller, store, getDesktopActiveUser), 'multi-tenancy: model governance hook');
    });
    // 5b. 0.3.0+：模型目录由 ModelController 提供（models/catalog Remote）
    ctx.inject(['modelController'], (mcCtx) => {
        modelControllerRef = mcCtx.get('modelController');
        mcCtx.effect(() => () => {
            if (modelControllerRef)
                modelControllerRef = undefined;
        });
    });
    // 6. 工具权限强制守卫
    ctx.inject(['tools'], (toolCtx) => {
        const tools = toolCtx.get('tools');
        toolsRef = tools;
        toolCtx.effect(() => installGlobalToolGuard(tools, store, getDesktopActiveUser), 'multi-tenancy: global tool guard');
    });
    // 7. LLM 流式推理配额与模型守卫
    ctx.inject(['llm'], (llmCtx) => {
        const interceptor = createLlmQuotaInterceptor(store, getDesktopActiveUser);
        llmCtx.on('llm/stream', interceptor);
    });
}
