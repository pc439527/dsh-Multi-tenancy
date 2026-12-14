import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchFeedbackList, replyFeedback, submitFeedback, updateFeedbackStatus, } from "./api.js";
import styles from './styles.module.css';
const CATEGORY_LABELS = {
    bug: '使用问题',
    feature: '功能建议',
    permission: '权限申请',
    other: '其他反馈',
};
const STATUS_META = {
    open: { label: '待处理', className: 'fbStatusOpen' },
    replied: { label: '已回复', className: 'fbStatusReplied' },
    closed: { label: '已关闭', className: 'fbStatusClosed' },
};
const MAX_IMAGES = 4;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
function formatDateTime(ts) {
    if (!ts)
        return '-';
    const d = new Date(ts);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === 'string')
                resolve(reader.result);
            else
                reject(new Error('读取图片失败'));
        };
        reader.onerror = () => reject(new Error('读取图片失败'));
        reader.readAsDataURL(file);
    });
}
function StatusBadge({ status }) {
    const meta = STATUS_META[status] ?? STATUS_META.open;
    return _jsx("span", { className: `${styles.fbStatusBadge} ${styles[meta.className]}`, children: meta.label });
}
function ImageLightbox({ src, onClose }) {
    useEffect(() => {
        if (!src)
            return;
        const onKey = (e) => {
            if (e.key === 'Escape')
                onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [src, onClose]);
    if (!src)
        return null;
    return (_jsxs("div", { className: styles.fbLightbox, role: "dialog", "aria-modal": "true", onClick: onClose, children: [_jsx("img", { src: src, alt: "\u53CD\u9988\u9644\u56FE\u9884\u89C8", className: styles.fbLightboxImg, onClick: (e) => e.stopPropagation() }), _jsx("button", { type: "button", className: styles.fbLightboxClose, onClick: onClose, "aria-label": "\u5173\u95ED\u5927\u56FE\u9884\u89C8", children: "\u00D7" })] }));
}
/* ==================== 子用户反馈表单与记录页签 ==================== */
export function SubUserFeedbackTab() {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedId, setSelectedId] = useState(null);
    const [category, setCategory] = useState('bug');
    const [title, setTitle] = useState('');
    const [content, setContent] = useState('');
    const [draftImages, setDraftImages] = useState([]);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState(null);
    const [notice, setNotice] = useState(null);
    const [lightboxSrc, setLightboxSrc] = useState(null);
    const fileInputRef = useRef(null);
    const loadList = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetchFeedbackList();
            setItems(res.items);
            setSelectedId((prev) => {
                if (prev && res.items.some((i) => i.id === prev))
                    return prev;
                return res.items[0]?.id ?? null;
            });
        }
        catch (err) {
            setError(err instanceof Error ? err.message : '加载反馈列表失败');
        }
        finally {
            setLoading(false);
        }
    }, []);
    useEffect(() => {
        void loadList();
    }, [loadList]);
    const appendImageFiles = async (files) => {
        setError(null);
        const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
        if (list.length === 0)
            return;
        const remain = MAX_IMAGES - draftImages.length;
        if (remain <= 0) {
            setError(`最多上传 ${MAX_IMAGES} 张图片`);
            return;
        }
        const next = [];
        for (const file of list.slice(0, remain)) {
            if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
                setError('仅支持 PNG、JPEG、WebP 或 GIF 图片');
                continue;
            }
            if (file.size > MAX_IMAGE_BYTES) {
                setError(`图片「${file.name}」超过 5MB 限制`);
                continue;
            }
            try {
                const dataUrl = await readFileAsDataUrl(file);
                next.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name: file.name || '截图', dataUrl });
            }
            catch {
                setError('读取图片失败，请重试');
            }
        }
        if (next.length > 0) {
            setDraftImages((prev) => [...prev, ...next].slice(0, MAX_IMAGES));
        }
    };
    const handlePaste = (e) => {
        const pastedFiles = e.clipboardData?.files;
        if (pastedFiles && pastedFiles.length > 0) {
            const imgs = Array.from(pastedFiles).filter((f) => f.type.startsWith('image/'));
            if (imgs.length > 0) {
                e.preventDefault();
                void appendImageFiles(imgs);
            }
        }
    };
    const handleSubmit = async (e) => {
        e.preventDefault();
        setError(null);
        setNotice(null);
        if (!title.trim() || !content.trim()) {
            setError('请填写反馈标题与详细描述');
            return;
        }
        setSubmitting(true);
        try {
            const created = await submitFeedback({
                category,
                title: title.trim(),
                content: content.trim(),
                images: draftImages.map((img) => ({ dataUrl: img.dataUrl })),
            });
            setItems((prev) => [created, ...prev]);
            setSelectedId(created.id);
            setTitle('');
            setContent('');
            setDraftImages([]);
            setNotice('反馈已提交给管理员，可在下方列表查看处理状态与回复。');
        }
        catch (err) {
            setError(err instanceof Error ? err.message : '提交反馈失败');
        }
        finally {
            setSubmitting(false);
        }
    };
    const selected = useMemo(() => items.find((i) => i.id === selectedId) ?? null, [items, selectedId]);
    return (_jsxs("div", { style: { display: 'flex', flexDirection: 'column', gap: 16 }, children: [error && _jsx("div", { className: styles.bannerError, children: error }), notice && _jsx("div", { className: styles.bannerOk, children: notice }), _jsxs("form", { className: styles.card, onSubmit: (e) => void handleSubmit(e), onPaste: handlePaste, children: [_jsx("div", { className: styles.headerRow, style: { marginBottom: 12 }, children: _jsxs("div", { children: [_jsx("strong", { style: { fontSize: 14 }, children: "\u63D0\u4EA4\u4F7F\u7528\u53CD\u9988" }), _jsx("p", { className: styles.subtitle, style: { margin: '2px 0 0' }, children: "\u9047\u5230\u95EE\u9898\u3001\u9700\u8981\u65B0\u529F\u80FD\u6216\u6743\u9650\u8C03\u6574\uFF0C\u53EF\u56FE\u6587\u63D0\u4EA4\u7ED9\u7CFB\u7EDF\u7BA1\u7406\u5458\uFF08\u652F\u6301 Ctrl+V \u76F4\u63A5\u7C98\u8D34\u622A\u56FE\uFF09\u3002" })] }) }), _jsxs("div", { className: styles.gridTwo, children: [_jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u53CD\u9988\u5206\u7C7B" }), _jsxs("select", { className: styles.select, value: category, onChange: (e) => setCategory(e.target.value), children: [_jsx("option", { value: "bug", children: "\u4F7F\u7528\u95EE\u9898" }), _jsx("option", { value: "feature", children: "\u529F\u80FD\u5EFA\u8BAE" }), _jsx("option", { value: "permission", children: "\u6743\u9650\u7533\u8BF7" }), _jsx("option", { value: "other", children: "\u5176\u4ED6\u53CD\u9988" })] })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u53CD\u9988\u6807\u9898 *" }), _jsx("input", { className: styles.input, value: title, onChange: (e) => setTitle(e.target.value), placeholder: "\u7B80\u8981\u6982\u62EC\u9047\u5230\u7684\u95EE\u9898\u6216\u5EFA\u8BAE", maxLength: 100, required: true })] })] }), _jsxs("div", { className: styles.field, style: { marginTop: 12 }, children: [_jsx("label", { children: "\u8BE6\u7EC6\u8BF4\u660E *" }), _jsx("textarea", { className: styles.textarea, rows: 4, value: content, onChange: (e) => setContent(e.target.value), placeholder: "\u8BF7\u63CF\u8FF0\u5177\u4F53\u573A\u666F\u3001\u62A5\u9519\u4FE1\u606F\u6216\u671F\u671B\u6548\u679C\uFF0C\u53EF\u5728\u6B64\u5904\u76F4\u63A5 Ctrl+V \u7C98\u8D34\u622A\u56FE\u2026", maxLength: 4000, required: true })] }), _jsxs("div", { className: styles.field, style: { marginTop: 12 }, children: [_jsxs("div", { className: styles.headerRow, children: [_jsxs("label", { children: ["\u9644\u56FE\u622A\u56FE\uFF08\u53EF\u9009\uFF0C\u6700\u591A ", MAX_IMAGES, " \u5F20\uFF0C\u5355\u5F20 \u2264 5MB\uFF09"] }), _jsxs("button", { type: "button", className: styles.btn, disabled: draftImages.length >= MAX_IMAGES, onClick: () => fileInputRef.current?.click(), children: ["\u9009\u62E9\u56FE\u7247 (", draftImages.length, "/", MAX_IMAGES, ")"] })] }), _jsx("input", { ref: fileInputRef, type: "file", accept: "image/png,image/jpeg,image/webp,image/gif", multiple: true, style: { display: 'none' }, onChange: (e) => {
                                    if (e.target.files)
                                        void appendImageFiles(e.target.files);
                                    e.target.value = '';
                                } }), draftImages.length > 0 && (_jsx("div", { className: styles.fbThumbGrid, children: draftImages.map((img) => (_jsxs("div", { className: styles.fbThumbItem, children: [_jsx("img", { src: img.dataUrl, alt: img.name, className: styles.fbThumbImg, onClick: () => setLightboxSrc(img.dataUrl) }), _jsx("button", { type: "button", className: styles.fbThumbRemove, onClick: () => setDraftImages((prev) => prev.filter((x) => x.id !== img.id)), "aria-label": "\u79FB\u9664\u56FE\u7247", children: "\u00D7" })] }, img.id))) }))] }), _jsx("div", { className: styles.btnRow, style: { marginTop: 14, justifyContent: 'flex-end' }, children: _jsx("button", { type: "submit", className: `${styles.btn} ${styles.btnPrimary}`, disabled: submitting, children: submitting ? '提交中…' : '提交反馈' }) })] }), _jsxs("div", { className: styles.fbSplit, children: [_jsxs("div", { className: styles.card, style: { padding: 0, overflow: 'hidden' }, children: [_jsxs("div", { className: styles.fbListHeader, children: [_jsxs("strong", { children: ["\u6211\u7684\u53CD\u9988\u8BB0\u5F55 (", items.length, ")"] }), _jsx("button", { type: "button", className: styles.btn, onClick: () => void loadList(), disabled: loading, children: "\u5237\u65B0" })] }), loading ? (_jsx("div", { className: styles.fbEmpty, children: "\u52A0\u8F7D\u4E2D\u2026" })) : items.length === 0 ? (_jsx("div", { className: styles.fbEmpty, children: "\u6682\u65E0\u63D0\u4EA4\u8BB0\u5F55" })) : (_jsx("div", { className: styles.fbList, children: items.map((item) => (_jsxs("button", { type: "button", className: `${styles.fbListItem} ${selectedId === item.id ? styles.fbListItemActive : ''}`, onClick: () => setSelectedId(item.id), children: [_jsxs("div", { className: styles.fbListRowTop, children: [_jsx("span", { className: styles.fbListTitle, children: item.title }), _jsx(StatusBadge, { status: item.status })] }), _jsxs("div", { className: styles.fbListRowMeta, children: [_jsx("span", { children: CATEGORY_LABELS[item.category] ?? item.category }), item.images.length > 0 && _jsxs("span", { children: ["\u00B7 ", item.images.length, " \u5F20\u9644\u56FE"] }), _jsxs("span", { children: ["\u00B7 ", formatDateTime(item.createdAt)] })] })] }, item.id))) }))] }), _jsx("div", { className: styles.card, children: !selected ? (_jsx("div", { className: styles.fbEmpty, children: "\u9009\u62E9\u5DE6\u4FA7\u4EFB\u610F\u53CD\u9988\u4EE5\u67E5\u770B\u8BE6\u60C5\u4E0E\u7BA1\u7406\u5458\u56DE\u590D" })) : (_jsxs("div", { className: styles.fbDetail, children: [_jsxs("div", { className: styles.headerRow, style: { alignItems: 'flex-start' }, children: [_jsxs("div", { children: [_jsx("h4", { style: { margin: 0, fontSize: 15 }, children: selected.title }), _jsxs("p", { className: styles.subtitle, style: { margin: '4px 0 0' }, children: [CATEGORY_LABELS[selected.category] ?? selected.category, " \u00B7 \u63D0\u4EA4\u4E8E ", formatDateTime(selected.createdAt)] })] }), _jsx(StatusBadge, { status: selected.status })] }), _jsx("div", { className: styles.fbContentBox, children: selected.content }), selected.images.length > 0 && (_jsxs("div", { children: [_jsx("div", { className: styles.subtitle, style: { marginBottom: 6 }, children: "\u9644\u56FE\uFF08\u70B9\u51FB\u67E5\u770B\u5927\u56FE\uFF09" }), _jsx("div", { className: styles.fbThumbGrid, children: selected.images.map((img) => (_jsx("div", { className: styles.fbThumbItem, children: _jsx("img", { src: img.url, alt: img.filename, className: styles.fbThumbImg, onClick: () => setLightboxSrc(img.url) }) }, img.id))) })] })), selected.adminReply ? (_jsxs("div", { className: styles.fbReplyBox, children: [_jsxs("div", { className: styles.fbReplyHeader, children: [_jsx("strong", { children: "\u7BA1\u7406\u5458\u56DE\u590D" }), _jsxs("span", { className: styles.subtitle, children: [selected.adminReplyBy ?? '管理员', " \u00B7 ", formatDateTime(selected.adminReplyAt)] })] }), _jsx("div", { className: styles.fbReplyText, children: selected.adminReply })] })) : (_jsx("div", { className: styles.subtitle, children: selected.status === 'closed' ? '该反馈已关闭。' : '等待管理员查看与回复…' }))] })) })] }), _jsx(ImageLightbox, { src: lightboxSrc, onClose: () => setLightboxSrc(null) })] }));
}
export function AdminFeedbackTab({ onOpenCountChange, onError, onNotice }) {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [statusFilter, setStatusFilter] = useState('all');
    const [categoryFilter, setCategoryFilter] = useState('all');
    const [keyword, setKeyword] = useState('');
    const [selectedId, setSelectedId] = useState(null);
    const [replyText, setReplyText] = useState('');
    const [busy, setBusy] = useState(false);
    const [lightboxSrc, setLightboxSrc] = useState(null);
    const syncOpenCount = useCallback((list) => {
        onOpenCountChange?.(list.filter((i) => i.status === 'open').length);
    }, [onOpenCountChange]);
    const loadList = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetchFeedbackList();
            setItems(res.items);
            syncOpenCount(res.items);
            setSelectedId((prev) => {
                if (prev && res.items.some((i) => i.id === prev))
                    return prev;
                return res.items[0]?.id ?? null;
            });
        }
        catch (err) {
            onError(err instanceof Error ? err.message : '加载用户反馈列表失败');
        }
        finally {
            setLoading(false);
        }
    }, [onError, syncOpenCount]);
    useEffect(() => {
        void loadList();
    }, [loadList]);
    const filtered = useMemo(() => {
        const kw = keyword.trim().toLowerCase();
        return items.filter((item) => {
            if (statusFilter !== 'all' && item.status !== statusFilter)
                return false;
            if (categoryFilter !== 'all' && item.category !== categoryFilter)
                return false;
            if (kw) {
                const hay = `${item.title} ${item.content} ${item.username} ${item.displayName}`.toLowerCase();
                if (!hay.includes(kw))
                    return false;
            }
            return true;
        });
    }, [items, statusFilter, categoryFilter, keyword]);
    const selected = useMemo(() => items.find((i) => i.id === selectedId) ?? filtered[0] ?? null, [items, filtered, selectedId]);
    useEffect(() => {
        setReplyText(selected?.adminReply ?? '');
    }, [selected?.id, selected?.adminReply]);
    const replaceItem = (updated) => {
        setItems((prev) => {
            const next = prev.map((x) => (x.id === updated.id ? updated : x));
            syncOpenCount(next);
            return next;
        });
    };
    const handleReply = async (e) => {
        e.preventDefault();
        if (!selected)
            return;
        if (!replyText.trim()) {
            onError('请输入回复内容');
            return;
        }
        setBusy(true);
        try {
            const updated = await replyFeedback(selected.id, replyText.trim());
            replaceItem(updated);
            onNotice('已回复用户反馈');
        }
        catch (err) {
            onError(err instanceof Error ? err.message : '回复失败');
        }
        finally {
            setBusy(false);
        }
    };
    const handleStatusChange = async (nextStatus) => {
        if (!selected)
            return;
        setBusy(true);
        try {
            const updated = await updateFeedbackStatus(selected.id, nextStatus);
            replaceItem(updated);
            onNotice(nextStatus === 'closed' ? '反馈已关闭' : '反馈已重新打开');
        }
        catch (err) {
            onError(err instanceof Error ? err.message : '更新状态失败');
        }
        finally {
            setBusy(false);
        }
    };
    return (_jsxs("div", { style: { display: 'flex', flexDirection: 'column', gap: 14 }, children: [_jsxs("div", { className: styles.headerRow, children: [_jsxs("div", { className: styles.btnRow, children: [_jsxs("strong", { style: { fontSize: 14 }, children: ["\u7528\u6237\u53CD\u9988 (", filtered.length, ")"] }), _jsxs("select", { className: styles.select, style: { width: 'auto' }, value: statusFilter, onChange: (e) => setStatusFilter(e.target.value), children: [_jsx("option", { value: "all", children: "\u5168\u90E8\u72B6\u6001" }), _jsx("option", { value: "open", children: "\u5F85\u5904\u7406" }), _jsx("option", { value: "replied", children: "\u5DF2\u56DE\u590D" }), _jsx("option", { value: "closed", children: "\u5DF2\u5173\u95ED" })] }), _jsxs("select", { className: styles.select, style: { width: 'auto' }, value: categoryFilter, onChange: (e) => setCategoryFilter(e.target.value), children: [_jsx("option", { value: "all", children: "\u5168\u90E8\u5206\u7C7B" }), _jsx("option", { value: "bug", children: "\u4F7F\u7528\u95EE\u9898" }), _jsx("option", { value: "feature", children: "\u529F\u80FD\u5EFA\u8BAE" }), _jsx("option", { value: "permission", children: "\u6743\u9650\u7533\u8BF7" }), _jsx("option", { value: "other", children: "\u5176\u4ED6\u53CD\u9988" })] })] }), _jsxs("div", { className: styles.btnRow, children: [_jsx("input", { className: styles.input, style: { width: 220 }, value: keyword, onChange: (e) => setKeyword(e.target.value), placeholder: "\u641C\u7D22\u6807\u9898\u3001\u6B63\u6587\u6216\u63D0\u4EA4\u4EBA\u2026" }), _jsx("button", { type: "button", className: styles.btn, onClick: () => void loadList(), disabled: loading, children: "\u5237\u65B0" })] })] }), _jsxs("div", { className: styles.fbSplit, children: [_jsx("div", { className: styles.card, style: { padding: 0, overflow: 'hidden' }, children: loading ? (_jsx("div", { className: styles.fbEmpty, children: "\u52A0\u8F7D\u4E2D\u2026" })) : filtered.length === 0 ? (_jsx("div", { className: styles.fbEmpty, children: "\u6682\u65E0\u7B26\u5408\u6761\u4EF6\u7684\u53CD\u9988" })) : (_jsx("div", { className: styles.fbList, children: filtered.map((item) => (_jsxs("button", { type: "button", className: `${styles.fbListItem} ${selected?.id === item.id ? styles.fbListItemActive : ''}`, onClick: () => setSelectedId(item.id), children: [_jsxs("div", { className: styles.fbListRowTop, children: [_jsx("span", { className: styles.fbListTitle, children: item.title }), _jsx(StatusBadge, { status: item.status })] }), _jsxs("div", { className: styles.fbListRowMeta, children: [_jsxs("span", { children: [item.displayName, " (@", item.username, ")"] }), _jsxs("span", { children: ["\u00B7 ", CATEGORY_LABELS[item.category] ?? item.category] }), item.images.length > 0 && _jsxs("span", { children: ["\u00B7 ", item.images.length, " \u56FE"] }), _jsxs("span", { children: ["\u00B7 ", formatDateTime(item.createdAt)] })] })] }, item.id))) })) }), _jsx("div", { className: styles.wbDetailCard, children: !selected ? (_jsx("div", { className: styles.fbEmpty, children: "\u8BF7\u9009\u62E9\u5DE6\u4FA7\u4EFB\u610F\u53CD\u9988\u67E5\u770B\u8BE6\u60C5" })) : (_jsxs("div", { className: styles.fbDetail, children: [_jsxs("div", { className: styles.headerRow, style: { alignItems: 'flex-start' }, children: [_jsxs("div", { style: { minWidth: 0 }, children: [_jsxs("div", { className: styles.btnRow, style: { gap: 8, marginBottom: 4 }, children: [_jsx(StatusBadge, { status: selected.status }), _jsx("span", { className: styles.badgeMuted, style: { fontSize: 11, padding: '2px 7px', borderRadius: 999 }, children: CATEGORY_LABELS[selected.category] ?? selected.category })] }), _jsx("h3", { className: styles.title, style: { margin: '4px 0 2px' }, children: selected.title }), _jsxs("p", { className: styles.subtitle, style: { margin: 0 }, children: ["\u63D0\u4EA4\u4EBA\uFF1A", selected.displayName, " (@", selected.username, ") \u00B7 ", formatDateTime(selected.createdAt)] })] }), _jsx("div", { className: styles.btnRow, style: { flexShrink: 0 }, children: selected.status !== 'closed' ? (_jsx("button", { type: "button", className: styles.btn, disabled: busy, onClick: () => void handleStatusChange('closed'), children: "\u5173\u95ED\u53CD\u9988" })) : (_jsx("button", { type: "button", className: styles.btn, disabled: busy, onClick: () => void handleStatusChange(selected.adminReply ? 'replied' : 'open'), children: "\u91CD\u65B0\u6253\u5F00" })) })] }), _jsx("div", { className: styles.fbContentBox, children: selected.content }), selected.images.length > 0 && (_jsxs("div", { children: [_jsxs("div", { className: styles.subtitle, style: { marginBottom: 6 }, children: ["\u7528\u6237\u9644\u56FE\uFF08", selected.images.length, " \u5F20\uFF0C\u70B9\u51FB\u653E\u5927\uFF09"] }), _jsx("div", { className: styles.fbThumbGrid, children: selected.images.map((img) => (_jsx("div", { className: styles.fbThumbItem, children: _jsx("img", { src: img.url, alt: img.filename, className: styles.fbThumbImg, onClick: () => setLightboxSrc(img.url) }) }, img.id))) })] })), _jsxs("form", { className: styles.wbSection, onSubmit: (e) => void handleReply(e), children: [_jsxs("div", { className: styles.headerRow, style: { marginBottom: 8 }, children: [_jsx("h4", { className: styles.wbSectionTitle, style: { margin: 0 }, children: "\u7BA1\u7406\u5458\u56DE\u590D" }), selected.adminReplyAt && (_jsxs("span", { className: styles.subtitle, children: ["\u4E0A\u6B21\u56DE\u590D\uFF1A", selected.adminReplyBy, " \u00B7 ", formatDateTime(selected.adminReplyAt)] }))] }), _jsx("textarea", { className: styles.textarea, rows: 4, value: replyText, onChange: (e) => setReplyText(e.target.value), placeholder: "\u8F93\u5165\u7ED9\u7528\u6237\u7684\u56DE\u590D\u5185\u5BB9\uFF08\u63D0\u4EA4\u540E\u72B6\u6001\u81EA\u52A8\u53D8\u4E3A\u300C\u5DF2\u56DE\u590D\u300D\uFF09\u2026", maxLength: 4000 }), _jsx("div", { className: styles.btnRow, style: { marginTop: 10, justifyContent: 'flex-end' }, children: _jsx("button", { type: "submit", className: `${styles.btn} ${styles.btnPrimary}`, disabled: busy || !replyText.trim(), children: busy ? '提交中…' : selected.adminReply ? '更新回复' : '发送回复' }) })] })] })) })] }), _jsx(ImageLightbox, { src: lightboxSrc, onClose: () => setLightboxSrc(null) })] }));
}
