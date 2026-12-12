export interface ToolCatalogItem {
    name: string;
    description: string;
    category: 'shell' | 'filesystem' | 'web' | 'mcp' | 'plugin' | 'core';
    highRisk: boolean;
}
export interface PluginCatalogItem {
    id: string;
    name: string;
    enabled: boolean;
}
export interface PluginManagerServiceLike {
    listBundles?: () => Promise<unknown> | unknown;
    listPlugins?: () => Promise<unknown> | unknown;
    list?: () => Promise<unknown> | unknown;
    snapshot?: () => unknown;
}
export interface PluginDiscoveryOptions {
    services?: Array<PluginManagerServiceLike | undefined>;
    fetchRoutes?: ReadonlyMap<string, unknown>;
    registry?: Iterable<[unknown, {
        name?: string;
    }]>;
    pluginDirs?: string[];
}
/**
 * 发现当前 DSH 实例已安装的第三方插件（同时兼容 DSH 0.3 的 `listBundles`/`listPlugins` 与 DSH 0.2 的 `list`/`snapshot`）。
 */
export declare function discoverInstalledPlugins(options: PluginDiscoveryOptions): Promise<PluginCatalogItem[]>;
export interface ToolsServiceLike {
    schemas?(scope?: unknown): Array<{
        name: string;
        description?: string;
    }>;
    guard?(fn: (exec: {
        name: string;
        agent?: {
            sessionId?: string;
        };
    }) => string | undefined): () => void;
    restrict?(filter: {
        allow?: string[];
        deny?: string[];
    }): () => void;
}
export declare function classifyTool(name: string): {
    category: ToolCatalogItem['category'];
    highRisk: boolean;
};
export declare function collectToolCatalog(tools?: ToolsServiceLike): ToolCatalogItem[];
