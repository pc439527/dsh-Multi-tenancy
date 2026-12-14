import { readFile } from 'node:fs/promises';
import { sendJson } from "../auth/routes.js";
export const FEEDBACK_API_BASE_PATH = '/plugins/dsh-multi-tenancy/feedback';
const MAX_FEEDBACK_JSON_BODY = 28 * 1024 * 1024; // 允许最多 4 张 5MB 图片的 base64 提交
async function readFeedbackJsonBody(req) {
    const chunks = [];
    let total = 0;
    for await (const chunk of req) {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        total += buf.byteLength;
        if (total > MAX_FEEDBACK_JSON_BODY) {
            throw new Error('请求体过大，请减少图片数量或压缩后再提交');
        }
        chunks.push(buf);
    }
    const text = Buffer.concat(chunks).toString('utf8').trim();
    if (!text)
        return {};
    return JSON.parse(text);
}
export function createFeedbackApiHandler(deps) {
    return async (req, res) => {
        const actor = deps.authenticateRequest(req);
        if (!actor) {
            sendJson(res, 401, { ok: false, error: '未登录' });
            return;
        }
        const url = new URL(req.url ?? '/', 'http://dsh.internal');
        const subPath = url.pathname.slice(FEEDBACK_API_BASE_PATH.length);
        // GET /images/:feedbackId/:filename (鉴权读取反馈图片：仅提交人本人或管理员可访问)
        const imageMatch = /^\/images\/([^/]+)\/([^/]+)$/.exec(subPath);
        if (imageMatch && (req.method === 'GET' || req.method === 'HEAD')) {
            const feedbackId = decodeURIComponent(imageMatch[1]);
            const filename = decodeURIComponent(imageMatch[2]);
            const resolved = deps.feedbackStore.resolveImageFile(feedbackId, filename);
            if (!resolved) {
                sendJson(res, 404, { ok: false, error: '图片不存在' });
                return;
            }
            if (actor.role !== 'admin' && resolved.item.userId !== actor.id) {
                sendJson(res, 403, { ok: false, error: '无权访问该反馈图片' });
                return;
            }
            try {
                const buf = await readFile(resolved.filePath);
                res.writeHead(200, {
                    'content-type': resolved.image.mimeType,
                    'content-length': String(buf.byteLength),
                    'x-content-type-options': 'nosniff',
                    'cache-control': 'private, max-age=3600',
                });
                res.end(req.method === 'HEAD' ? undefined : buf);
            }
            catch {
                sendJson(res, 404, { ok: false, error: '图片文件已丢失' });
            }
            return;
        }
        // GET / (管理员获取全员反馈，子用户仅获取自己的反馈)
        if ((subPath === '' || subPath === '/') && req.method === 'GET') {
            const items = actor.role === 'admin'
                ? deps.feedbackStore.listAll()
                : deps.feedbackStore.listByUser(actor.id);
            sendJson(res, 200, {
                ok: true,
                items,
                openCount: actor.role === 'admin' ? deps.feedbackStore.countOpen() : 0,
            });
            return;
        }
        // POST / (提交新反馈，支持图文)
        if ((subPath === '' || subPath === '/') && req.method === 'POST') {
            try {
                const body = await readFeedbackJsonBody(req);
                const item = await deps.feedbackStore.create({
                    userId: actor.id,
                    username: actor.username,
                    displayName: actor.displayName || actor.username,
                    category: body.category,
                    title: body.title ?? '',
                    content: body.content ?? '',
                    images: body.images,
                });
                sendJson(res, 201, { ok: true, item });
            }
            catch (error) {
                sendJson(res, 400, { ok: false, error: error instanceof Error ? error.message : '提交反馈失败' });
            }
            return;
        }
        // POST /:id/reply (仅管理员回复，纯文本，回复后状态自动流转为 replied)
        const replyMatch = /^\/([^/]+)\/reply$/.exec(subPath);
        if (replyMatch && req.method === 'POST') {
            if (actor.role !== 'admin') {
                sendJson(res, 403, { ok: false, error: '仅管理员可回复用户反馈' });
                return;
            }
            try {
                const id = decodeURIComponent(replyMatch[1]);
                const body = await readFeedbackJsonBody(req);
                const item = await deps.feedbackStore.reply(id, {
                    reply: body.reply ?? '',
                    actorUsername: actor.username,
                });
                sendJson(res, 200, { ok: true, item });
            }
            catch (error) {
                sendJson(res, 400, { ok: false, error: error instanceof Error ? error.message : '回复失败' });
            }
            return;
        }
        // PATCH /:id/status (仅管理员修改反馈状态：open / replied / closed)
        const statusMatch = /^\/([^/]+)\/status$/.exec(subPath);
        if (statusMatch && req.method === 'PATCH') {
            if (actor.role !== 'admin') {
                sendJson(res, 403, { ok: false, error: '仅管理员可更新反馈状态' });
                return;
            }
            try {
                const id = decodeURIComponent(statusMatch[1]);
                const body = await readFeedbackJsonBody(req);
                const item = await deps.feedbackStore.setStatus(id, (body.status ?? ''), actor.username);
                sendJson(res, 200, { ok: true, item });
            }
            catch (error) {
                sendJson(res, 400, { ok: false, error: error instanceof Error ? error.message : '更新状态失败' });
            }
            return;
        }
        sendJson(res, 404, { ok: false, error: 'Not Found' });
    };
}
