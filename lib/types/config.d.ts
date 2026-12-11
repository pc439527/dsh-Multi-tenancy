import z from '@deepseek-ai/schemastery';
export interface MultiTenancyConfig {
    enabled: boolean;
    allowLaunchTokenBypass: boolean;
    cookieMaxAgeDays: number;
    allowAdminViewAllSessions: boolean;
    initialAdminUsername: string;
    initialAdminPassword: string;
    tenantWorkspaceRoot: string;
}
export declare const Config: z<Schemastery.ObjectS<NoInfer<{
    enabled: z<boolean, boolean, "defined">;
    allowLaunchTokenBypass: z<boolean, boolean, "defined">;
    cookieMaxAgeDays: z<number, number, "defined">;
    allowAdminViewAllSessions: z<boolean, boolean, "defined">;
    initialAdminUsername: z<string, string, "defined">;
    initialAdminPassword: z<string, string, "defined">;
    tenantWorkspaceRoot: z<string, string, "defined">;
}>>, Schemastery.ObjectT<NoInfer<{
    enabled: z<boolean, boolean, "defined">;
    allowLaunchTokenBypass: z<boolean, boolean, "defined">;
    cookieMaxAgeDays: z<number, number, "defined">;
    allowAdminViewAllSessions: z<boolean, boolean, "defined">;
    initialAdminUsername: z<string, string, "defined">;
    initialAdminPassword: z<string, string, "defined">;
    tenantWorkspaceRoot: z<string, string, "defined">;
}>>, "plain">;
export declare function resolveConfig(raw?: Partial<MultiTenancyConfig>): MultiTenancyConfig;
