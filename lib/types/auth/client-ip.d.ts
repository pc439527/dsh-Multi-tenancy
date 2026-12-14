import type { IncomingMessage } from 'node:http';
/**
 * 解析客户端真实 IP：
 * - 当请求经由本机回环或内网反向代理（如 Nginx）转发时，优先读取 `X-Forwarded-For` 首跳或 `X-Real-IP`；
 * - 直连场景或未携带转发头时回退到 `req.socket.remoteAddress`；
 * - 自动规范化 `::ffff:` IPv4 映射前缀。
 */
export declare function resolveClientIp(req: IncomingMessage): string;
