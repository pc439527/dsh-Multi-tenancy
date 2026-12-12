import type { TenantStore } from '../store/tenant-store.ts'
import type { TenantUser } from '../store/types.ts'

export interface ModelCatalogGroup {
  id: string
  label?: string
  models: Array<{ id: string; label?: string; [k: string]: unknown }>
  [k: string]: unknown
}

export interface ModelCatalogValue {
  groups: ModelCatalogGroup[]
  defaultModel?: { provider: string; model: string; [k: string]: unknown }
  [k: string]: unknown
}

export interface ModelControllerLike {
  ctx?: {
    invocation?: {
      peer?: { principal?: { kind?: string; userId?: string } }
    }
  }
  modelCatalog(): Promise<ModelCatalogValue>
  selectModel(request: { sessionId?: string; provider?: string; model?: string; [k: string]: unknown }): Promise<unknown>
}

/**
 * 判断用户是否允许使用 `provider/model`。
 * `user.allowedModels` 为空数组时表示允许全部已配置模型；
 * 支持完整匹配 `provider/model` 或裸模型 ID 匹配 `model`。
 */
export function isModelAllowedForUser(user: TenantUser, provider: string | undefined, model: string): boolean {
  if (user.disabled) return false
  if (user.role === 'admin' || user.allowedModels.length === 0) return true
  const fullId = provider ? `${provider}/${model}` : model
  return user.allowedModels.some((entry) => {
    const trimmed = entry.trim()
    if (!trimmed) return false
    if (trimmed === '*' || trimmed === fullId || trimmed === model) return true
    if (provider && trimmed === `${provider}/*`) return true
    return false
  })
}

export function filterModelCatalogForUser(catalog: ModelCatalogValue, user: TenantUser): ModelCatalogValue {
  if (user.role === 'admin' || user.allowedModels.length === 0) {
    return catalog
  }
  const filteredGroups = catalog.groups
    .map((group) => ({
      ...group,
      models: group.models.filter((m) => isModelAllowedForUser(user, group.id, m.id)),
    }))
    .filter((group) => group.models.length > 0)

  return {
    ...catalog,
    groups: filteredGroups,
  }
}

/**
 * 包装 `SessionController.modelCatalog` 与 `SessionController.selectModel`，
 * 仅向子用户展示管理员分配的模型白名单，并在切换模型时强校验。
 */
export function installModelGovernanceHook(
  controller: ModelControllerLike,
  store: TenantStore,
  getDesktopActiveUser?: () => TenantUser | undefined,
): () => void {
  const origCatalog = typeof controller.modelCatalog === 'function' ? controller.modelCatalog.bind(controller) : undefined
  const origSelect = typeof controller.selectModel === 'function' ? controller.selectModel.bind(controller) : undefined

  const resolveUser = (self: ModelControllerLike): TenantUser | undefined => {
    const userId = self.ctx?.invocation?.peer?.principal?.userId
    if (userId) return store.getUserById(userId)
    return getDesktopActiveUser?.()
  }

  if (origCatalog) {
    controller.modelCatalog = async function wrappedCatalog() {
      const catalog = await origCatalog()
      const user = resolveUser(this as ModelControllerLike)
      if (!user) return catalog
      return filterModelCatalogForUser(catalog, user)
    }
  }

  if (origSelect) {
    controller.selectModel = async function wrappedSelect(request) {
      const user = resolveUser(this as ModelControllerLike)
      if (user && request.model && !isModelAllowedForUser(user, request.provider, request.model)) {
        throw new Error(`当前账号未被授权使用模型 "${request.provider ? `${request.provider}/` : ''}${request.model}"`)
      }
      return origSelect(request)
    }
  }

  return () => {
    if (origCatalog) controller.modelCatalog = origCatalog
    if (origSelect) controller.selectModel = origSelect
  }
}
