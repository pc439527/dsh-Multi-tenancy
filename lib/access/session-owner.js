function extractTenantPrincipal(controller) {
    const principal = controller.ctx?.invocation?.peer?.principal;
    if (!principal || typeof principal.userId !== 'string' || !principal.userId)
        return undefined;
    if (principal.kind === 'tenant-user') {
        return {
            kind: 'tenant-user',
            userId: principal.userId,
            username: principal.username ?? '',
            role: principal.role ?? 'user',
        };
    }
    if (principal.kind === 'owner' && principal.userId) {
        return {
            kind: 'tenant-user',
            userId: principal.userId,
            username: principal.username ?? 'admin',
            role: 'admin',
        };
    }
    return undefined;
}
/**
 * 包装 `SessionController.create` 与 `SessionController.fork`：
 * 1. 对普通子用户强制将新建会话绑定到其专属工作区目录；
 * 2. 创建或 Fork 成功后立即将 `sessionId` 归属到当前 `principal.userId` 并刷新 `remoteAccess` 快照。
 */
export function installSessionOwnershipHook(controller, store, remoteAccess) {
    const origCreate = controller.create.bind(controller);
    const origFork = controller.fork.bind(controller);
    controller.create = async function wrappedCreate(request) {
        const principal = extractTenantPrincipal(this);
        let effectiveRequest = request;
        if (principal) {
            const user = store.getUserById(principal.userId);
            // 普通子用户强制落入专属工作区目录，防止跨目录创建会话
            if (user && user.role !== 'admin' && user.workspaceDir) {
                effectiveRequest = {
                    ...request,
                    ...(user.workspaceId ? { workspaceId: user.workspaceId } : {}),
                    cwd: user.workspaceDir,
                };
            }
        }
        const result = await origCreate(effectiveRequest);
        if (principal && result && typeof result.sessionId === 'string' && result.sessionId) {
            await store.bindSessionOwner(result.sessionId, principal.userId);
            remoteAccess?.invalidate(principal);
        }
        return result;
    };
    controller.fork = async function wrappedFork(request) {
        const principal = extractTenantPrincipal(this);
        const result = await origFork(request);
        if (principal && result && typeof result.sessionId === 'string' && result.sessionId) {
            await store.bindSessionOwner(result.sessionId, principal.userId);
            remoteAccess?.invalidate(principal);
        }
        return result;
    };
    return () => {
        controller.create = origCreate;
        controller.fork = origFork;
    };
}
