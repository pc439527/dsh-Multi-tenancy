import { SHELL_TOOL_NAMES } from "../store/types.js";
export function classifyTool(name) {
    const lower = name.toLowerCase();
    if (SHELL_TOOL_NAMES.has(lower) || lower.includes('bash') || lower.includes('pwsh') || lower.includes('terminal')) {
        return { category: 'shell', highRisk: true };
    }
    if (lower.startsWith('mcp_') || lower.startsWith('mcp:')) {
        return { category: 'mcp', highRisk: false };
    }
    if (lower.includes('file') || lower.includes('fs_') || lower.includes('str_replace') || lower.includes('read') || lower.includes('write')) {
        return { category: 'filesystem', highRisk: false };
    }
    if (lower.includes('web') || lower.includes('search') || lower.includes('fetch')) {
        return { category: 'web', highRisk: false };
    }
    if (lower.includes('weknora') || lower.includes('jumpserver') || lower.includes('bark') || lower.includes('feishu')) {
        return { category: 'plugin', highRisk: false };
    }
    return { category: 'core', highRisk: false };
}
export function collectToolCatalog(tools) {
    if (!tools?.schemas)
        return [];
    try {
        return tools.schemas().map((schema) => {
            const { category, highRisk } = classifyTool(schema.name);
            return {
                name: schema.name,
                description: schema.description ?? '',
                category,
                highRisk,
            };
        });
    }
    catch {
        return [];
    }
}
