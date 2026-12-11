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
