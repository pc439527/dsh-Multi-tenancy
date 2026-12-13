import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from 'react';
import { renderLoginPageHtml } from "../auth/login-page.js";
import { DEFAULT_LOGIN_PAGE_CONFIG } from "../store/types.js";
import { isDesktopTransport, saveLoginPageConfig } from "./api.js";
import styles from './styles.module.css';
const CSS_PRESETS = [
    {
        label: '深空玻璃',
        theme: 'obsidian',
        css: `/* 深空玻璃预设：可自由二次修改 */
body.dsh-login-page {
  background-color: #070910;
  background-image:
    radial-gradient(600px 360px at 20% 15%, rgba(99, 102, 241, 0.24), transparent 65%),
    radial-gradient(520px 340px at 82% 85%, rgba(14, 165, 233, 0.18), transparent 65%);
}
.dsh-login-card {
  background: rgba(17, 21, 32, 0.68);
  border-color: rgba(148, 163, 184, 0.18);
  backdrop-filter: blur(24px);
}
.dsh-login-submit {
  background: linear-gradient(135deg, #4d6bfe, #6366f1);
}`,
    },
    {
        label: '极简纯白',
        theme: 'minimal-light',
        css: `/* 极简纯白预设 */
:root, body[data-theme="minimal-light"] {
  --dsh-login-bg: #f8fafc;
  --dsh-login-accent: #0f172a;
  --dsh-login-accent-hover: #1e293b;
  --dsh-login-radius: 14px;
}
.dsh-login-logo {
  background: #0f172a;
  box-shadow: 0 8px 20px -6px rgba(15, 23, 42, 0.35);
}`,
    },
    {
        label: '终端暗绿',
        theme: 'obsidian',
        css: `/* 终端暗绿预设 */
:root {
  --dsh-login-bg: #070b09;
  --dsh-login-bg-accent: rgba(16, 185, 129, 0.16);
  --dsh-login-card-bg: rgba(12, 18, 15, 0.9);
  --dsh-login-card-border: rgba(16, 185, 129, 0.22);
  --dsh-login-accent: #10b981;
  --dsh-login-accent-hover: #059669;
  --dsh-login-input-focus: #10b981;
}
.dsh-login-logo {
  background: linear-gradient(145deg, #10b981, #047857);
  box-shadow: 0 10px 24px -8px rgba(16, 185, 129, 0.5);
}`,
    },
];
const FIXED_FIELDS_REF = [
    { selector: 'form#authForm.dsh-login-form', desc: '固定登录表单（不可移除）' },
    { selector: 'input#username[name="username"]', desc: '必填 · 用户名输入框' },
    { selector: 'input#password[name="password"]', desc: '必填 · 密码输入框' },
    { selector: 'button#submitBtn.dsh-login-submit', desc: '必填 · 登录提交按钮' },
    { selector: '#errorBox.dsh-login-error', desc: '错误提示条（触发时带 .visible）' },
    { selector: 'body.dsh-login-page / .dsh-login-card', desc: '整页背景 / 居中主卡片容器' },
    { selector: '.dsh-login-brand / .dsh-login-logo', desc: '品牌头部 / Logo 容器' },
    { selector: '.dsh-login-title / .dsh-login-subtitle', desc: '主标题 / 副标题' },
    { selector: '.dsh-login-footer', desc: '底部提示文案' },
];
export function LoginPageSettingsTab({ initialConfig, onSaved, onError, onNotice, }) {
    const [draft, setDraft] = useState(initialConfig);
    const [saving, setSaving] = useState(false);
    const [showRef, setShowRef] = useState(false);
    const [previewMode, setPreviewMode] = useState('login');
    useEffect(() => {
        setDraft(initialConfig);
    }, [initialConfig]);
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
    return (_jsxs("div", { className: styles.loginConfigSplit, children: [_jsxs("div", { className: styles.wbDetailCard, children: [_jsxs("div", { className: styles.headerRow, style: { flexWrap: 'nowrap', alignItems: 'flex-start' }, children: [_jsxs("div", { style: { minWidth: 0 }, children: [_jsx("h3", { className: styles.title, children: "\u767B\u5F55\u9875\u5916\u89C2\u4E0E\u81EA\u5B9A\u4E49 CSS" }), _jsx("p", { className: styles.subtitle, children: "\u56FA\u5B9A\u4FDD\u7559\u6838\u5FC3\u767B\u5F55\u5B57\u6BB5\uFF0C\u53EF\u81EA\u7531\u5B9A\u5236\u6587\u6848\u3001\u4E3B\u9898\u4E0E CSS\u3002" })] }), _jsxs("div", { className: styles.btnRow, style: { flexWrap: 'nowrap', flexShrink: 0 }, children: [_jsx("button", { type: "button", className: styles.btn, onClick: () => void handleReset(), disabled: saving, children: "\u6062\u590D\u9ED8\u8BA4" }), _jsx("button", { type: "button", className: `${styles.btn} ${styles.btnPrimary}`, onClick: () => void handleSave(), disabled: saving, children: saving ? '保存中…' : '保存配置' })] })] }), _jsxs("div", { className: styles.gridTwo, children: [_jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u4E3B\u6807\u9898" }), _jsx("input", { className: styles.input, value: draft.title, onChange: (e) => setDraft({ ...draft, title: e.target.value }), placeholder: DEFAULT_LOGIN_PAGE_CONFIG.title, maxLength: 80 })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u526F\u6807\u9898" }), _jsx("input", { className: styles.input, value: draft.subtitle, onChange: (e) => setDraft({ ...draft, subtitle: e.target.value }), placeholder: DEFAULT_LOGIN_PAGE_CONFIG.subtitle, maxLength: 160 })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u767B\u5F55\u6309\u94AE\u6587\u6848" }), _jsx("input", { className: styles.input, value: draft.submitLabel, onChange: (e) => setDraft({ ...draft, submitLabel: e.target.value }), placeholder: DEFAULT_LOGIN_PAGE_CONFIG.submitLabel, maxLength: 40 })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u9884\u8BBE\u57FA\u7840\u4E3B\u9898" }), _jsxs("select", { className: styles.select, value: draft.theme, onChange: (e) => setDraft({ ...draft, theme: e.target.value }), children: [_jsx("option", { value: "obsidian", children: "\u6DF1\u9083\u6697\u9ED1\uFF08\u9ED8\u8BA4\uFF09" }), _jsx("option", { value: "minimal-light", children: "\u6781\u7B80\u6D45\u8272" }), _jsx("option", { value: "auto", children: "\u8DDF\u968F\u7CFB\u7EDF\u660E\u6697" })] })] })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u81EA\u5B9A\u4E49 Logo \u56FE\u7247\u5730\u5740\uFF08\u53EF\u9009\uFF0C\u652F\u6301 https://\u3001\u7AD9\u5185\u8DEF\u5F84 / \u6216 data:image/...\uFF09" }), _jsx("input", { className: styles.input, value: draft.logoUrl, onChange: (e) => setDraft({ ...draft, logoUrl: e.target.value }), placeholder: "\u7559\u7A7A\u5219\u4F7F\u7528\u5185\u7F6E\u77E2\u91CF\u5FBD\u6807" })] }), _jsxs("div", { className: styles.field, children: [_jsx("label", { children: "\u5E95\u90E8\u63D0\u793A\u6587\u6848" }), _jsx("input", { className: styles.input, value: draft.footerHint, onChange: (e) => setDraft({ ...draft, footerHint: e.target.value }), placeholder: DEFAULT_LOGIN_PAGE_CONFIG.footerHint, maxLength: 240 })] }), _jsxs("div", { className: styles.wbSection, children: [_jsxs("div", { className: styles.headerRow, children: [_jsxs("div", { children: [_jsx("h4", { className: styles.wbSectionTitle, children: "\u81EA\u5B9A\u4E49 CSS" }), _jsx("span", { className: styles.subtitle, children: "\u6CE8\u5165\u5728\u9ED8\u8BA4\u6837\u5F0F\u8868\u4E4B\u540E\uFF0C\u652F\u6301\u8986\u76D6 CSS \u53D8\u91CF\u6216\u4EFB\u610F .dsh-login-* \u9009\u62E9\u5668" })] }), _jsxs("div", { className: styles.btnRow, children: [CSS_PRESETS.map((preset) => (_jsx("button", { type: "button", className: styles.btn, onClick: () => setDraft({
                                                    ...draft,
                                                    ...(preset.theme ? { theme: preset.theme } : {}),
                                                    customCss: preset.css,
                                                }), children: preset.label }, preset.label))), draft.customCss && (_jsx("button", { type: "button", className: styles.btn, onClick: () => setDraft({ ...draft, customCss: '' }), children: "\u6E05\u7A7A CSS" }))] })] }), _jsx("textarea", { className: `${styles.textarea} ${styles.codeArea}`, value: draft.customCss, onChange: (e) => setDraft({ ...draft, customCss: e.target.value }), onKeyDown: handleCssKeyDown, placeholder: `/* 示例：通过 CSS 变量或类名自定义登录页（支持 Tab 缩进） */\n:root {\n  --dsh-login-accent: #4d6bfe;\n  --dsh-login-radius: 18px;\n}\n.dsh-login-card {\n  max-width: 420px;\n}`, spellCheck: false }), _jsxs("div", { className: styles.headerRow, children: [_jsx("span", { className: styles.subtitle, children: "\u652F\u6301 Tab \u952E\u63D2\u5165 2 \u7A7A\u683C\u7F29\u8FDB\uFF1B\u4FDD\u5B58\u65F6\u81EA\u52A8\u8FC7\u6EE4\u975E\u6CD5\u95ED\u5408\u6807\u7B7E" }), _jsxs("span", { className: styles.mono, children: [(cssBytes / 1024).toFixed(1), " / 64.0 KB"] })] })] }), _jsxs("div", { className: styles.wbSection, children: [_jsxs("div", { className: styles.headerRow, children: [_jsx("span", { className: styles.wbSectionTitle, children: "\u56FA\u5B9A\u767B\u5F55\u5B57\u6BB5\u4E0E CSS \u9009\u62E9\u5668\u901F\u67E5" }), _jsx("button", { type: "button", className: `${styles.btn} ${styles.btnGhost}`, onClick: () => setShowRef((v) => !v), children: showRef ? '收起' : '展开速查表' })] }), showRef && (_jsxs("table", { className: styles.selectorTable, children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "\u9009\u62E9\u5668 / \u56FA\u5B9A\u5B57\u6BB5" }), _jsx("th", { children: "\u8BF4\u660E" })] }) }), _jsx("tbody", { children: FIXED_FIELDS_REF.map((row) => (_jsxs("tr", { children: [_jsx("td", { className: styles.mono, children: row.selector }), _jsx("td", { children: row.desc })] }, row.selector))) })] }))] })] }), _jsxs("div", { className: styles.previewShell, children: [_jsxs("div", { className: styles.previewTopBar, children: [_jsxs("div", { className: styles.previewDots, "aria-hidden": "true", children: [_jsx("span", { className: styles.previewDot }), _jsx("span", { className: styles.previewDot }), _jsx("span", { className: styles.previewDot })] }), _jsxs("div", { className: styles.btnRow, style: { gap: 6 }, children: [_jsx("button", { type: "button", className: `${styles.filterPill} ${previewMode === 'login' ? styles.filterPillActive : ''}`, style: { height: 22, fontSize: 11 }, onClick: () => setPreviewMode('login'), children: "\u767B\u5F55\u6001" }), _jsx("button", { type: "button", className: `${styles.filterPill} ${previewMode === 'bootstrap' ? styles.filterPillActive : ''}`, style: { height: 22, fontSize: 11 }, onClick: () => setPreviewMode('bootstrap'), children: "\u521D\u59CB\u5316\u6001" })] }), !isDesktopTransport() ? (_jsx("a", { href: "/login?preview=1", target: "_blank", rel: "noreferrer", className: styles.btn, style: { textDecoration: 'none', height: 24, fontSize: 11 }, children: "\u65B0\u6807\u7B7E\u9875\u6253\u5F00" })) : (_jsx("span", { className: styles.subtitle, children: "Desktop \u9884\u89C8" }))] }), _jsx("iframe", { title: "\u767B\u5F55\u9875\u5B9E\u65F6\u9884\u89C8", className: styles.previewFrame, sandbox: "allow-scripts", srcDoc: previewHtml })] })] }));
}
