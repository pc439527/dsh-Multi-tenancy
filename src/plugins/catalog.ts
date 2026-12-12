import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { SHELL_TOOL_NAMES } from '../store/types.ts'

export interface ToolCatalogItem {
  name: string
  description: string
  category: 'shell' | 'filesystem' | 'web' | 'mcp' | 'plugin' | 'core'
  highRisk: boolean
}

export interface PluginCatalogItem {
  id: string
  name: string
  enabled: boolean
}

export interface PluginManagerServiceLike {
  listBundles?: () => Promise<unknown> | unknown
  listPlugins?: () => Promise<unknown> | unknown
  list?: () => Promise<unknown> | unknown
  snapshot?: () => unknown
}

export interface PluginDiscoveryOptions {
  services?: Array<PluginManagerServiceLike | undefined>
  fetchRoutes?: ReadonlyMap<string, unknown>
  registry?: Iterable<[unknown, { name?: string }]>
  pluginDirs?: string[]
}

const IGNORED_PLUGIN_IDS = new Set(['dsh-multi-tenancy', 'multi-tenancy', 'cordis:include'])
const RESERVED_FETCH_NAMESPACES = new Set([
  'dsh-multi-tenancy',
  'remote.mux',
  'health',
  'plugins',
  'assets',
  'experimental-inspector',
])

function normalizeDiscoveryToken(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^@[^/]+\//, '')
    .replace(/^dsh-/, '')
}

function extractLocalizedTitle(title: unknown): string | undefined {
  if (typeof title === 'string') return title.trim() || undefined
  if (title && typeof title === 'object') {
    const rec = title as Record<string, unknown>
    for (const key of ['zh', 'zh-CN', 'en']) {
      const val = rec[key]
      if (typeof val === 'string' && val.trim()) return val.trim()
    }
    for (const val of Object.values(rec)) {
      if (typeof val === 'string' && val.trim()) return val.trim()
    }
  }
  return undefined
}

function extractItemArray(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw
  if (!raw || typeof raw !== 'object') return []
  const rec = raw as Record<string, unknown>
  for (const key of ['bundles', 'plugins', 'entries', 'items']) {
    if (Array.isArray(rec[key])) return rec[key] as unknown[]
  }
  return []
}

/**
 * 发现当前 DSH 实例已安装的第三方插件（同时兼容 DSH 0.3 的 `listBundles`/`listPlugins` 与 DSH 0.2 的 `list`/`snapshot`）。
 */
