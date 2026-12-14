export interface RuntimeEnvDetectionInput {
  argv?: readonly string[]
  cwd?: string
  env?: Record<string, string | undefined>
  baseDir?: string
  homePaths?: { home?: string; profile?: string; profileDir?: string; [key: string]: unknown }
  registeredPluginNames?: readonly string[]
  hasDesktopService?: boolean
}

export interface RuntimeHostDetectionResult {
  isDesktop: boolean
  reason: string
}

function normalizePath(value: string | undefined): string {
  if (!value) return ''
  return value.replaceAll('\\', '/').replace(/\/+$/, '').toLowerCase()
}

function isProfilePath(value: string | undefined, profileName: 'desktop' | 'web'): boolean {
  const norm = normalizePath(value)
  if (!norm) return false
  return norm.endsWith(`/profiles/${profileName}`)
}

function isCliWebCommand(argv: readonly string[]): boolean {
  let sawCliEntry = false
  for (const rawArg of argv) {
    const arg = normalizePath(rawArg)
    if (!arg) continue
    if (
      arg.endsWith('/dsh-desktop-host/lib/cli.js') ||
      arg.endsWith('/cli/bin/dsh') ||
      arg === 'dsh' ||
      arg.endsWith('/dsh')
    ) {
      sawCliEntry = true
      continue
    }
    if (sawCliEntry && !arg.startsWith('-')) {
      return arg === 'web'
    }
  }
  return false
}

/**
 * 检测当前插件是否运行在 DSH Desktop 单机宿主中。
 *
 * 注意：macOS 下 `dsh web` 也可能由 `DeepSeek Harness.app`（Electron 二进制）配合
 * `dsh-desktop-host/lib/cli.js web` 拉起，因此不能仅凭 `process.versions.electron` 判定，
 * 必须优先排除 `cli.js web` 与 `profiles/web`，再结合 `dsh-desktop-host` 入口、
 * `profiles/desktop` 路径及已加载插件列表综合判断。
 */
export function detectDesktopHost(input: RuntimeEnvDetectionInput): RuntimeHostDetectionResult {
  const env = input.env ?? {}
  const argv = input.argv ?? []

  if (env.DSH_MULTI_TENANCY_FORCE_WEB === '1') {
    return { isDesktop: false, reason: 'env:DSH_MULTI_TENANCY_FORCE_WEB' }
  }
  if (env.DSH_MULTI_TENANCY_DESKTOP_SLEEP === '1') {
    return { isDesktop: true, reason: 'env:DSH_MULTI_TENANCY_DESKTOP_SLEEP' }
  }

  // 1. 优先识别明确的 Web 服务端模式，避免将 `DeepSeek Harness ... cli.js web` 误判为 Desktop
  if (isCliWebCommand(argv)) {
    return { isDesktop: false, reason: 'argv:cli-web' }
  }
  if (env.DSH_PROFILE?.toLowerCase() === 'web' || String(input.homePaths?.profile ?? '').toLowerCase() === 'web') {
    return { isDesktop: false, reason: 'profile:web' }
  }
  if (
    isProfilePath(input.baseDir, 'web') ||
    isProfilePath(input.cwd, 'web') ||
    isProfilePath(typeof input.homePaths?.profileDir === 'string' ? input.homePaths.profileDir : undefined, 'web') ||
    argv.some((arg) => isProfilePath(arg, 'web'))
  ) {
    return { isDesktop: false, reason: 'path:profiles/web' }
  }

  // 2. 检测明确的 Desktop 宿主信号
  if (
    env.DSH_PROFILE?.toLowerCase() === 'desktop' ||
    String(input.homePaths?.profile ?? '').toLowerCase() === 'desktop'
  ) {
    return { isDesktop: true, reason: 'profile:desktop' }
  }
  if (
    argv.some((rawArg) => {
      const arg = normalizePath(rawArg)
      return (
        arg.includes('/dsh-desktop-host/') &&
        !arg.endsWith('/cli.js')
      )
    })
  ) {
    return { isDesktop: true, reason: 'argv:dsh-desktop-host' }
  }
  if (
    isProfilePath(input.baseDir, 'desktop') ||
    isProfilePath(input.cwd, 'desktop') ||
    isProfilePath(typeof input.homePaths?.profileDir === 'string' ? input.homePaths.profileDir : undefined, 'desktop') ||
    argv.some((arg) => isProfilePath(arg, 'desktop'))
  ) {
    return { isDesktop: true, reason: 'path:profiles/desktop' }
  }
  if (
    (input.registeredPluginNames ?? []).some((name) => {
      const norm = name.trim().toLowerCase()
      return norm.includes('dsh-desktop-host') || norm === 'desktop-host'
    })
  ) {
    return { isDesktop: true, reason: 'registry:dsh-desktop-host' }
  }
  if (input.hasDesktopService) {
    return { isDesktop: true, reason: 'service:desktop' }
  }

  return { isDesktop: false, reason: 'default:web' }
}
