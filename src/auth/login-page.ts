import { DEFAULT_LOGIN_PAGE_CONFIG, type LoginPageConfig } from '../store/types.ts'

export interface RenderLoginPageOptions {
  needsBootstrap: boolean
  title?: string
  loginPage?: Partial<LoginPageConfig>
  /** 仅用于控制台预览模式：禁用真实提交，展示交互样式 */
  preview?: boolean
}

function sanitizeCustomCss(raw: string): string {
  // 防止通过 </style> 闭合标签注入脚本
  return raw.replace(/<\/style/gi, '<\\/style')
}

function sanitizeImageUrl(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if (/^(https?:\/\/|\/|data:image\/(png|jpeg|jpg|webp|svg\+xml|gif);)/i.test(trimmed)) {
    return trimmed
  }
  return ''
}

function formatMultilineHtml(text: string): string {
  return escapeHtml(text).replace(/\r?\n/g, '<br />')
}

/**
 * 自包含独立登录页与首次初始化管理员向导 HTML（零外部 CDN 依赖，适用于公司内网离线环境）。
 *
 * 固定登录核心字段与 DOM 钩子（自定义 CSS 可安全覆盖样式，不会破坏登录流程）：
 * - 页面容器: `body.dsh-login-page` (`data-theme`, `data-mode`)
 * - 左右分栏容器: `.dsh-login-shell`
 * - 左侧视觉面板: `.dsh-login-hero` / `.dsh-login-brand` / `.dsh-login-logo` / `.dsh-login-brand-name` / `.dsh-login-kicker` / `.dsh-login-hero-title` / `.dsh-login-hero-desc` / `.dsh-login-hero-meta`
 * - 右侧登录面板: `main.dsh-login-card` / `.dsh-login-title` / `.dsh-login-subtitle`
 * - 错误提示: `#errorBox.dsh-login-error`
 * - 固定表单: `form#authForm.dsh-login-form`
 *   - 用户名字段: `.dsh-login-field[data-field="username"]` -> `input#username[name="username"]`
 *   - 密码字段: `.dsh-login-field[data-field="password"]` -> `input#password[name="password"]`
 *   - 提交按钮: `button#submitBtn.dsh-login-submit[type="submit"]`
 * - 页脚提示: `.dsh-login-footer`
 */
