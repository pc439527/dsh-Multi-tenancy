import { createHmac, timingSafeEqual } from 'node:crypto';
export const TENANT_COOKIE_NAME = 'dsh-mt-session';
const DAY_MS = 24 * 60 * 60 * 1000;
function signBody(secret, body) {
    return createHmac('sha256', secret).update(body).digest();
}
export function encodeSessionCookie(userId, tokenVersion, secret, maxAgeDays, now = Date.now()) {
    const maxAgeMs = Math.max(1, maxAgeDays) * DAY_MS;
    const expiresAt = now + maxAgeMs;
    const payload = {
        v: 1,
        uid: userId,
        tv: tokenVersion,
        iat: now,
        exp: expiresAt,
    };
    const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = signBody(secret, body).toString('base64url');
    return {
        value: `v1.${body}.${sig}`,
        expiresAt,
        maxAgeSeconds: Math.floor(maxAgeMs / 1000),
    };
}
export function decodeSessionCookie(rawValue, secret, now = Date.now()) {
    const parts = rawValue.split('.');
    if (parts.length !== 3 || parts[0] !== 'v1')
        return undefined;
    const [, body, sigB64] = parts;
    if (!body || !sigB64)
        return undefined;
    try {
        const actualSig = Buffer.from(sigB64, 'base64url');
        const expectedSig = signBody(secret, body);
        if (actualSig.length !== expectedSig.length || !timingSafeEqual(actualSig, expectedSig)) {
            return undefined;
        }
        const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
        if (parsed.v !== 1 ||
            typeof parsed.uid !== 'string' ||
            parsed.uid.length === 0 ||
            typeof parsed.tv !== 'number' ||
            !Number.isSafeInteger(parsed.tv) ||
            typeof parsed.iat !== 'number' ||
            typeof parsed.exp !== 'number') {
            return undefined;
        }
        if (parsed.iat > now + 60_000 || parsed.exp <= now || parsed.exp <= parsed.iat) {
            return undefined;
        }
        return parsed;
    }
    catch {
        return undefined;
    }
}
export function extractCookie(cookieHeader, name = TENANT_COOKIE_NAME) {
    if (!cookieHeader)
        return undefined;
    for (const segment of cookieHeader.split(';')) {
        const idx = segment.indexOf('=');
        if (idx === -1)
            continue;
        if (segment.slice(0, idx).trim() === name) {
            return segment.slice(idx + 1).trim();
        }
    }
    return undefined;
}
export function formatSetCookie(value, expiresAt, maxAgeSeconds, secure) {
    const base = `${TENANT_COOKIE_NAME}=${value}; Path=/; Max-Age=${maxAgeSeconds}; Expires=${new Date(expiresAt).toUTCString()}; HttpOnly; SameSite=Strict`;
    return secure ? `${base}; Secure` : base;
}
export function formatClearCookie(secure) {
    const base = `${TENANT_COOKIE_NAME}=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Strict`;
    return secure ? `${base}; Secure` : base;
}
