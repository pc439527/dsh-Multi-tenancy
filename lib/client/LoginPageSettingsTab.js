import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from 'react';
import { renderLoginPageHtml } from "../auth/login-page.js";
import { DEFAULT_LOGIN_PAGE_CONFIG } from "../store/types.js";
import { isDesktopTransport, saveLoginPageConfig } from "./api.js";
import styles from './styles.module.css';
const CSS_PRESETS = [
    {
        label: '商务深蓝',
        theme: 'minimal-light',
        css: `/* 商务深蓝预设：左深蓝光影 + 右纯白表单 */
:root {
  --dsh-login-accent: #1565c0;
  --dsh-login-accent-hover: #0f52a3;
  --dsh-login-radius: 6px;
}
.dsh-login-hero {
  background-image:
    radial-gradient(68% 60% at 72% 24%, rgba(71, 128, 198, 0.36), transparent 72%),
    linear-gradient(125deg, #071324 0%, #0e223d 50%, #1d3550 100%);
}`,
    },
    {
        label: '深空暗夜',
        theme: 'obsidian',
        css: `/* 深空暗夜预设：全深色质感 */
body[data-theme="obsidian"] {
  --dsh-login-card-bg: #0b0f17;
  --dsh-login-accent: #4d6bfe;
  --dsh-login-accent-hover: #3b59ec;
  --dsh-login-input-focus: #4d6bfe;
}
.dsh-login-submit {
  background: linear-gradient(135deg, #4d6bfe, #6366f1);
}`,
    },
    {
        label: '终端暗绿',
        theme: 'obsidian',
        css: `/* 终端暗绿预设 */
body[data-theme="obsidian"] {
  --dsh-login-card-bg: #080d0b;
  --dsh-login-accent: #10b981;
  --dsh-login-accent-hover: #059669;
  --dsh-login-input-focus: #10b981;
}
.dsh-login-hero {
  background-image:
    radial-gradient(60% 55% at 75% 25%, rgba(16, 185, 129, 0.25), transparent 70%),
    linear-gradient(130deg, #040d0a 0%, #0a1f18 55%, #0f2f24 100%);
}
.dsh-login-kicker {
  color: #34d399;
}`,
    },
];
const FIXED_FIELDS_REF = [
    { selector: 'form#authForm.dsh-login-form', desc: '固定登录表单（不可移除）' },
    { selector: 'input#username[name="username"]', desc: '必填 · 用户名输入框' },
    { selector: 'input#password[name="password"]', desc: '必填 · 密码输入框' },
    { selector: 'button#submitBtn.dsh-login-submit', desc: '必填 · 登录提交按钮' },
    { selector: '#errorBox.dsh-login-error', desc: '错误提示条（触发时带 .visible）' },
    { selector: '.dsh-login-shell / .dsh-login-hero', desc: '左右分栏容器 / 左侧品牌视觉面板' },
    { selector: '.dsh-login-brand / .dsh-login-logo / .dsh-login-brand-name', desc: '左上角品牌栏 / Logo / 品牌名' },
    { selector: '.dsh-login-kicker / .dsh-login-hero-title / .dsh-login-hero-desc', desc: '左侧眉标 / 主标语 / 描述' },
    { selector: 'main.dsh-login-card / .dsh-login-title / .dsh-login-subtitle', desc: '右侧登录面板 / 标题 / 副标题' },
    { selector: '.dsh-login-footer', desc: '底部版权或提示文案' },
];
const DESKTOP_PREVIEW_WIDTH = 1160;
const DESKTOP_PREVIEW_HEIGHT = 680;
export function LoginPageSettingsTab({ initialConfig, onSaved, onError, onNotice, }) {
    const [draft, setDraft] = useState(() => ({
        ...DEFAULT_LOGIN_PAGE_CONFIG,
        ...initialConfig,
    }));
    const [saving, setSaving] = useState(false);
    const [showRef, setShowRef] = useState(false);
    const [previewMode, setPreviewMode] = useState('login');
    const [previewViewport, setPreviewViewport] = useState('desktop');
    const previewContainerRef = useRef(null);
    const [previewScale, setPreviewScale] = useState(0.5);
    useEffect(() => {
        setDraft({ ...DEFAULT_LOGIN_PAGE_CONFIG, ...initialConfig });
    }, [initialConfig]);
    useEffect(() => {
        const el = previewContainerRef.current;
        if (!el || typeof ResizeObserver === 'undefined')
            return;
        const update = () => {
            const width = el.clientWidth;
            if (width > 0) {
                setPreviewScale(Math.min(1, width / DESKTOP_PREVIEW_WIDTH));
            }
        };
        update();
        const observer = new ResizeObserver(update);
        observer.observe(el);
        return () => observer.disconnect();
    }, []);
    const previewHtml = useMemo(() => renderLoginPageHtml({
        needsBootstrap: previewMode === 'bootstrap',
        loginPage: draft,
        preview: true,
    }), [draft, previewMode]);
    const cssBytes = useMemo(() => new TextEncoder().encode(draft.customCss).length, [draft.customCss]);
    const handleCssKeyDown = (e) => {
        if (e.key !== 'Tab')
            return;
        e.preventDefault();
        const target = e.currentTarget;
        const start = target.selectionStart;
        const end = target.selectionEnd;
        const next = `${draft.customCss.slice(0, start)}  ${draft.customCss.slice(end)}`;
        setDraft({ ...draft, customCss: next });
        window.requestAnimationFrame(() => {
            target.selectionStart = start + 2;
            target.selectionEnd = start + 2;
        });
    };
    const handleSave = async () => {
        setSaving(true);
        try {
            const saved = await saveLoginPageConfig(draft);
            onSaved(saved);
            onNotice('登录页配置已保存并立即生效');
        }
        catch (err) {
            onError(err instanceof Error ? err.message : '保存登录页配置失败');
        }
        finally {
            setSaving(false);
        }
    };
    const handleReset = async () => {
        if (!window.confirm('确认恢复默认登录页配置并清空自定义 CSS？'))
            return;
        setSaving(true);
        try {
            const saved = await saveLoginPageConfig({ ...DEFAULT_LOGIN_PAGE_CONFIG });
            setDraft(saved);
            onSaved(saved);
            onNotice('已恢复默认登录页样式');
        }
        catch (err) {
            onError(err instanceof Error ? err.message : '重置登录页配置失败');
        }
        finally {
            setSaving(false);
        }
    };
    return (_jsxs("div", { className: styles.loginConfigSplit, children: [_jsxs("div", { className: styles.wbDetailCard, children: [_jsxs("div", { className: styles.headerRow, style: { flexWrap: 'nowrap', alignItems: 'flex-start' }, children: [_jsxs("div", { style: { minWidth: 0 }, children: [_jsx("h3", { className: styles.title, children: "\u767B\u5F55\u9875\u5916\u89C2\u4E0E\u54C1\u724C\u5B9A\u5236" }), _jsx("p", { className: styles.subtitle, children: "\u81EA\u5B9A\u4E49\u54C1\u724C\u540D\u79F0\u3001Logo \u5730\u5740\u3001\u5DE6\u4FA7\u89C6\u89C9\u6587\u6848\u3001\u80CC\u666F\u56FE\u4E0E CSS \u6837\u5F0F\u3002" })] }), _jsxs("div", { className: styles.btnRow, style: { flexWrap: 'nowrap', flexShrink: 0 }, children: [_jsx("button", { type: "button", className: styles.btn, onClick: () => void handleReset(), disabled: saving, children: "\u6062\u590D\u9ED8\u8BA4" }), _jsx("button", { type: "button", className: `${styles.btn} ${styles.btnPrimary}`, onClick: () => void handleSave(), disabled: saving, children: saving ? '保存中…' : '保存配置' })] })] }), _jsxs("div", { className: styles.wbSection, style: { marginTop: 0, paddingTop: 0, borderTop: 'none' }, children: [_jsx("h4", { className: styles.wbSectionTitle, children: "\u54C1\u724C\u6807\u8BC6\u4E0E\u5DE6\u4FA7\u89C6\u89C9\u533A" }), _jsxs("div", { className: styles.gridTwo, children: [_jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u5DE6\u4E0A\u89D2\u54C1\u724C\u540D\u79F0" }), _jsx("input", { className: styles.input, value: draft.brandName, onChange: (e) => setDraft({ ...draft, brandName: e.target.value }), placeholder: "\u4F8B\u5982 LEOCH CRM", maxLength: 80 })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u5DE6\u4FA7\u82F1\u6587\u7709\u6807" }), _jsx("input", { className: styles.input, value: draft.heroKicker, onChange: (e) => setDraft({ ...draft, heroKicker: e.target.value }), placeholder: DEFAULT_LOGIN_PAGE_CONFIG.heroKicker, maxLength: 80 })] })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u54C1\u724C\u56FE\u6807 Logo \u5730\u5740\uFF08\u652F\u6301 https://\u3001\u7AD9\u5185\u8DEF\u5F84 / \u6216 data:image/...\uFF09" }), _jsx("input", { className: styles.input, value: draft.logoUrl, onChange: (e) => setDraft({ ...draft, logoUrl: e.target.value }), placeholder: "\u8F93\u5165\u56FE\u7247\u5730\u5740\uFF0C\u7559\u7A7A\u5219\u4F7F\u7528\u5185\u7F6E\u77E2\u91CF\u5FBD\u6807" })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u5DE6\u4FA7\u4E3B\u5BA3\u4F20\u6807\u8BED\uFF08\u652F\u6301\u56DE\u8F66\u6362\u884C\uFF09" }), _jsx("textarea", { className: styles.textarea, rows: 2, style: { minHeight: 62 }, value: draft.heroTitle, onChange: (e) => setDraft({ ...draft, heroTitle: e.target.value }), placeholder: DEFAULT_LOGIN_PAGE_CONFIG.heroTitle, maxLength: 120 })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u5DE6\u4FA7\u63CF\u8FF0\u6587\u6848" }), _jsx("input", { className: styles.input, value: draft.heroDesc, onChange: (e) => setDraft({ ...draft, heroDesc: e.target.value }), placeholder: DEFAULT_LOGIN_PAGE_CONFIG.heroDesc, maxLength: 240 })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u5DE6\u4FA7\u80CC\u666F\u56FE\u5730\u5740\uFF08\u53EF\u9009\uFF0C\u7559\u7A7A\u4F7F\u7528\u5185\u7F6E\u6DF1\u84DD\u5149\u5F71\u80CC\u666F\uFF09" }), _jsx("input", { className: styles.input, value: draft.backgroundImageUrl, onChange: (e) => setDraft({ ...draft, backgroundImageUrl: e.target.value }), placeholder: "\u652F\u6301 https://\u3001\u7AD9\u5185\u8DEF\u5F84 / \u6216 data:image/..." })] })] }), _jsxs("div", { className: styles.wbSection, children: [_jsx("h4", { className: styles.wbSectionTitle, children: "\u53F3\u4FA7\u767B\u5F55\u8868\u5355\u533A" }), _jsxs("div", { className: styles.gridTwo, children: [_jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u8868\u5355\u4E3B\u6807\u9898" }), _jsx("input", { className: styles.input, value: draft.title, onChange: (e) => setDraft({ ...draft, title: e.target.value }), placeholder: "\u4F8B\u5982 CRM / \u5DE5\u4F5C\u53F0", maxLength: 80 })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u8868\u5355\u526F\u6807\u9898" }), _jsx("input", { className: styles.input, value: draft.subtitle, onChange: (e) => setDraft({ ...draft, subtitle: e.target.value }), placeholder: DEFAULT_LOGIN_PAGE_CONFIG.subtitle, maxLength: 160 })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u767B\u5F55\u6309\u94AE\u6587\u6848" }), _jsx("input", { className: styles.input, value: draft.submitLabel, onChange: (e) => setDraft({ ...draft, submitLabel: e.target.value }), placeholder: DEFAULT_LOGIN_PAGE_CONFIG.submitLabel, maxLength: 40 })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u53F3\u4FA7\u9762\u677F\u4E3B\u9898" }), _jsxs("select", { className: styles.select, value: draft.theme, onChange: (e) => setDraft({ ...draft, theme: e.target.value }), children: [_jsx("option", { value: "minimal-light", children: "\u5546\u52A1\u6D45\u8272\uFF08\u9ED8\u8BA4\uFF09" }), _jsx("option", { value: "obsidian", children: "\u6DF1\u9083\u6697\u9ED1" }), _jsx("option", { value: "auto", children: "\u8DDF\u968F\u7CFB\u7EDF\u660E\u6697" })] })] })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u5E95\u90E8\u7248\u6743 / \u63D0\u793A\u6587\u6848" }), _jsx("input", { className: styles.input, value: draft.footerHint, onChange: (e) => setDraft({ ...draft, footerHint: e.target.value }), placeholder: DEFAULT_LOGIN_PAGE_CONFIG.footerHint, maxLength: 240 })] })] }), _jsxs("div", { className: styles.wbSection, children: [_jsxs("div", { className: styles.headerRow, children: [_jsxs("div", { children: [_jsx("h4", { className: styles.wbSectionTitle, children: "\u81EA\u5B9A\u4E49 CSS" }), _jsx("span", { className: styles.subtitle, children: "\u6CE8\u5165\u5728\u9ED8\u8BA4\u6837\u5F0F\u8868\u4E4B\u540E\uFF0C\u652F\u6301\u8986\u76D6 CSS \u53D8\u91CF\u6216\u4EFB\u610F .dsh-login-* \u9009\u62E9\u5668" })] }), _jsxs("div", { className: styles.btnRow, children: [CSS_PRESETS.map((preset) => (_jsx("button", { type: "button", className: styles.btn, onClick: () => setDraft({
                                                    ...draft,
                                                    ...(preset.theme ? { theme: preset.theme } : {}),
                                                    customCss: preset.css,
                                                }), children: preset.label }, preset.label))), draft.customCss && (_jsx("button", { type: "button", className: styles.btn, onClick: () => setDraft({ ...draft, customCss: '' }), children: "\u6E05\u7A7A CSS" }))] })] }), _jsx("textarea", { className: `${styles.textarea} ${styles.codeArea}`, value: draft.customCss, onChange: (e) => setDraft({ ...draft, customCss: e.target.value }), onKeyDown: handleCssKeyDown, placeholder: `/* 示例：通过 CSS 变量或类名自定义登录页（支持 Tab 缩进） */\n:root {\n  --dsh-login-accent: #1565c0;\n  --dsh-login-radius: 6px;\n}`, spellCheck: false }), _jsxs("div", { className: styles.headerRow, children: [_jsx("span", { className: styles.subtitle, children: "\u652F\u6301 Tab \u952E\u63D2\u5165 2 \u7A7A\u683C\u7F29\u8FDB\uFF1B\u4FDD\u5B58\u65F6\u81EA\u52A8\u8FC7\u6EE4\u975E\u6CD5\u95ED\u5408\u6807\u7B7E" }), _jsxs("span", { className: styles.mono, children: [(cssBytes / 1024).toFixed(1), " / 64.0 KB"] })] })] }), _jsxs("div", { className: styles.wbSection, children: [_jsxs("div", { className: styles.headerRow, children: [_jsx("span", { className: styles.wbSectionTitle, children: "\u56FA\u5B9A\u767B\u5F55\u5B57\u6BB5\u4E0E CSS \u9009\u62E9\u5668\u901F\u67E5" }), _jsx("button", { type: "button", className: `${styles.btn} ${styles.btnGhost}`, onClick: () => setShowRef((v) => !v), children: showRef ? '收起' : '展开速查表' })] }), showRef && (_jsxs("table", { className: styles.selectorTable, children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "\u9009\u62E9\u5668 / \u56FA\u5B9A\u5B57\u6BB5" }), _jsx("th", { children: "\u8BF4\u660E" })] }) }), _jsx("tbody", { children: FIXED_FIELDS_REF.map((row) => (_jsxs("tr", { children: [_jsx("td", { className: styles.mono, children: row.selector }), _jsx("td", { children: row.desc })] }, row.selector))) })] }))] })] }), _jsxs("div", { className: styles.previewShell, children: [_jsxs("div", { className: styles.previewTopBar, children: [_jsxs("div", { className: styles.previewDots, "aria-hidden": "true", children: [_jsx("span", { className: styles.previewDot }), _jsx("span", { className: styles.previewDot }), _jsx("span", { className: styles.previewDot })] }), _jsxs("div", { className: styles.btnRow, style: { gap: 6 }, children: [_jsx("button", { type: "button", className: `${styles.filterPill} ${previewMode === 'login' ? styles.filterPillActive : ''}`, style: { height: 22, fontSize: 11 }, onClick: () => setPreviewMode('login'), children: "\u767B\u5F55\u6001" }), _jsx("button", { type: "button", className: `${styles.filterPill} ${previewMode === 'bootstrap' ? styles.filterPillActive : ''}`, style: { height: 22, fontSize: 11 }, onClick: () => setPreviewMode('bootstrap'), children: "\u521D\u59CB\u5316\u6001" }), _jsx("button", { type: "button", className: `${styles.filterPill} ${previewViewport === 'desktop' ? styles.filterPillActive : ''}`, style: { height: 22, fontSize: 11 }, onClick: () => setPreviewViewport('desktop'), children: "\u684C\u9762\u5206\u680F" }), _jsx("button", { type: "button", className: `${styles.filterPill} ${previewViewport === 'compact' ? styles.filterPillActive : ''}`, style: { height: 22, fontSize: 11 }, onClick: () => setPreviewViewport('compact'), children: "\u7A84\u5C4F" })] }), !isDesktopTransport() ? (_jsx("a", { href: "/login?preview=1", target: "_blank", rel: "noreferrer", className: styles.btn, style: { textDecoration: 'none', height: 24, fontSize: 11 }, children: "\u65B0\u6807\u7B7E\u9875\u6253\u5F00" })) : (_jsx("span", { className: styles.subtitle, children: "Desktop \u9884\u89C8" }))] }), _jsx("div", { ref: previewContainerRef, className: styles.previewStage, style: previewViewport === 'desktop'
                            ? { height: Math.round(DESKTOP_PREVIEW_HEIGHT * previewScale) }
                            : { height: 600 }, children: _jsx("iframe", { title: "\u767B\u5F55\u9875\u5B9E\u65F6\u9884\u89C8", className: previewViewport === 'desktop' ? styles.previewFrameDesktop : styles.previewFrame, style: previewViewport === 'desktop'
                                ? {
                                    width: DESKTOP_PREVIEW_WIDTH,
                                    height: DESKTOP_PREVIEW_HEIGHT,
                                    transform: `scale(${previewScale})`,
                                }
                                : undefined, sandbox: "allow-scripts", srcDoc: previewHtml }) })] })] }));
}
