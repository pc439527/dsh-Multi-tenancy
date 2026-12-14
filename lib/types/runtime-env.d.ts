export interface RuntimeEnvDetectionInput {
    argv?: readonly string[];
    cwd?: string;
    env?: Record<string, string | undefined>;
    baseDir?: string;
    homePaths?: {
        home?: string;
        profile?: string;
        profileDir?: string;
        [key: string]: unknown;
    };
    registeredPluginNames?: readonly string[];
    hasDesktopService?: boolean;
}
export interface RuntimeHostDetectionResult {
    isDesktop: boolean;
    reason: string;
}
/**
 * 检测当前插件是否运行在 DSH Desktop 单机宿主中。
 *
 * 注意：macOS 下 `dsh web` 也可能由 `DeepSeek Harness.app`（Electron 二进制）配合
 * `dsh-desktop-host/lib/cli.js web` 拉起，因此不能仅凭 `process.versions.electron` 判定，
 * 必须优先排除 `cli.js web` 与 `profiles/web`，再结合 `dsh-desktop-host` 入口、
 * `profiles/desktop` 路径及已加载插件列表综合判断。
 */
export declare function detectDesktopHost(input: RuntimeEnvDetectionInput): RuntimeHostDetectionResult;
