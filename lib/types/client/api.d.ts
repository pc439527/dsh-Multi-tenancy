export interface ClientTenantUser {
    id: string;
    username: string;
    displayName: string;
    role: 'admin' | 'user';
    disabled: boolean;
    tokenVersion: number;
    allowedModels: string[];
    defaultModel?: string;
    allowedPlugins: string[];
    allowedKnowledgeBases?: string[];
    weknoraAllowWrite?: boolean;
    allowedTools: string[];
    deniedTools: string[];
    allowShell: boolean;
    workspaceId?: string;
    workspaceDir?: string;
    expiresAt?: number;
    quota: {
        dailyRequests: number;
        dailyTokens: number;
        monthlyTokens: number;
    };
    sessionCount?: number;
    usage?: {
        daily: {
            requests: number;
            inputTokens: number;
            outputTokens: number;
            totalTokens: number;
        };
        monthlyTokens: number;
        trend?: Array<{
            date: string;
            requests: number;
            totalTokens: number;
        }>;
    };
}
export interface ClientAuditLogEntry {
    id: string;
    timestamp: number;
    action: string;
    actorUsername: string;
    targetUsername?: string;
    detail?: string;
    ip?: string;
    ok: boolean;
}
export type LoginPageTheme = 'obsidian' | 'minimal-light' | 'auto';
export interface LoginPageConfig {
    brandName: string;
    title: string;
    subtitle: string;
    heroKicker: string;
    heroTitle: string;
    heroDesc: string;
    backgroundImageUrl: string;
    submitLabel: string;
    footerHint: string;
    logoUrl: string;
    theme: LoginPageTheme;
    customCss: string;
}
export interface AdminOverviewPayload {
    config: {
        enabled: boolean;
        allowLaunchTokenBypass: boolean;
        cookieMaxAgeDays: number;
        allowAdminViewAllSessions: boolean;
        tenantWorkspaceRoot: string;
    };
    loginPage: LoginPageConfig;
    usageTrend?: Array<{
        date: string;
        requests: number;
        totalTokens: number;
    }>;
    auditLogs?: ClientAuditLogEntry[];
    users: ClientTenantUser[];
    tools: Array<{
        name: string;
        description: string;
        category: string;
        highRisk: boolean;
    }>;
    models: Array<{
        id: string;
        provider: string;
        model: string;
        label: string;
    }>;
    plugins: Array<{
        id: string;
        name: string;
        enabled: boolean;
    }>;
    weknoraAvailable?: boolean;
    knowledgeBases?: Array<{
        id: string;
        name: string;
        description?: string;
        type?: string;
        knowledgeCount?: number;
    }>;
}
export interface AuthStatusPayload {
    enabled: boolean;
    needsBootstrap: boolean;
    authenticated: boolean;
    user: ClientTenantUser | null;
    mode?: 'web' | 'desktop';
    desktopUnsupported?: boolean;
    reason?: string;
}
export type FeedbackCategory = 'bug' | 'feature' | 'permission' | 'other';
export type FeedbackStatus = 'open' | 'replied' | 'closed';
export interface ClientFeedbackImage {
    id: string;
    filename: string;
    mimeType: string;
    size: number;
    url: string;
}
export interface ClientFeedbackItem {
    id: string;
    userId: string;
    username: string;
    displayName: string;
    category: FeedbackCategory;
    title: string;
    content: string;
    images: ClientFeedbackImage[];
    status: FeedbackStatus;
    adminReply?: string;
    adminReplyBy?: string;
    adminReplyAt?: number;
    closedBy?: string;
    closedAt?: number;
    createdAt: number;
    updatedAt: number;
}
export declare const AUTH_CHANGED_EVENT = "dsh-multi-tenancy:auth-changed";
export declare function isDesktopClientOrigin(): boolean;
export declare function isDesktopTransport(): boolean;
export declare function notifyAuthChanged(): void;
export declare function readInjectedUser(): ClientTenantUser | null;
export declare function fetchAuthStatus(): Promise<AuthStatusPayload>;
export declare function bootstrapAdmin(input: {
    username: string;
    password: string;
    displayName?: string;
}): Promise<ClientTenantUser>;
export declare function loginWithPassword(username: string, password: string): Promise<ClientTenantUser>;
export declare function fetchCurrentUser(): Promise<ClientTenantUser | null>;
export declare function logoutCurrentUser(): Promise<void>;
export declare function changeMyPassword(currentPassword: string, newPassword: string): Promise<void>;
export declare function fetchAdminOverview(): Promise<AdminOverviewPayload>;
export declare function setMultiTenancyEnabled(enabled: boolean): Promise<{
    enabled: boolean;
}>;
export declare function saveLoginPageConfig(patch: Partial<LoginPageConfig>): Promise<LoginPageConfig>;
export declare function createTenantUser(input: {
    username: string;
    password: string;
    displayName?: string;
    role: 'admin' | 'user';
    allowShell: boolean;
    allowedModels: string[];
    allowedPlugins: string[];
    allowedKnowledgeBases?: string[];
    weknoraAllowWrite?: boolean;
    allowedTools: string[];
    deniedTools: string[];
    expiresAt?: number | null;
    quota: {
        dailyRequests: number;
        dailyTokens: number;
        monthlyTokens: number;
    };
}): Promise<ClientTenantUser>;
export declare function updateTenantUser(userId: string, patch: Partial<{
    displayName: string;
    role: 'admin' | 'user';
    disabled: boolean;
    password: string;
    allowShell: boolean;
    allowedModels: string[];
    allowedPlugins: string[];
    allowedKnowledgeBases: string[];
    weknoraAllowWrite: boolean;
    allowedTools: string[];
    deniedTools: string[];
    expiresAt?: number | null;
    quota: {
        dailyRequests: number;
        dailyTokens: number;
        monthlyTokens: number;
    };
}>): Promise<ClientTenantUser>;
export declare function revokeTenantUser(userId: string): Promise<void>;
export declare function deleteTenantUser(userId: string): Promise<void>;
export declare function fetchFeedbackList(): Promise<{
    items: ClientFeedbackItem[];
    openCount: number;
}>;
export declare function submitFeedback(input: {
    category: FeedbackCategory;
    title: string;
    content: string;
    images: Array<{
        dataUrl: string;
    }>;
}): Promise<ClientFeedbackItem>;
export declare function replyFeedback(id: string, reply: string): Promise<ClientFeedbackItem>;
export declare function updateFeedbackStatus(id: string, status: FeedbackStatus): Promise<ClientFeedbackItem>;
