import { type AuditAction, type AuditLogEntry, type LoginPageConfig, type TenantRole, type TenantUser, type UsageBucket, type UsageTrendPoint, type UserQuota } from './types.ts';
export interface CreateUserInput {
    username: string;
    password: string;
    displayName?: string;
    role?: TenantRole;
    allowedModels?: string[];
    defaultModel?: string;
    allowedPlugins?: string[];
    allowedKnowledgeBases?: string[];
    weknoraAllowWrite?: boolean;
    allowedTools?: string[];
    deniedTools?: string[];
    allowShell?: boolean;
    workspaceId?: string;
    workspaceDir?: string;
    expiresAt?: number | null;
    quota?: Partial<UserQuota>;
}
export interface UpdateUserInput {
    displayName?: string;
    role?: TenantRole;
    disabled?: boolean;
    password?: string;
    allowedModels?: string[];
    defaultModel?: string;
    allowedPlugins?: string[];
    allowedKnowledgeBases?: string[];
    weknoraAllowWrite?: boolean;
    allowedTools?: string[];
    deniedTools?: string[];
    allowShell?: boolean;
    workspaceId?: string;
    workspaceDir?: string;
    expiresAt?: number | null;
    quota?: Partial<UserQuota>;
}
export declare class TenantStore {
    private readonly filePath;
    private data;
    private writeQueue;
    private loaded;
    constructor(filePath: string);
    load(): Promise<void>;
    get isLoaded(): boolean;
    getSigningSecret(): Buffer;
    getEnabledOverride(): boolean | undefined;
    setEnabledOverride(enabled: boolean): Promise<void>;
    getLoginPageConfig(): LoginPageConfig;
    setLoginPageConfig(patch: Partial<LoginPageConfig>): Promise<LoginPageConfig>;
    hasAnyAdmin(): boolean;
    hasAnyUser(): boolean;
    listUsers(): TenantUser[];
    getUserById(userId: string): TenantUser | undefined;
    getUserByUsername(username: string): TenantUser | undefined;
    authenticate(username: string, password: string): TenantUser | undefined;
    createUser(input: CreateUserInput): Promise<TenantUser>;
    updateUser(userId: string, patch: UpdateUserInput): Promise<TenantUser>;
    revokeUserSessions(userId: string): Promise<TenantUser>;
    deleteUser(userId: string): Promise<void>;
    getSessionOwner(sessionId: string): string | undefined;
    bindSessionOwner(sessionId: string, userId: string): Promise<void>;
    unbindSessionOwner(sessionId: string): Promise<void>;
    listSessionIdsForUser(userId: string): string[];
    getWorkspaceOwner(workspaceId: string): string | undefined;
    bindWorkspaceOwner(workspaceId: string, userId: string): Promise<void>;
    listWorkspaceIdsForUser(userId: string): string[];
    getUsageSummary(userId: string, now?: Date): {
        daily: UsageBucket;
        monthlyTokens: number;
    };
    recordUsage(userId: string, inputTokens: number, outputTokens: number, now?: Date): Promise<void>;
    getUsageTrend(days?: number, userId?: string, now?: Date): UsageTrendPoint[];
    listAuditLogs(limit?: number): AuditLogEntry[];
    appendAuditLog(entry: {
        action: AuditAction;
        actorUsername: string;
        targetUsername?: string;
        detail?: string;
        ip?: string;
        ok: boolean;
    }): Promise<AuditLogEntry>;
    /** 确保从插件配置中初始化首个管理员（幂等，仅在尚无任何管理员时触发） */
    ensureBootstrapAdmin(username: string, password: string): Promise<TenantUser | undefined>;
    private persist;
}
