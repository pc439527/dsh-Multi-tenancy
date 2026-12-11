/**
 * 判断用户是否允许使用 `provider/model`。
 * `user.allowedModels` 为空数组时表示允许全部已配置模型；
 * 支持完整匹配 `provider/model` 或裸模型 ID 匹配 `model`。
 */
export function isModelAllowedForUser(user, provider, model) {
    if (user.disabled)
        return false;
    if (user.role === 'admin' || user.allowedModels.length === 0)
        return true;
    const fullId = provider ? `${provider}/${model}` : model;
    return user.allowedModels.some((entry) => {
        const trimmed = entry.trim();
        if (!trimmed)
            return false;
        if (trimmed === '*' || trimmed === fullId || trimmed === model)
            return true;
        if (provider && trimmed === `${provider}/*`)
            return true;
        return false;
    });
}
export function filterModelCatalogForUser(catalog, user) {
    if (user.role === 'admin' || user.allowedModels.length === 0) {
        return catalog;
    }
    const filteredGroups = catalog.groups
        .map((group) => ({
        ...group,
        models: group.models.filter((m) => isModelAllowedForUser(user, group.id, m.id)),
    }))
        .filter((group) => group.models.length > 0);
    return {
        ...catalog,
        groups: filteredGroups,
    };
}
/**
 * 包装 `SessionController.modelCatalog` 与 `SessionController.selectModel`，
 * 仅向子用户展示管理员分配的模型白名单，并在切换模型时强校验。
 */
export function installModelGovernanceHook(controller, store) {
    const origCatalog = controller.modelCatalog.bind(controller);
    const origSelect = controller.selectModel.bind(controller);
    controller.modelCatalog = async function wrappedCatalog() {
        const catalog = await origCatalog();
        const userId = this.ctx?.invocation?.peer?.principal?.userId;
        if (!userId)
            return catalog;
        const user = store.getUserById(userId);
        if (!user)
            return catalog;
        return filterModelCatalogForUser(catalog, user);
    };
    controller.selectModel = async function wrappedSelect(request) {
        const userId = this.ctx?.invocation?.peer?.principal?.userId;
        if (userId && request.model) {
            const user = store.getUserById(userId);
            if (user && !isModelAllowedForUser(user, request.provider, request.model)) {
                throw new Error(`当前账号未被授权使用模型 "${request.provider ? `${request.provider}/` : ''}${request.model}"`);
            }
        }
        return origSelect(request);
    };
    return () => {
        controller.modelCatalog = origCatalog;
        controller.selectModel = origSelect;
    };
}
