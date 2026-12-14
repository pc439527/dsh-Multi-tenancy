import type { TenantStore } from '../store/tenant-store.ts'
import type { TenantUser } from '../store/types.ts'

export interface ModelCatalogGroup {
  id: string
  label?: string
  name?: string
  models: Array<{ id: string; label?: string; name?: string; [k: string]: unknown }>
  [k: string]: unknown
}

export interface ModelSelectionValue {
  provider: string
  model: string
  [k: string]: unknown
}

export interface ModelCatalogValue {
  groups: ModelCatalogGroup[]
  default?: ModelSelectionValue
  defaultModel?: ModelSelectionValue
  routableProviders?: string[]
  failures?: Array<{ id?: string; [k: string]: unknown }>
  [k: string]: unknown
}

export interface ModelControllerLike {
  ctx?: {
    invocation?: {
      peer?: { principal?: { kind?: string; userId?: string } }
    }
  }
  catalog?(): Promise<ModelCatalogValue>
  modelCatalog?(): Promise<ModelCatalogValue>
  selectModel?(request: { sessionId?: string; provider?: string; model?: string; [k: string]: unknown }): Promise<unknown>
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

function isProviderAllowedForUser(user: TenantUser, providerId: string | undefined): boolean {
  if (!providerId) return false
  if (user.role === 'admin' || user.allowedModels.length === 0) return true
  return user.allowedModels.some((entry) => {
    const trimmed = entry.trim()
    if (!trimmed) return false
    if (trimmed === '*' || trimmed === `${providerId}/*`) return true
    if (trimmed.startsWith(`${providerId}/`)) return true
    return !trimmed.includes('/')
  })
}

function pickFallbackDefaultModel(
  filteredGroups: ModelCatalogGroup[],
  user: TenantUser,
): ModelSelectionValue | undefined {
  if (user.defaultModel) {
    const pref = user.defaultModel.trim()
    for (const group of filteredGroups) {
      for (const m of group.models) {
        if (pref === `${group.id}/${m.id}` || pref === m.id) {
          return { provider: group.id, model: m.id }
        }
      }
    }
  }
  const firstGroup = filteredGroups[0]
  const firstModel = firstGroup?.models[0]
  if (firstGroup && firstModel) {
    return { provider: firstGroup.id, model: firstModel.id }
  }
  return undefined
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

  const next: ModelCatalogValue = {
    ...catalog,
    groups: filteredGroups,
  }

  if (Array.isArray(catalog.routableProviders)) {
    next.routableProviders = filteredGroups.map((g) => g.id)
  }

  if (Array.isArray(catalog.failures)) {
    next.failures = catalog.failures.filter((f) => isProviderAllowedForUser(user, f?.id))
  }

  const fallbackDefault = pickFallbackDefaultModel(filteredGroups, user)

  if (catalog.default !== undefined) {
    const cur = catalog.default
    const curAllowed = Boolean(
      cur?.model &&
        isModelAllowedForUser(user, cur.provider, cur.model) &&
        filteredGroups.some((g) => g.id === cur.provider && g.models.some((m) => m.id === cur.model)),
    )
    if (!curAllowed && fallbackDefault) {
      next.default = fallbackDefault
    }
  }

  if (catalog.defaultModel !== undefined) {
    const cur = catalog.defaultModel
    const curAllowed = Boolean(
      cur?.model &&
        isModelAllowedForUser(user, cur.provider, cur.model) &&
        filteredGroups.some((g) => g.id === cur.provider && g.models.some((m) => m.id === cur.model)),
    )
    if (!curAllowed && fallbackDefault) {
      next.defaultModel = fallbackDefault
    }
  }

  return next
}

/**
 * 包装 `ModelController.catalog`（DSH 0.3+）、`SessionController.modelCatalog`（旧版）与 `SessionController.selectModel`，
 * 仅向子用户展示管理员分配的模型白名单，并在切换模型时强校验。
 * 注意：内部调用（无 `ctx.invocation.peer` 且非 Desktop 单机活跃子用户）返回完整目录，供管理员控制台读取全部模型。
 */
export function installModelGovernanceHook(
  controller: ModelControllerLike,
  store: TenantStore,
  getDesktopActiveUser?: () => TenantUser | undefined,
): () => void {
  const origCatalog = typeof controller.catalog === 'function' ? controller.catalog : undefined
  const origModelCatalog = typeof controller.modelCatalog === 'function' ? controller.modelCatalog : undefined
  const origSelect = typeof controller.selectModel === 'function' ? controller.selectModel : undefined

  const resolveUser = (self: ModelControllerLike): TenantUser | undefined => {
    const principal = self?.ctx?.invocation?.peer?.principal
    if (principal && typeof principal.userId === 'string' && principal.userId) {
      return store.getUserById(principal.userId)
    }
    return getDesktopActiveUser?.()
  }

  if (origCatalog) {
    controller.catalog = async function wrappedCatalog(this: ModelControllerLike) {
      const catalog = await origCatalog.call(this ?? controller)
      const user = resolveUser(this)
      if (!user) return catalog
      return filterModelCatalogForUser(catalog, user)
    }
  }

  if (origModelCatalog) {
    controller.modelCatalog = async function wrappedModelCatalog(this: ModelControllerLike) {
      const catalog = await origModelCatalog.call(this ?? controller)
      const user = resolveUser(this)
      if (!user) return catalog
      return filterModelCatalogForUser(catalog, user)
    }
  }

  if (origSelect) {
    controller.selectModel = async function wrappedSelect(this: ModelControllerLike, request) {
      const user = resolveUser(this)
      if (user && request.model && !isModelAllowedForUser(user, request.provider, request.model)) {
        throw new Error(`当前账号未被授权使用模型 "${request.provider ? `${request.provider}/` : ''}${request.model}"`)
      }
      return origSelect.call(this ?? controller, request)
    }
  }

  return () => {
    if (origCatalog) controller.catalog = origCatalog
    if (origModelCatalog) controller.modelCatalog = origModelCatalog
    if (origSelect) controller.selectModel = origSelect
  }
}
