import type { TenantStore } from '../store/tenant-store.ts';
import { type TenantUser } from '../store/types.ts';
import type { ToolsServiceLike } from './catalog.ts';
/**
 * 判断指定用户是否有权调用某个工具。
 */
export declare function isToolAllowedForUser(user: TenantUser, toolName: string): {
    allowed: boolean;
    reason?: string;
};
/**
 * 计算对某用户在给定工具集合中应隐藏（deny）的工具列表，供 `agent.ctx.tools.restrict({ deny })` 使用。
 */
export declare function computeDeniedToolsForUser(user: TenantUser, allToolNames: readonly string[]): string[];
/**
 * 在全局 `ctx.tools` 上注册单调守卫（guard）：
 * 无论通过模型直接调用、子代理还是 PTC 嵌套执行，只要该会话归属用户无权使用该工具，一律强制拒绝。
 */
export declare function installGlobalToolGuard(tools: ToolsServiceLike, store: TenantStore, getDesktopActiveUser?: () => TenantUser | undefined): () => void;
