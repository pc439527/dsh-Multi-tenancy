export declare const TENANT_COOKIE_NAME = "dsh-mt-session";
export interface SessionTokenPayload {
    v: 1;
    uid: string;
    tv: number;
    iat: number;
    exp: number;
}
export declare function encodeSessionCookie(userId: string, tokenVersion: number, secret: Buffer, maxAgeDays: number, now?: number): {
    value: string;
    expiresAt: number;
    maxAgeSeconds: number;
};
export declare function decodeSessionCookie(rawValue: string, secret: Buffer, now?: number): SessionTokenPayload | undefined;
export declare function extractCookie(cookieHeader: string | undefined, name?: string): string | undefined;
export declare function formatSetCookie(value: string, expiresAt: number, maxAgeSeconds: number, secure: boolean): string;
export declare function formatClearCookie(secure: boolean): string;