export function renderLoginPageHtml(options: RenderLoginPageOptions): string {
  const needsBootstrap = options.needsBootstrap
  const preview = Boolean(options.preview)
  const cfg: LoginPageConfig = {
    brandName: options.loginPage?.brandName?.trim() || DEFAULT_LOGIN_PAGE_CONFIG.brandName,
    title: options.loginPage?.title?.trim() || DEFAULT_LOGIN_PAGE_CONFIG.title,
    subtitle:
      options.loginPage?.subtitle !== undefined
        ? options.loginPage.subtitle.trim()
        : DEFAULT_LOGIN_PAGE_CONFIG.subtitle,
    heroKicker:
      options.loginPage?.heroKicker !== undefined
        ? options.loginPage.heroKicker.trim()
        : DEFAULT_LOGIN_PAGE_CONFIG.heroKicker,
    heroTitle:
      options.loginPage?.heroTitle !== undefined
        ? options.loginPage.heroTitle.trim()
        : DEFAULT_LOGIN_PAGE_CONFIG.heroTitle,
    heroDesc:
      options.loginPage?.heroDesc !== undefined
        ? options.loginPage.heroDesc.trim()
        : DEFAULT_LOGIN_PAGE_CONFIG.heroDesc,
    backgroundImageUrl: sanitizeImageUrl(options.loginPage?.backgroundImageUrl ?? ''),
    submitLabel: options.loginPage?.submitLabel?.trim() || DEFAULT_LOGIN_PAGE_CONFIG.submitLabel,
    footerHint:
      options.loginPage?.footerHint !== undefined
        ? options.loginPage.footerHint.trim()
        : DEFAULT_LOGIN_PAGE_CONFIG.footerHint,
    logoUrl: sanitizeImageUrl(options.loginPage?.logoUrl ?? ''),
    theme:
      options.loginPage?.theme === 'obsidian' ||
      options.loginPage?.theme === 'minimal-light' ||
      options.loginPage?.theme === 'auto'
        ? options.loginPage.theme
        : DEFAULT_LOGIN_PAGE_CONFIG.theme,
    customCss: sanitizeCustomCss(options.loginPage?.customCss ?? ''),
  }

  const formTitle = cfg.title
  const formSubtitle = needsBootstrap ? '首次部署 · 创建系统管理员账号以启用工作台' : cfg.subtitle
  const greetingText = needsBootstrap ? '首次初始化向导' : '欢迎回来'
  const pageTitle =
    options.title ?? (needsBootstrap ? `初始化管理员 - ${cfg.brandName}` : `登录 - ${cfg.brandName}`)
  const submitText = needsBootstrap ? '创建管理员并登录' : cfg.submitLabel
  const footerText = needsBootstrap
    ? '密码将使用 scrypt 加盐哈希保存，不会明文存储。初始化完成后可在控制台新增子用户。'
    : cfg.footerHint

  const logoHtml = cfg.logoUrl
    ? `<img src="${escapeHtml(cfg.logoUrl)}" alt="" class="dsh-login-logo-img" />`
    : `<span class="dsh-login-logo-fallback" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 2.5L4.5 5.5v5.8c0 5 3.2 9.6 7.5 10.7 4.3-1.1 7.5-5.7 7.5-10.7V5.5L12 2.5z"/>
          <circle cx="12" cy="11.2" r="2.3"/>
        </svg>
      </span>`

  const heroBgHtml = cfg.backgroundImageUrl
    ? `<img src="${escapeHtml(cfg.backgroundImageUrl)}" alt="" class="dsh-login-hero-bg-img" aria-hidden="true" />`
    : ''

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(pageTitle)}</title>
  <style id="dsh-default-css">
    :root {
      --dsh-login-hero-bg: #0b1829;
      --dsh-login-card-bg: #ffffff;
      --dsh-login-card-border: #e5eaf1;
      --dsh-login-text: #111827;
      --dsh-login-muted: #6b7280;
      --dsh-login-subtle: #9ca3af;
      --dsh-login-input-bg: #fafbfd;
      --dsh-login-input-bg-focus: #ffffff;
      --dsh-login-input-border: #e2e8f0;
      --dsh-login-input-focus: #1565c0;
      --dsh-login-accent: #1565c0;
      --dsh-login-accent-hover: #0f52a3;
      --dsh-login-accent-soft: #eef5fc;
      --dsh-login-accent-text: #ffffff;
      --dsh-login-danger: #dc2626;
      --dsh-login-danger-bg: #fef2f2;
      --dsh-login-danger-border: rgba(220, 38, 38, 0.24);
      --dsh-login-radius: 6px;
      color-scheme: light;
    }

    body[data-theme="obsidian"] {
      --dsh-login-card-bg: #0f141e;
      --dsh-login-card-border: rgba(255, 255, 255, 0.08);
      --dsh-login-text: #f3f5f8;
      --dsh-login-muted: #94a3b8;
      --dsh-login-subtle: #64748b;
      --dsh-login-input-bg: rgba(255, 255, 255, 0.04);
      --dsh-login-input-bg-focus: rgba(255, 255, 255, 0.065);
      --dsh-login-input-border: rgba(255, 255, 255, 0.12);
      --dsh-login-input-focus: #3b82f6;
      --dsh-login-accent: #2563eb;
      --dsh-login-accent-hover: #1d4ed8;
      --dsh-login-accent-soft: rgba(37, 99, 235, 0.16);
      --dsh-login-danger: #f87171;
      --dsh-login-danger-bg: rgba(239, 68, 68, 0.13);
      --dsh-login-danger-border: rgba(239, 68, 68, 0.3);
      color-scheme: dark;
    }

    @media (prefers-color-scheme: dark) {
      body[data-theme="auto"] {
        --dsh-login-card-bg: #0f141e;
        --dsh-login-card-border: rgba(255, 255, 255, 0.08);
        --dsh-login-text: #f3f5f8;
        --dsh-login-muted: #94a3b8;
        --dsh-login-subtle: #64748b;
        --dsh-login-input-bg: rgba(255, 255, 255, 0.04);
        --dsh-login-input-bg-focus: rgba(255, 255, 255, 0.065);
        --dsh-login-input-border: rgba(255, 255, 255, 0.12);
        --dsh-login-input-focus: #3b82f6;
        --dsh-login-accent: #2563eb;
        --dsh-login-accent-hover: #1d4ed8;
        --dsh-login-accent-soft: rgba(37, 99, 235, 0.16);
        --dsh-login-danger: #f87171;
        --dsh-login-danger-bg: rgba(239, 68, 68, 0.13);
        --dsh-login-danger-border: rgba(239, 68, 68, 0.3);
        color-scheme: dark;
      }
    }

    *, *::before, *::after { box-sizing: border-box; }

    html, body {
      margin: 0;
      padding: 0;
      min-height: 100dvh;
    }

    body.dsh-login-page {
      font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
      -webkit-font-smoothing: antialiased;
      color: var(--dsh-login-text);
      background: var(--dsh-login-card-bg);
    }

    .dsh-sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }

    .dsh-login-shell {
      min-height: 100dvh;
      width: 100%;
      display: grid;
      grid-template-columns: minmax(0, 1.85fr) minmax(380px, 1fr);
    }

    /* ===== 左侧深蓝品牌视觉区 ===== */
    .dsh-login-hero {
      position: relative;
      overflow: hidden;
      background-color: var(--dsh-login-hero-bg);
      background-image:
        radial-gradient(68% 60% at 72% 24%, rgba(71, 128, 198, 0.34), transparent 72%),
        radial-gradient(52% 48% at 18% 82%, rgba(20, 82, 156, 0.38), transparent 70%),
        linear-gradient(125deg, #071324 0%, #0e223d 48%, #1d3550 100%);
      color: #ffffff;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: clamp(28px, 4vw, 52px) clamp(32px, 5.2vw, 76px);
      isolation: isolate;
    }

    /* 内置极简建筑光影线条（无自定义背景图时呈现层次感） */
    .dsh-login-hero::before {
      content: "";
      position: absolute;
      inset: 0;
      z-index: 1;
      pointer-events: none;
      background:
        linear-gradient(90deg, rgba(6, 17, 34, 0.72) 0%, rgba(10, 25, 47, 0.38) 56%, rgba(12, 28, 52, 0.24) 100%),
        repeating-linear-gradient(
          90deg,
          transparent 0,
          transparent 148px,
          rgba(255, 255, 255, 0.025) 148px,
          rgba(255, 255, 255, 0.025) 149px
        );
    }

    .dsh-login-hero::after {
      content: "";
      position: absolute;
      inset: 0;
      z-index: 2;
      pointer-events: none;
      background: linear-gradient(180deg, rgba(6, 16, 32, 0.32) 0%, transparent 28%, transparent 70%, rgba(5, 13, 26, 0.52) 100%);
    }

    .dsh-login-hero-bg-img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      z-index: 0;
      filter: saturate(0.85) brightness(0.76);
      transform: scale(1.01);
    }

    .dsh-login-brand,
    .dsh-login-hero-body,
    .dsh-login-hero-meta {
      position: relative;
      z-index: 3;
    }

    .dsh-login-brand {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .dsh-login-logo {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .dsh-login-logo-img {
      height: 30px;
      width: auto;
      max-width: 156px;
      object-fit: contain;
      display: block;
    }

    .dsh-login-logo-fallback {
      width: 34px;
      height: 34px;
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.12);
      border: 1px solid rgba(255, 255, 255, 0.18);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      color: #ffffff;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    .dsh-login-brand-name {
      font-size: 17px;
      font-weight: 700;
      letter-spacing: 0.04em;
      color: #ffffff;
      line-height: 1.2;
    }

    .dsh-login-hero-body {
      max-width: 580px;
      margin: auto 0;
      padding: 40px 0 28px;
    }

    .dsh-login-kicker {
      margin: 0 0 18px;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: #60a5fa;
    }

    .dsh-login-hero-title {
      margin: 0 0 22px;
      font-size: clamp(2rem, 1.35rem + 2.1vw, 3.15rem);
      font-weight: 700;
      line-height: 1.25;
      letter-spacing: -0.015em;
      color: #ffffff;
    }

    .dsh-login-hero-desc {
      margin: 0;
      font-size: 14px;
      line-height: 1.78;
      color: rgba(226, 232, 240, 0.78);
      max-width: 500px;
    }

    .dsh-login-hero-meta {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 24px;
      max-width: 540px;
      padding-top: 22px;
      border-top: 1px solid rgba(255, 255, 255, 0.14);
    }

    .dsh-login-meta-item {
      display: flex;
      flex-direction: column;
      gap: 5px;
    }

    .dsh-login-meta-label {
      font-size: 11.5px;
      color: rgba(203, 213, 225, 0.62);
      letter-spacing: 0.02em;
    }

    .dsh-login-meta-value {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      font-size: 13.5px;
      font-weight: 600;
      color: rgba(255, 255, 255, 0.94);
    }

    .dsh-status-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #34d399;
      box-shadow: 0 0 0 3px rgba(52, 211, 153, 0.22);
      flex-shrink: 0;
    }

    /* ===== 右侧登录表单区 ===== */
    .dsh-login-card {
      position: relative;
      background: var(--dsh-login-card-bg);
      border-left: 1px solid var(--dsh-login-card-border);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      align-items: center;
      padding: 28px clamp(28px, 4vw, 56px) 22px;
      min-height: 100dvh;
    }

    .dsh-login-top-bar {
      width: 100%;
      display: flex;
      justify-content: flex-end;
      min-height: 24px;
    }

    .dsh-login-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      padding: 4px 10px;
      border-radius: 999px;
      background: var(--dsh-login-accent-soft);
      color: var(--dsh-login-accent);
      font-weight: 500;
    }

    .dsh-login-panel-inner {
      width: 100%;
      max-width: 340px;
      margin: auto 0;
      padding: 16px 0 24px;
    }

    .dsh-login-accent-bar {
      width: 24px;
      height: 2.5px;
      border-radius: 2px;
      background: var(--dsh-login-accent);
      margin-bottom: 14px;
    }

    .dsh-login-greeting {
      margin: 0;
      font-size: 13px;
      color: var(--dsh-login-muted);
      font-weight: 400;
    }

    .dsh-login-title {
      margin: 5px 0 8px;
      font-size: 24px;
      font-weight: 700;
      letter-spacing: -0.015em;
      line-height: 1.25;
      color: var(--dsh-login-text);
    }

    .dsh-login-subtitle {
      margin: 0 0 28px;
      font-size: 13px;
      color: var(--dsh-login-muted);
      line-height: 1.55;
    }

    .dsh-login-error {
      display: none;
      margin-bottom: 16px;
      padding: 10px 12px;
      border-radius: var(--dsh-login-radius);
      background: var(--dsh-login-danger-bg);
      border: 1px solid var(--dsh-login-danger-border);
      color: var(--dsh-login-danger);
      font-size: 13px;
      line-height: 1.45;
    }
    .dsh-login-error.visible { display: block; }

    .dsh-login-form {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .dsh-login-field {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .dsh-login-label {
      font-size: 12.5px;
      font-weight: 500;
      color: var(--dsh-login-text);
    }

    .dsh-login-input-wrap {
      position: relative;
      display: flex;
      align-items: center;
    }

    .dsh-login-input-icon {
      position: absolute;
      left: 13px;
      color: var(--dsh-login-subtle);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      pointer-events: none;
    }

    .dsh-login-input {
      width: 100%;
      height: 44px;
      padding: 0 13px;
      border: 1px solid var(--dsh-login-input-border);
      border-radius: var(--dsh-login-radius);
      background: var(--dsh-login-input-bg);
      color: var(--dsh-login-text);
      font-size: 14px;
      outline: none;
      transition: border-color 0.16s ease, box-shadow 0.16s ease, background-color 0.16s ease;
    }

    .dsh-login-input-with-icon {
      padding-left: 38px;
    }

    .dsh-login-input-pwd {
      padding-right: 40px;
    }

    .dsh-login-input::placeholder {
      color: var(--dsh-login-subtle);
    }

    .dsh-login-input:focus {
      border-color: var(--dsh-login-input-focus);
      background: var(--dsh-login-input-bg-focus);
      box-shadow: 0 0 0 3px rgba(21, 101, 192, 0.12);
    }

    .dsh-login-eye {
      position: absolute;
      right: 6px;
      width: 30px;
      height: 30px;
      border: none;
      border-radius: 5px;
      background: transparent;
      color: var(--dsh-login-subtle);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: color 0.15s ease, background-color 0.15s ease;
    }

    .dsh-login-eye:hover {
      color: var(--dsh-login-text);
      background: rgba(128, 128, 128, 0.1);
    }

    .dsh-login-options {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-top: -2px;
    }

    .dsh-login-remember {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      font-size: 12.5px;
      color: var(--dsh-login-muted);
      cursor: pointer;
      user-select: none;
    }

    .dsh-login-remember input {
      width: 14px;
      height: 14px;
      margin: 0;
      accent-color: var(--dsh-login-accent);
      cursor: pointer;
    }

    .dsh-login-submit {
      width: 100%;
      height: 44px;
      margin-top: 6px;
      border: none;
      border-radius: var(--dsh-login-radius);
      background: var(--dsh-login-accent);
      color: var(--dsh-login-accent-text);
      font-size: 14.5px;
      font-weight: 600;
      letter-spacing: 0.04em;
      cursor: pointer;
      transition: background-color 0.16s ease, transform 0.1s ease, opacity 0.16s ease;
    }

    .dsh-login-submit:hover:not(:disabled) {
      background: var(--dsh-login-accent-hover);
    }

    .dsh-login-submit:active:not(:disabled) {
      transform: scale(0.992);
    }

    .dsh-login-submit:disabled {
      opacity: 0.62;
      cursor: not-allowed;
    }

    .dsh-login-footer {
      margin: 0;
      padding: 12px 8px 0;
      font-size: 11.5px;
      color: var(--dsh-login-subtle);
      text-align: center;
      line-height: 1.6;
    }

    @media (max-width: 860px) {
      .dsh-login-shell {
        grid-template-columns: 1fr;
        grid-template-rows: auto 1fr;
      }

      .dsh-login-hero {
        padding: 22px 24px 24px;
        gap: 14px;
      }

      .dsh-login-hero-body {
        padding: 4px 0 0;
      }

      .dsh-login-kicker {
        margin-bottom: 8px;
        font-size: 11px;
      }

      .dsh-login-hero-title {
        font-size: clamp(1.35rem, 1.05rem + 2vw, 1.85rem);
        margin-bottom: 0;
      }

      .dsh-login-hero-desc,
      .dsh-login-hero-meta {
        display: none;
      }

      .dsh-login-card {
        min-height: auto;
        border-left: none;
        padding: 28px 24px 24px;
      }

      .dsh-login-top-bar {
        display: none;
      }
    }
  </style>
  ${cfg.customCss ? `<style id="dsh-custom-css">\n${cfg.customCss}\n  </style>` : ''}
</head>
<body class="dsh-login-page" data-theme="${escapeHtml(cfg.theme)}" data-mode="${needsBootstrap ? 'bootstrap' : 'login'}">
  <div class="dsh-login-shell">
    <section class="dsh-login-hero" aria-label="品牌介绍">
      ${heroBgHtml}
      <header class="dsh-login-brand">
        <div class="dsh-login-logo">${logoHtml}</div>
        <span class="dsh-login-brand-name">${escapeHtml(cfg.brandName)}</span>
      </header>

      <div class="dsh-login-hero-body">
        ${cfg.heroKicker ? `<p class="dsh-login-kicker">${escapeHtml(cfg.heroKicker)}</p>` : ''}
        ${cfg.heroTitle ? `<h2 class="dsh-login-hero-title">${formatMultilineHtml(cfg.heroTitle)}</h2>` : ''}
        ${cfg.heroDesc ? `<p class="dsh-login-hero-desc">${escapeHtml(cfg.heroDesc)}</p>` : ''}
      </div>

      <div class="dsh-login-hero-meta">
        <div class="dsh-login-meta-item">
          <span class="dsh-login-meta-label">多租户隔离</span>
          <span class="dsh-login-meta-value">独立工作区</span>
        </div>
        <div class="dsh-login-meta-item">
          <span class="dsh-login-meta-label">权限管控</span>
          <span class="dsh-login-meta-value">精细授权</span>
        </div>
        <div class="dsh-login-meta-item">
          <span class="dsh-login-meta-label">服务状态</span>
          <span class="dsh-login-meta-value"><span class="dsh-status-dot" aria-hidden="true"></span>运行正常</span>
        </div>
      </div>
    </section>

    <main class="dsh-login-card">
      <div class="dsh-login-top-bar">
        ${needsBootstrap ? '<span class="dsh-login-badge">首次初始化</span>' : ''}
      </div>

      <div class="dsh-login-panel-inner">
        <div class="dsh-login-accent-bar" aria-hidden="true"></div>
        <p class="dsh-login-greeting">${escapeHtml(greetingText)}</p>
        <h1 class="dsh-login-title">${escapeHtml(formTitle)}</h1>
        ${formSubtitle ? `<p class="dsh-login-subtitle">${escapeHtml(formSubtitle)}</p>` : ''}

        <div id="errorBox" class="dsh-login-error" role="alert"></div>

        <form id="authForm" class="dsh-login-form" autocomplete="on">
          <div class="dsh-login-field" data-field="username">
            <label class="dsh-login-label${needsBootstrap ? '' : ' dsh-sr-only'}" for="username">${needsBootstrap ? '管理员用户名' : '账号'}</label>
            <div class="dsh-login-input-wrap">
              <span class="dsh-login-input-icon" aria-hidden="true">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M20 21a8 8 0 0 0-16 0"/>
                  <circle cx="12" cy="7" r="4"/>
                </svg>
              </span>
              <input
                id="username"
                name="username"
                class="dsh-login-input dsh-login-input-with-icon"
                type="text"
                required
                minlength="2"
                maxlength="48"
                autocomplete="username"
                spellcheck="false"
                autocorrect="off"
                autocapitalize="none"
                enterkeyhint="next"
                placeholder="${needsBootstrap ? '例如 admin' : '账号'}"
              />
            </div>
          </div>
          ${
            needsBootstrap
              ? `<div class="dsh-login-field" data-field="displayName">
            <label class="dsh-login-label" for="displayName">显示名称（可选）</label>
            <input id="displayName" name="displayName" class="dsh-login-input" type="text" maxlength="64" autocomplete="name" enterkeyhint="next" placeholder="系统管理员" />
          </div>`
              : ''
          }
          <div class="dsh-login-field" data-field="password">
            <label class="dsh-login-label${needsBootstrap ? '' : ' dsh-sr-only'}" for="password">密码</label>
            <div class="dsh-login-input-wrap">
              <span class="dsh-login-input-icon" aria-hidden="true">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="4" y="11" width="16" height="10" rx="2"/>
                  <path d="M8 11V7a4 4 0 0 1 8 0v4"/>
                </svg>
              </span>
              <input
                id="password"
                name="password"
                class="dsh-login-input dsh-login-input-with-icon dsh-login-input-pwd"
                type="password"
                required
                minlength="6"
                autocomplete="${needsBootstrap ? 'new-password' : 'current-password'}"
                enterkeyhint="${needsBootstrap ? 'next' : 'done'}"
                placeholder="${needsBootstrap ? '至少 6 位字符' : '密码'}"
              />
              <button type="button" id="togglePwdBtn" class="dsh-login-eye" aria-label="显示或隐藏密码" aria-pressed="false" title="显示/隐藏密码">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/>
                  <circle cx="12" cy="12" r="3"/>
                </svg>
              </button>
            </div>
          </div>
          ${
            needsBootstrap
              ? `<div class="dsh-login-field" data-field="confirmPassword">
            <label class="dsh-login-label" for="confirmPassword">确认密码</label>
            <input id="confirmPassword" name="confirmPassword" class="dsh-login-input" type="password" required minlength="6" autocomplete="new-password" enterkeyhint="done" placeholder="再次输入密码" />
          </div>`
              : `<div class="dsh-login-options">
            <label class="dsh-login-remember">
              <input type="checkbox" id="rememberUser" />
              <span>记住账号</span>
            </label>
          </div>`
          }
          <button id="submitBtn" class="dsh-login-submit" type="submit">${escapeHtml(submitText)}</button>
        </form>
      </div>

      ${footerText ? `<p class="dsh-login-footer">${escapeHtml(footerText)}</p>` : '<div></div>'}
    </main>
  </div>

  <script>
    (function () {
      var isBootstrap = ${needsBootstrap ? 'true' : 'false'};
      var isPreview = ${preview ? 'true' : 'false'};
      var REMEMBER_KEY = 'dsh-multi-tenancy:remember-username';
      var form = document.getElementById('authForm');
      var errorBox = document.getElementById('errorBox');
      var submitBtn = document.getElementById('submitBtn');
      var userInput = document.getElementById('username');
      var pwdInput = document.getElementById('password');
      var togglePwdBtn = document.getElementById('togglePwdBtn');
      var rememberChk = document.getElementById('rememberUser');
      var defaultSubmitText = submitBtn ? submitBtn.textContent : '登录';

      if (!isBootstrap && !isPreview && userInput && rememberChk) {
        try {
          var savedUser = window.localStorage.getItem(REMEMBER_KEY);
          if (savedUser) {
            userInput.value = savedUser;
            rememberChk.checked = true;
          }
        } catch (e) {}
      }

      if (togglePwdBtn && pwdInput) {
        togglePwdBtn.addEventListener('click', function () {
          var showing = pwdInput.type === 'text';
          pwdInput.type = showing ? 'password' : 'text';
          togglePwdBtn.setAttribute('aria-pressed', showing ? 'false' : 'true');
        });
      }

      function showError(msg) {
        errorBox.textContent = msg;
        errorBox.classList.add('visible');
      }

      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        errorBox.classList.remove('visible');
        if (isPreview) {
          showError('当前为登录页预览模式，提交已拦截。');
          return;
        }

        var username = userInput.value.trim();
        var password = pwdInput.value;

        if (isBootstrap) {
          var confirmPassword = document.getElementById('confirmPassword').value;
          if (password !== confirmPassword) {
            showError('两次输入的密码不一致');
            return;
          }
        }

        submitBtn.disabled = true;
        submitBtn.textContent = isBootstrap ? '正在初始化…' : '正在登录…';
        try {
          var endpoint = isBootstrap
            ? '/plugins/dsh-multi-tenancy/auth/bootstrap'
            : '/plugins/dsh-multi-tenancy/auth/login';
          var payload = { username: username, password: password };
          if (isBootstrap) {
            payload.displayName = document.getElementById('displayName').value.trim();
          }
          var res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(payload)
          });
          var data = await res.json().catch(function () { return {}; });
          if (!res.ok || !data.ok) {
            showError(data.error || '操作失败，请检查账号密码');
            submitBtn.disabled = false;
            submitBtn.textContent = defaultSubmitText;
            return;
          }
          if (!isBootstrap && rememberChk) {
            try {
              if (rememberChk.checked && username) {
                window.localStorage.setItem(REMEMBER_KEY, username);
              } else {
                window.localStorage.removeItem(REMEMBER_KEY);
              }
            } catch (e) {}
          }
          window.location.replace('/');
        } catch (err) {
          showError('网络请求失败，请稍后重试');
          submitBtn.disabled = false;
          submitBtn.textContent = defaultSubmitText;
        }
      });
    })();
  </script>
</body>
</html>`
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}
