import type { TenantStore } from '../store/tenant-store.ts'
import type { TenantUser } from '../store/types.ts'
import { isModelAllowedForUser } from './model-governor.ts'

export interface QuotaCheckResult {
  allowed: boolean
  reason?: string
}

export interface StreamChunkLike {
  type?: string
  usage?: {
    inputTokens?: number
    outputTokens?: number
    promptTokens?: number
    completionTokens?: number
  }
  [k: string]: unknown
}

export interface GenerateOptionsLike {
  provider?: string
  model?: string
  sessionId?: string
  metadata?: { sessionId?: string; userId?: string }
  [k: string]: unknown
}

export function checkUserQuota(store: TenantStore, user: TenantUser, now = new Date()): QuotaCheckResult {
  if (user.disabled) {
    return { allowed: false, reason: '当前账号已被禁用' }
  }
  if (user.role === 'admin') {
    return { allowed: true }
  }
  const { daily, monthlyTokens } = store.getUsageSummary(user.id, now)
  if (user.quota.dailyRequests > 0 && daily.requests >= user.quota.dailyRequests) {
    return {
      allowed: false,
      reason: `今日请求次数已达配额上限（${daily.requests}/${user.quota.dailyRequests}），请联系管理员调整配额`,
    }
  }
  if (user.quota.dailyTokens > 0 && daily.totalTokens >= user.quota.dailyTokens) {
    return {
      allowed: false,
      reason: `今日 Token 用量已达配额上限（${daily.totalTokens}/${user.quota.dailyTokens}），请联系管理员调整配额`,
    }
  }
  if (user.quota.monthlyTokens > 0 && monthlyTokens >= user.quota.monthlyTokens) {
    return {
      allowed: false,
      reason: `本月 Token 用量已达配额上限（${monthlyTokens}/${user.quota.monthlyTokens}），请联系管理员调整配额`,
    }
  }
  return { allowed: true }
}

/**
 * 创建 `llm/stream` waterfall 拦截器：
 * 1. 请求前校验归属用户的模型白名单和日/月配额；
 * 2. 流式响应结束后记录实际 inputTokens / outputTokens 消耗。
 */
export function createLlmQuotaInterceptor(
  store: TenantStore,
  getDesktopActiveUser?: () => TenantUser | undefined,
) {
  return async function* llmStreamGuard(
    options: GenerateOptionsLike,
    next: () => AsyncIterable<StreamChunkLike>,
  ): AsyncIterable<StreamChunkLike> {
    const sessionId = options.sessionId ?? options.metadata?.sessionId
    const userId = options.metadata?.userId ?? (sessionId ? store.getSessionOwner(sessionId) : undefined)
    const user = (userId ? store.getUserById(userId) : undefined) ?? getDesktopActiveUser?.()

    if (user) {
      if (options.model && !isModelAllowedForUser(user, options.provider, options.model)) {
        throw new Error(
          `当前账号未被授权使用模型 "${options.provider ? `${options.provider}/` : ''}${options.model}"`,
        )
      }
      const quotaCheck = checkUserQuota(store, user)
      if (!quotaCheck.allowed) {
        throw new Error(quotaCheck.reason ?? '已超出 API 配额限制')
      }
    }

    let inputTokens = 0
    let outputTokens = 0

    for await (const chunk of next()) {
      if (chunk?.usage) {
        inputTokens = Math.max(inputTokens, chunk.usage.inputTokens ?? chunk.usage.promptTokens ?? 0)
        outputTokens = Math.max(outputTokens, chunk.usage.outputTokens ?? chunk.usage.completionTokens ?? 0)
      }
      yield chunk
    }

    if (user) {
      await store.recordUsage(user.id, inputTokens, outputTokens)
    }
  }
}
