import { readdir, readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { createMultiTenancyPolicy, installSessionCreateAccessGuard, } from "./access/policy.js";
import { installSessionOwnershipHook } from "./access/session-owner.js";
import { ensureUserWorkspace, installDirectoryPickerGuard, installWorkspaceCreationGuard, } from "./access/workspace-isolator.js";
import { ADMIN_API_BASE_PATH, DESKTOP_ADMIN_ROUTE, createAdminApiHandler, createDesktopAdminFetchHandler, } from "./api/admin-routes.js";
import { TenantConnectionGuard } from "./auth/connection-guard.js";
import { AUTH_BASE_PATH, DESKTOP_AUTH_ROUTE, createAuthHandlers } from "./auth/routes.js";
import { Config, resolveConfig } from "./config.js";
import { installModelGovernanceHook } from "./llm/model-governor.js";
import { createLlmQuotaInterceptor } from "./llm/quota-tracker.js";
import { collectToolCatalog } from "./plugins/catalog.js";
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
            if (!sessionControllerRef)
                return [];
            const catalog = await sessionControllerRef.modelCatalog();
            const rows = [];
            for (const group of catalog.groups) {
                for (const m of group.models) {
                    rows.push({
                        id: `${group.id}/${m.id}`,
                        provider: group.id,
                        model: m.id,
                        label: `${group.label ?? group.id} / ${m.label ?? m.id}`,
                    });
                }
            }
            return rows;
        },
        listPlugins: async () => {
            const seen = new Map();
            const ignoredIds = new Set(['dsh-multi-tenancy', 'multi-tenancy']);
            const addPlugin = (idRaw, nameRaw, enabled = true) => {
                const id = (idRaw ?? '').trim();
                if (!id || ignoredIds.has(id) || id.startsWith('@deepseek-ai/'))
                    return;
                if (!seen.has(id)) {
                    seen.set(id, { id, name: (nameRaw ?? id).trim() || id, enabled });
                }
            };
            // 1. 尝试从 DSH 内置 pluginInventory / pluginManager 服务读取
            for (const svcName of ['pluginInventory', 'pluginManager']) {
                const svc = ctx.get(svcName);
                try {
                    const raw = svc?.list ? await svc.list() : svc?.snapshot?.();
                    const rows = Array.isArray(raw)
                        ? raw
                        : (raw?.entries ??
                            raw?.plugins ??
                            raw?.items ??
                            []);
                    for (const item of rows) {
                        if (!item || typeof item !== 'object')
                            continue;
                        const rec = item;
                        if (rec.builtin)
                            continue;
                        addPlugin(rec.id ?? rec.packageName ?? rec.name, rec.displayName ?? rec.name ?? rec.id, rec.enabled !== false);
                    }
                }
                catch {
                    // 忽略单个服务读取失败，继续其他发现源
                }
            }
            // 2. 从 connection.fetchRoutes 发现第三方插件注册的 /api/<namespace>/* 路由（如 weknora）
            if (connectionRef?.fetchRoutes) {
                const reserved = new Set(['dsh-multi-tenancy', 'remote.mux', 'health']);
                for (const path of connectionRef.fetchRoutes.keys()) {
                    if (!path.startsWith('/api/'))
                        continue;
                    const ns = path.slice('/api/'.length).split('/')[0] ?? '';
                    if (ns && !reserved.has(ns)) {
                        addPlugin(ns, ns, true);
                    }
                }
            }
            // 3. 从 Cordis root.registry 扫描已加载的第三方插件名
            try {
                const registry = rawCtx.root
                    ?.registry;
                if (registry && typeof registry[Symbol.iterator] === 'function') {
                    for (const [, runtime] of registry) {
                        const pName = runtime?.name;
                        if (typeof pName === 'string' && pName.includes('dsh-') && !pName.startsWith('@deepseek-ai/')) {
                            addPlugin(pName, pName, true);
                        }
                    }
                }
            }
            catch {
                // 忽略
            }
            // 4. 扫描 <dataRoot>/plugins 目录下的第三方插件包
            try {
                const pluginsDir = join(dataRoot, 'plugins');
                const dirs = await readdir(pluginsDir, { withFileTypes: true });
                for (const entry of dirs) {
                    if (!entry.isDirectory() || entry.name.startsWith('.'))
                        continue;
                    let displayName = entry.name;
                    try {
                        const pkg = JSON.parse(await readFile(join(pluginsDir, entry.name, 'package.json'), 'utf8'));
                        if (pkg.name)
                            displayName = pkg.name;
                    }
                    catch {
                        // 无 package.json 时直接使用目录名
                    }
                    addPlugin(entry.name, displayName, true);
                }
            }
            catch {
                // 目录不存在时忽略
            }
            return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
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
        connCtx.effect(() => guard.installOnConnection(connection), 'multi-tenancy: connection guard');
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
        webCtx.effect(() => webServer.register({
            kind: 'exact',
            path: '/login',
            handler: authHandlers.handleLoginPage,
        }), 'multi-tenancy: /login route');
        webCtx.effect(() => webServer.register({
            kind: 'prefix',
            path: AUTH_BASE_PATH,
            handler: authHandlers.handleAuthPrefix,
        }), 'multi-tenancy: auth routes');
        webCtx.effect(() => webServer.register({
            kind: 'prefix',
            path: ADMIN_API_BASE_PATH,
            handler: adminHandler,
        }), 'multi-tenancy: admin api routes');
        webCtx.on('webserver/index-inject', (table) => {
            if (Array.isArray(table)) {
                guard.appendIndexInjections(table, remoteAccessRef);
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