export async function discoverInstalledPlugins(options: PluginDiscoveryOptions): Promise<PluginCatalogItem[]> {
  const seen = new Map<string, PluginCatalogItem>()
  const seenTokens = new Set<string>()

  const addPlugin = (idRaw?: string, nameRaw?: string, enabled = true, dedupeByToken = false) => {
    const id = (idRaw ?? '').trim()
    if (!id || IGNORED_PLUGIN_IDS.has(id) || id.startsWith('@deepseek-ai/') || id.startsWith('cordis:')) return
    const norm = normalizeDiscoveryToken(id)
    if (norm === 'multi-tenancy') return
    if (seen.has(id)) return
    if (dedupeByToken && norm && seenTokens.has(norm)) return
    seen.set(id, { id, name: (nameRaw ?? id).trim() || id, enabled })
    if (norm) seenTokens.add(norm)
  }

  // 1. DSH 0.3 / 0.2 内置 pluginManager / pluginInventory 服务
  for (const svc of options.services ?? []) {
    if (!svc) continue
    const getters: Array<(() => Promise<unknown> | unknown) | undefined> = [
      svc.listBundles ? () => svc.listBundles!() : undefined,
      svc.listPlugins ? () => svc.listPlugins!() : undefined,
      svc.list ? () => svc.list!() : undefined,
      svc.snapshot ? () => svc.snapshot!() : undefined,
    ]
    for (const getter of getters) {
      if (!getter) continue
      try {
        const raw = await getter()
        for (const item of extractItemArray(raw)) {
          if (!item || typeof item !== 'object') continue
          const rec = item as {
            id?: string
            packageName?: string
            moduleName?: string
            name?: string
            displayName?: string
            enabled?: boolean
            builtin?: boolean
            official?: boolean
            installed?: boolean
            meta?: { title?: unknown }
          }
          if (rec.builtin === true || rec.official === true || rec.installed === false) continue
          const id = rec.id ?? rec.packageName ?? rec.moduleName ?? rec.name
          const title = extractLocalizedTitle(rec.meta?.title) ?? rec.displayName ?? rec.name ?? id
          addPlugin(id, title, rec.enabled !== false)
        }
      } catch {
        // 忽略单个发现源读取失败，继续尝试其他接口
      }
    }
  }

  // 2. 从 connection.fetchRoutes 发现第三方插件注册的 Fetch 路由（兼容 /api/<ns>/* 与 /<ns>/*）
  if (options.fetchRoutes) {
    for (const rawPath of options.fetchRoutes.keys()) {
      const clean = rawPath.replace(/^\/+/, '')
      if (!clean) continue
      const ns = clean.startsWith('api/')
        ? (clean.slice('api/'.length).split('/')[0] ?? '')
        : (clean.split('/')[0] ?? '')
      if (ns && !RESERVED_FETCH_NAMESPACES.has(ns)) {
        addPlugin(ns, ns, true, true)
      }
    }
  }

  // 3. 从 Cordis root.registry 扫描已加载的第三方插件名
  try {
    if (options.registry && typeof options.registry[Symbol.iterator] === 'function') {
      for (const [, runtime] of options.registry) {
        const pName = runtime?.name
        if (typeof pName === 'string' && pName.includes('dsh-') && !pName.startsWith('@deepseek-ai/')) {
          addPlugin(pName, pName, true, true)
        }
      }
    }
  } catch {
    // 忽略
  }

  // 4. 扫描插件目录兜底
  for (const pluginsDir of options.pluginDirs ?? []) {
    try {
      const dirs = await readdir(pluginsDir, { withFileTypes: true })
      for (const entry of dirs) {
        if (!entry.isDirectory() || entry.name.startsWith('.')) continue
        let id = entry.name
        let displayName = entry.name
        try {
          const pkg = JSON.parse(await readFile(join(pluginsDir, entry.name, 'package.json'), 'utf8')) as {
            name?: string
          }
          if (pkg.name) {
            id = pkg.name
            displayName = pkg.name
          }
        } catch {
          // 无 package.json 时直接使用目录名
        }
        addPlugin(id, displayName, true, true)
      }
    } catch {
      // 目录不存在时忽略
    }
  }

  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name))
}

export interface ToolDefinitionLike {
  name: string
  description?: string
}

export interface ToolsServiceLike {
  /** 0.2.2-rc.1 及更早版本使用 schemas() */
  schemas?(scope?: unknown): Array<{ name: string; description?: string }>
  /** 0.2.3-alpha.2+ 改为 getAll()（工具注册表根） */
  getAll?(scope?: unknown): readonly ToolDefinitionLike[]
  guard?(fn: (exec: { name: string; agent?: { sessionId?: string } }) => string | undefined): () => void
  restrict?(filter: { allow?: string[]; deny?: string[] }): () => void
}

export function classifyTool(name: string): { category: ToolCatalogItem['category']; highRisk: boolean } {
  const lower = name.toLowerCase()
  if (SHELL_TOOL_NAMES.has(lower) || lower.includes('bash') || lower.includes('pwsh') || lower.includes('terminal')) {
    return { category: 'shell', highRisk: true }
  }
  if (lower.startsWith('mcp_') || lower.startsWith('mcp:')) {
    return { category: 'mcp', highRisk: false }
  }
  if (lower.includes('file') || lower.includes('fs_') || lower.includes('str_replace') || lower.includes('read') || lower.includes('write')) {
    return { category: 'filesystem', highRisk: false }
  }
  if (lower.includes('web') || lower.includes('search') || lower.includes('fetch')) {
    return { category: 'web', highRisk: false }
  }
  if (lower.includes('weknora') || lower.includes('jumpserver') || lower.includes('bark') || lower.includes('feishu')) {
    return { category: 'plugin', highRisk: false }
  }
  return { category: 'core', highRisk: false }
}

export function collectToolCatalog(tools?: ToolsServiceLike): ToolCatalogItem[] {
  try {
    const defs =
      typeof tools?.getAll === 'function'
        ? tools.getAll()
        : typeof tools?.schemas === 'function'
          ? tools.schemas()
          : []
    return defs.map((def) => {
      const { category, highRisk } = classifyTool(def.name)
      return {
        name: def.name,
        description: def.description ?? '',
        category,
        highRisk,
      }
    })
  } catch {
    return []
  }
}
