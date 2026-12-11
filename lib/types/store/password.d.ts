/**
 * 使用 Node 原生 scrypt 生成加盐密码哈希，格式：
 * `scrypt$N$r$p$<saltHex>$<hashHex>`
 */
export declare function hashPassword(plain: string): string;
/**
 * 常量时间校验明文密码与存储哈希是否匹配。
 */
export declare function verifyPassword(plain: string, stored: string): boolean;
