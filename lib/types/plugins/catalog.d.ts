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
export interface ToolDefinitionLike {
    name: string;
    description?: string;
}
export interface ToolsServiceLike {
    /** 0.2.2-rc.1 及更早版本使用 schemas() */
    schemas?(scope?: unknown): Array<{
        name: string;
        description?: string;
    }>;
    /** 0.2.3-alpha.2+ 改为 getAll()（工具注册表根） */
    getAll?(scope?: unknown): readonly ToolDefinitionLike[];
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
