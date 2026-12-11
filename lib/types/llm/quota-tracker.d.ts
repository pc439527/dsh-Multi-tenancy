import type { TenantStore } from '../store/tenant-store.ts';
import type { TenantUser } from '../store/types.ts';
export interface QuotaCheckResult {
    allowed: boolean;
    reason?: string;
}
export interface StreamChunkLike {
    type?: string;
    usage?: {
        inputTokens?: number;
        outputTokens?: number;
        promptTokens?: number;
        completionTokens?: number;
    };
    [k: string]: unknown;
}
export interface GenerateOptionsLike {
    provider?: string;
    model?: string;
    sessionId?: string;
    metadata?: {
        sessionId?: string;
        userId?: string;
    };
    [k: string]: unknown;
}
export declare function checkUserQuota(store: TenantStore, user: TenantUser, now?: Date): QuotaCheckResult;
/**
 * 创建 `llm/stream` waterfall 拦截器：
 * 1. 请求前校验归属用户的模型白名单和日/月配额；
 * 2. 流式响应结束后记录实际 inputTokens / outputTokens 消耗。
 */
export declare function createLlmQuotaInterceptor(store: TenantStore, getDesktopActiveUser?: () => TenantUser | undefined): (options: GenerateOptionsLike, next: () => AsyncIterable<StreamChunkLike>) => AsyncIterable<StreamChunkLike>;
