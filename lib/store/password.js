import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LEN = 64;
const SALT_LEN = 16;
/**
 * 使用 Node 原生 scrypt 生成加盐密码哈希，格式：
 * `scrypt$N$r$p$<saltHex>$<hashHex>`
 */
export function hashPassword(plain) {
    if (plain.length < 6) {
        throw new Error('密码长度不能少于 6 位');
    }
    const salt = randomBytes(SALT_LEN);
    const derived = scryptSync(plain, salt, KEY_LEN, {
        N: SCRYPT_N,
        r: SCRYPT_R,
        p: SCRYPT_P,
    });
    return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('hex')}$${derived.toString('hex')}`;
}
/**
 * 常量时间校验明文密码与存储哈希是否匹配。
 */
export function verifyPassword(plain, stored) {
    const parts = stored.split('$');
    if (parts.length !== 6 || parts[0] !== 'scrypt')
        return false;
    const [, nStr, rStr, pStr, saltHex, hashHex] = parts;
    const N = Number(nStr);
    const r = Number(rStr);
    const p = Number(pStr);
    if (!Number.isSafeInteger(N) || !Number.isSafeInteger(r) || !Number.isSafeInteger(p))
        return false;
    if (!saltHex || !hashHex)
        return false;
    try {
        const salt = Buffer.from(saltHex, 'hex');
        const expected = Buffer.from(hashHex, 'hex');
        if (salt.length === 0 || expected.length === 0)
            return false;
        const actual = scryptSync(plain, salt, expected.length, { N, r, p });
        return actual.length === expected.length && timingSafeEqual(actual, expected);
    }
    catch {
        return false;
    }
}
