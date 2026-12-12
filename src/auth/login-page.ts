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

function sanitizeLogoUrl(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if (/^(https?:\/\/|\/|data:image\/(png|jpeg|jpg|webp|svg\+xml|gif);)/i.test(trimmed)) {
    return trimmed
  }
  return ''
}

/**
 * 自包含独立登录页与首次初始化管理员向导 HTML（零外部 CDN 依赖，适用于公司内网离线环境）。
 *
 * 固定登录核心字段与 DOM 钩子（自定义 CSS 可安全覆盖样式，不会破坏登录流程）：
 * - 页面容器: `body.dsh-login-page` (`data-theme`, `data-mode`)
 * - 外层居中容器: `.dsh-login-shell`
 * - 登录主卡片: `.dsh-login-card`
 * - 品牌头部: `.dsh-login-brand` / `.dsh-login-logo` / `.dsh-login-title` / `.dsh-login-subtitle`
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
    title: options.loginPage?.title?.trim() || DEFAULT_LOGIN_PAGE_CONFIG.title,
    subtitle:
      options.loginPage?.subtitle !== undefined
        ? options.loginPage.subtitle.trim()
        : DEFAULT_LOGIN_PAGE_CONFIG.subtitle,
    submitLabel: options.loginPage?.submitLabel?.trim() || DEFAULT_LOGIN_PAGE_CONFIG.submitLabel,
    footerHint:
      options.loginPage?.footerHint !== undefined
        ? options.loginPage.footerHint.trim()
        : DEFAULT_LOGIN_PAGE_CONFIG.footerHint,
    logoUrl: sanitizeLogoUrl(options.loginPage?.logoUrl ?? ''),
    theme:
      options.loginPage?.theme === 'obsidian' ||
      options.loginPage?.theme === 'minimal-light' ||
      options.loginPage?.theme === 'auto'
        ? options.loginPage.theme
        : DEFAULT_LOGIN_PAGE_CONFIG.theme,
    customCss: sanitizeCustomCss(options.loginPage?.customCss ?? ''),
  }

  const brandTitle = cfg.title
  const brandSubtitle = needsBootstrap ? '首次部署 · 初始化系统管理员' : cfg.subtitle
  const pageTitle = options.title ?? (needsBootstrap ? `初始化管理员 - ${brandTitle}` : `登录 - ${brandTitle}`)
  const submitText = needsBootstrap ? '创建管理员并登录' : cfg.submitLabel
  const footerText = needsBootstrap
    ? '密码将使用 scrypt 加盐哈希保存，不会明文存储。初始化完成后可在控制台新增子用户并分配权限。'
    : cfg.footerHint

  const logoHtml = cfg.logoUrl
    ? `<img src="${escapeHtml(cfg.logoUrl)}" alt="" class="dsh-login-logo-img" />`
    : `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 2.5L4.5 5.5v5.8c0 5 3.2 9.6 7.5 10.7 4.3-1.1 7.5-5.7 7.5-10.7V5.5L12 2.5z"/>
        <circle cx="12" cy="11.2" r="2.4"/>
      </svg>`

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(pageTitle)}</title>
  <style id="dsh-default-css">
    :root {
      --dsh-login-bg: #0b0d12;
      --dsh-login-bg-accent: rgba(77, 107, 254, 0.16);
      --dsh-login-bg-accent-2: rgba(99, 102, 241, 0.08);
      --dsh-login-grid-dot: rgba(255, 255, 255, 0.045);
      --dsh-login-card-bg: rgba(18, 20, 26, 0.88);
      --dsh-login-card-border: rgba(255, 255, 255, 0.09);
      --dsh-login-card-highlight: rgba(255, 255, 255, 0.14);
      --dsh-login-text: #f3f5f8;
      --dsh-login-muted: #8b93a7;
      --dsh-login-input-bg: rgba(255, 255, 255, 0.035);
      --dsh-login-input-border: rgba(255, 255, 255, 0.11);
      --dsh-login-input-focus: #4d6bfe;
      --dsh-login-accent: #4d6bfe;
      --dsh-login-accent-hover: #3b59ec;
      --dsh-login-accent-text: #ffffff;
      --dsh-login-danger: #f87171;
      --dsh-login-danger-bg: rgba(239, 68, 68, 0.12);
      --dsh-login-danger-border: rgba(239, 68, 68, 0.28);
      --dsh-login-radius: 16px;
      --dsh-login-shadow: 0 28px 64px -16px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(255, 255, 255, 0.03);
      color-scheme: dark;
    }

    body[data-theme="minimal-light"] {
      --dsh-login-bg: #f6f7fb;
      --dsh-login-bg-accent: rgba(77, 107, 254, 0.11);
      --dsh-login-bg-accent-2: rgba(59, 130, 246, 0.06);
      --dsh-login-grid-dot: rgba(15, 23, 42, 0.055);
      --dsh-login-card-bg: rgba(255, 255, 255, 0.94);
      --dsh-login-card-border: rgba(15, 23, 42, 0.08);
      --dsh-login-card-highlight: rgba(255, 255, 255, 0.9);
      --dsh-login-text: #0f172a;
      --dsh-login-muted: #64748b;
      --dsh-login-input-bg: #ffffff;
      --dsh-login-input-border: rgba(15, 23, 42, 0.13);
      --dsh-login-input-focus: #4d6bfe;
      --dsh-login-accent: #4d6bfe;
      --dsh-login-accent-hover: #3b59ec;
      --dsh-login-accent-text: #ffffff;
      --dsh-login-danger: #dc2626;
      --dsh-login-danger-bg: #fef2f2;
      --dsh-login-danger-border: rgba(220, 38, 38, 0.22);
      --dsh-login-shadow: 0 24px 56px -16px rgba(15, 23, 42, 0.12), 0 1px 2px rgba(15, 23, 42, 0.04);
      color-scheme: light;
    }

    @media (prefers-color-scheme: light) {
      body[data-theme="auto"] {
        --dsh-login-bg: #f6f7fb;
        --dsh-login-bg-accent: rgba(77, 107, 254, 0.11);
        --dsh-login-bg-accent-2: rgba(59, 130, 246, 0.06);
        --dsh-login-grid-dot: rgba(15, 23, 42, 0.055);
        --dsh-login-card-bg: rgba(255, 255, 255, 0.94);
        --dsh-login-card-border: rgba(15, 23, 42, 0.08);
        --dsh-login-card-highlight: rgba(255, 255, 255, 0.9);
        --dsh-login-text: #0f172a;
        --dsh-login-muted: #64748b;
        --dsh-login-input-bg: #ffffff;
        --dsh-login-input-border: rgba(15, 23, 42, 0.13);
        --dsh-login-danger: #dc2626;
        --dsh-login-danger-bg: #fef2f2;
        --dsh-login-danger-border: rgba(220, 38, 38, 0.22);
        --dsh-login-shadow: 0 24px 56px -16px rgba(15, 23, 42, 0.12), 0 1px 2px rgba(15, 23, 42, 0.04);
        color-scheme: light;
      }
    }

    *, *::before, *::after { box-sizing: border-box; }

    body.dsh-login-page {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 28px 20px;
      font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
      -webkit-font-smoothing: antialiased;
      color: var(--dsh-login-text);
      background-color: var(--dsh-login-bg);
      background-image:
        radial-gradient(640px 380px at 50% -10%, var(--dsh-login-bg-accent), transparent 70%),
        radial-gradient(480px 320px at 85% 95%, var(--dsh-login-bg-accent-2), transparent 72%),
        radial-gradient(var(--dsh-login-grid-dot) 1px, transparent 1px);
      background-size: auto, auto, 24px 24px;
    }

    .dsh-login-shell {
      width: 100%;
      max-width: 400px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .dsh-login-card {
      position: relative;
      width: 100%;
      background: var(--dsh-login-card-bg);
      border: 1px solid var(--dsh-login-card-border);
      border-radius: var(--dsh-login-radius);
      padding: 32px 28px 28px;
      box-shadow: var(--dsh-login-shadow);
      backdrop-filter: blur(18px);
      -webkit-backdrop-filter: blur(18px);
    }

    .dsh-login-card::before {
      content: "";
      position: absolute;
      inset: 0 18px auto 18px;
      height: 1px;
      background: linear-gradient(90deg, transparent, var(--dsh-login-card-highlight), transparent);
      pointer-events: none;
    }

    .dsh-login-brand {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 12px;
      margin-bottom: 26px;
    }

    .dsh-login-logo {
      width: 46px;
      height: 46px;
      border-radius: 12px;
      background: linear-gradient(145deg, var(--dsh-login-accent), #3451d1);
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 10px 24px -8px rgba(77, 107, 254, 0.55);
      overflow: hidden;
      flex-shrink: 0;
    }

    .dsh-login-logo-img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }

    .dsh-login-title {
      margin: 0;
      font-size: 20px;
      font-weight: 600;
      letter-spacing: -0.02em;
      line-height: 1.25;
    }

    .dsh-login-subtitle {
      margin: 4px 0 0;
      font-size: 13px;
      color: var(--dsh-login-muted);
      line-height: 1.5;
    }

    .dsh-login-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      padding: 4px 10px;
      border-radius: 999px;
      background: rgba(77, 107, 254, 0.14);
      color: var(--dsh-login-accent);
      margin: 0 auto 18px;
      font-weight: 500;
    }

    .dsh-login-error {
      display: none;
      margin-bottom: 16px;
      padding: 10px 12px;
      border-radius: 10px;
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
      opacity: 0.9;
    }

    .dsh-login-input-wrap {
      position: relative;
      display: flex;
      align-items: center;
    }

    .dsh-login-input {
      width: 100%;
      height: 42px;
      padding: 0 13px;
      border: 1px solid var(--dsh-login-input-border);
      border-radius: 10px;
      background: var(--dsh-login-input-bg);
      color: var(--dsh-login-text);
      font-size: 14px;
      outline: none;
      transition: border-color 0.16s ease, box-shadow 0.16s ease, background-color 0.16s ease;
    }

    .dsh-login-input::placeholder {
      color: var(--dsh-login-muted);
      opacity: 0.72;
    }

    .dsh-login-input:focus {
      border-color: var(--dsh-login-input-focus);
      box-shadow: 0 0 0 3px rgba(77, 107, 254, 0.18);
    }

    .dsh-login-input-pwd {
      padding-right: 40px;
    }

    .dsh-login-eye {
      position: absolute;
      right: 6px;
      width: 30px;
      height: 30px;
      border: none;
      border-radius: 7px;
      background: transparent;
      color: var(--dsh-login-muted);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: color 0.15s ease, background-color 0.15s ease;
    }

    .dsh-login-eye:hover {
      color: var(--dsh-login-text);
      background: rgba(128, 128, 128, 0.12);
    }

    .dsh-login-submit {
      width: 100%;
      height: 42px;
      margin-top: 4px;
      border: none;
      border-radius: 10px;
      background: var(--dsh-login-accent);
      color: var(--dsh-login-accent-text);
      font-size: 14px;
      font-weight: 600;
      letter-spacing: 0.01em;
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
      opacity: 0.6;
      cursor: not-allowed;
    }

    .dsh-login-footer {
      margin: 0;
      padding: 0 8px;
      font-size: 12px;
      color: var(--dsh-login-muted);
      text-align: center;
      line-height: 1.6;
    }
  </style>
  ${cfg.customCss ? `<style id="dsh-custom-css">\n${cfg.customCss}\n  </style>` : ''}
</head>
<body class="dsh-login-page" data-theme="${escapeHtml(cfg.theme)}" data-mode="${needsBootstrap ? 'bootstrap' : 'login'}">
  <div class="dsh-login-shell">
    <main class="dsh-login-card">
      <div class="dsh-login-brand">
        <div class="dsh-login-logo">${logoHtml}</div>
        <div>
          <h1 class="dsh-login-title">${escapeHtml(brandTitle)}</h1>
          ${brandSubtitle ? `<p class="dsh-login-subtitle">${escapeHtml(brandSubtitle)}</p>` : ''}
        </div>
      </div>

      ${needsBootstrap ? '<div style="text-align:center"><span class="dsh-login-badge">首次初始化向导</span></div>' : ''}
      <div id="errorBox" class="dsh-login-error" role="alert"></div>

      <form id="authForm" class="dsh-login-form" autocomplete="on">
        <div class="dsh-login-field" data-field="username">
          <label class="dsh-login-label" for="username">${needsBootstrap ? '管理员用户名' : '用户名'}</label>
          <input
            id="username"
            name="username"
            class="dsh-login-input"
            type="text"
            required
            minlength="2"
            maxlength="48"
            autocomplete="username"
            placeholder="${needsBootstrap ? '例如 admin' : '请输入用户名'}"
          />
        </div>
        ${
          needsBootstrap
            ? `<div class="dsh-login-field" data-field="displayName">
          <label class="dsh-login-label" for="displayName">显示名称（可选）</label>
          <input id="displayName" name="displayName" class="dsh-login-input" type="text" maxlength="64" placeholder="系统管理员" />
        </div>`
            : ''
        }
        <div class="dsh-login-field" data-field="password">
          <label class="dsh-login-label" for="password">密码</label>
          <div class="dsh-login-input-wrap">
            <input
              id="password"
              name="password"
              class="dsh-login-input dsh-login-input-pwd"
              type="password"
              required
              minlength="6"
              autocomplete="${needsBootstrap ? 'new-password' : 'current-password'}"
              placeholder="${needsBootstrap ? '至少 6 位字符' : '请输入密码'}"
            />
            <button type="button" id="togglePwdBtn" class="dsh-login-eye" aria-label="显示或隐藏密码" title="显示/隐藏密码">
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
          <input id="confirmPassword" name="confirmPassword" class="dsh-login-input" type="password" required minlength="6" autocomplete="new-password" placeholder="再次输入密码" />
        </div>`
            : ''
        }
        <button id="submitBtn" class="dsh-login-submit" type="submit">${escapeHtml(submitText)}</button>
      </form>
    </main>

    ${footerText ? `<p class="dsh-login-footer">${escapeHtml(footerText)}</p>` : ''}
  </div>

  <script>
    (function () {
      var isBootstrap = ${needsBootstrap ? 'true' : 'false'};
      var isPreview = ${preview ? 'true' : 'false'};
      var form = document.getElementById('authForm');
      var errorBox = document.getElementById('errorBox');
      var submitBtn = document.getElementById('submitBtn');
      var pwdInput = document.getElementById('password');
      var togglePwdBtn = document.getElementById('togglePwdBtn');
      var defaultSubmitText = submitBtn ? submitBtn.textContent : '登录';

      if (togglePwdBtn && pwdInput) {
        togglePwdBtn.addEventListener('click', function () {
          var showing = pwdInput.type === 'text';
          pwdInput.type = showing ? 'password' : 'text';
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

        var username = document.getElementById('username').value.trim();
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
