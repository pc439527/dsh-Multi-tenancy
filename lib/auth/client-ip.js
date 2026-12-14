function normalizeIp(raw) {
    if (!raw)
        return '';
    let ip = raw.trim();
    if (!ip)
        return '';
    // 去掉 IPv6 括号，如 [::1]:8080
    if (ip.startsWith('[')) {
        const end = ip.indexOf(']');
        if (end > 1)
            ip = ip.slice(1, end);
    }
    else if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(ip)) {
        // 去掉 IPv4:port
        ip = ip.slice(0, ip.lastIndexOf(':'));
    }
    if (ip.toLowerCase().startsWith('::ffff:')) {
        ip = ip.slice(7);
    }
    // 防止异常超长或包含非法字符的伪造头
    if (ip.length > 64 || !/^[0-9a-fA-F:.]+$/.test(ip)) {
        return '';
    }
    return ip;
}
function isLoopbackOrPrivateProxy(ip) {
    if (!ip)
        return false;
    if (ip === '127.0.0.1' || ip === '::1')
        return true;
    if (ip.startsWith('10.') || ip.startsWith('192.168.'))
        return true;
    if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip))
        return true;
    if (ip.toLowerCase().startsWith('fc') || ip.toLowerCase().startsWith('fd'))
        return true;
    return false;
}
function readHeaderString(req, name) {
    const val = req.headers?.[name];
    if (typeof val === 'string')
        return val;
    if (Array.isArray(val) && val.length > 0)
        return val[0] ?? '';
    return '';
}
/**
 * 解析客户端真实 IP：
 * - 当请求经由本机回环或内网反向代理（如 Nginx）转发时，优先读取 `X-Forwarded-For` 首跳或 `X-Real-IP`；
 * - 直连场景或未携带转发头时回退到 `req.socket.remoteAddress`；
 * - 自动规范化 `::ffff:` IPv4 映射前缀。
 */
export function resolveClientIp(req) {
    const socketIp = normalizeIp(req.socket?.remoteAddress);
    if (isLoopbackOrPrivateProxy(socketIp)) {
        const xff = readHeaderString(req, 'x-forwarded-for');
        if (xff) {
            for (const part of xff.split(',')) {
                const candidate = normalizeIp(part);
                if (candidate)
                    return candidate;
            }
        }
        const xRealIp = normalizeIp(readHeaderString(req, 'x-real-ip'));
        if (xRealIp)
            return xRealIp;
    }
    return socketIp || 'unknown';
}
