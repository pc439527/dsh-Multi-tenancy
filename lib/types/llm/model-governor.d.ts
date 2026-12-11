import type { TenantStore } from '../store/tenant-store.ts';
import type { TenantUser } from '../store/types.ts';
export interface ModelCatalogGroup {
    id: string;
    label?: string;
    models: Array<{
        id: string;
        label?: string;
        [k: string]: unknown;
    }>;
    [k: string]: unknown;
}
export interface ModelCatalogValue {
    groups: ModelCatalogGroup[];
    defaultModel?: {
        provider: string;
        model: string;
        [k: string]: unknown;
    };
    [k: string]: unknown;
}
export interface ModelControllerLike {
    ctx?: {
        invocation?: {
            peer?: {
                principal?: {
                    kind?: string;
                    userId?: string;
                };
            };
        };
    };
    modelCatalog(): Promise<ModelCatalogValue>;
    selectModel(request: {
        sessionId?: string;
        provider?: string;
        model?: string;
        [k: string]: unknown;
    }): Promise<unknown>;
}
/**
 * 判断用户是否允许使用 `provider/model`。
 * `user.allowedModels` 为空数组时表示允许全部已配置模型；
 * 支持完整匹配 `provider/model` 或裸模型 ID 匹配 `model`。
 */
export declare function isModelAllowedForUser(user: TenantUser, provider: string | undefined, model: string): boolean;
export declare function filterModelCatalogForUser(catalog: ModelCatalogValue, user: TenantUser): ModelCatalogValue;
/**
 * 包装 `SessionController.modelCatalog` 与 `SessionController.selectModel`，
 * 仅向子用户展示管理员分配的模型白名单，并在切换模型时强校验。
 */
export declare function installModelGovernanceHook(controller: ModelControllerLike, store: TenantStore, getDesktopActiveUser?: () => TenantUser | undefined): () => void;
