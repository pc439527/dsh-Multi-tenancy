/**
 * 自包含独立登录页与首次初始化管理员向导 HTML（零外部 CDN 依赖，适用于公司内网离线环境）。
 */
export function renderLoginPageHtml(options: { needsBootstrap: boolean; title?: string }): string {
  const needsBootstrap = options.needsBootstrap
  const pageTitle = options.title ?? (needsBootstrap ? '初始化管理员 - DeepSeek Harness' : '登录 - DeepSeek Harness')

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(pageTitle)}</title>
  <style>
    :root {
      color-scheme: light dark;
      --bg: #f4f6fb;
      --card: #ffffff;
      --border: #e2e8f0;
      --text: #0f172a;
      --muted: #64748b;
      --primary: #2563eb;
      --primary-hover: #1d4ed8;
      --danger: #dc2626;
      --danger-bg: #fef2f2;
      --input-bg: #ffffff;
      --shadow: 0 20px 45px rgba(15, 23, 42, 0.08);
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #0b1120;
        --card: #111827;
        --border: #1f2937;
        --text: #f8fafc;
        --muted: #94a3b8;
        --primary: #3b82f6;
        --primary-hover: #2563eb;
        --danger: #f87171;
        --danger-bg: rgba(220, 38, 38, 0.14);
        --input-bg: #0f172a;
        --shadow: 0 20px 45px rgba(0, 0, 0, 0.45);
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
      background: radial-gradient(circle at top left, rgba(59, 130, 246, 0.12), transparent 45%), var(--bg);
      color: var(--text);
    }
    .card {
      width: 100%;
      max-width: 410px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 32px 28px;
      box-shadow: var(--shadow);
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 22px;
    }
    .brand-icon {
      width: 40px;
      height: 40px;
      border-radius: 10px;
      background: linear-gradient(135deg, #2563eb, #4f46e5);
      color: #fff;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .brand h1 {
      margin: 0;
      font-size: 18px;
      font-weight: 600;
    }
    .brand p {
      margin: 3px 0 0;
      font-size: 13px;
      color: var(--muted);
    }
    .badge {
      display: inline-block;
      font-size: 12px;
      padding: 3px 8px;
      border-radius: 999px;
      background: rgba(37, 99, 235, 0.12);
      color: var(--primary);
      margin-bottom: 16px;
      font-weight: 500;
    }
    .field {
      margin-bottom: 16px;
    }
    label {
      display: block;
      font-size: 13px;
      font-weight: 500;
      margin-bottom: 6px;
    }
    input {
      width: 100%;
      height: 40px;
      padding: 0 12px;
      border: 1px solid var(--border);
      border-radius: 8px;
      background: var(--input-bg);
      color: var(--text);
      font-size: 14px;
      outline: none;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }
    input:focus {
      border-color: var(--primary);
      box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.15);
    }
    .error {
      display: none;
      margin-bottom: 16px;
      padding: 10px 12px;
      border-radius: 8px;
      background: var(--danger-bg);
      color: var(--danger);
      font-size: 13px;
      line-height: 1.45;
    }
    .error.visible { display: block; }
    button {
      width: 100%;
      height: 42px;
      border: none;
      border-radius: 8px;
      background: var(--primary);
      color: #fff;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.15s ease, opacity 0.15s ease;
    }
    button:hover:not(:disabled) { background: var(--primary-hover); }
    button:disabled { opacity: 0.6; cursor: not-allowed; }
    .hint {
      margin-top: 16px;
      font-size: 12px;
      color: var(--muted);
      text-align: center;
      line-height: 1.5;
    }
  </style>
</head>
<body>
  <main class="card">
    <div class="brand">
      <div class="brand-icon" aria-hidden="true">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 2L4 5v6c0 5.25 3.4 10.15 8 11 4.6-.85 8-5.75 8-11V5l-8-3z"/>
          <circle cx="12" cy="11" r="2.5"/>
        </svg>
      </div>
      <div>
        <h1>DeepSeek Harness</h1>
        <p>${needsBootstrap ? '首次部署 · 初始化系统管理员' : '企业多租户统一工作台'}</p>
      </div>
    </div>

    ${needsBootstrap ? '<div class="badge">首次初始化向导</div>' : ''}
    <div id="errorBox" class="error" role="alert"></div>

    <form id="authForm" autocomplete="on">
      <div class="field">
        <label for="username">${needsBootstrap ? '管理员用户名' : '用户名'}</label>
        <input id="username" name="username" type="text" required minlength="2" maxlength="48" autocomplete="username" placeholder="${needsBootstrap ? '例如 admin' : '请输入用户名'}" />
      </div>
      ${
        needsBootstrap
          ? `<div class="field">
        <label for="displayName">显示名称（可选）</label>
        <input id="displayName" name="displayName" type="text" maxlength="64" placeholder="系统管理员" />
      </div>`
          : ''
      }
      <div class="field">
        <label for="password">密码</label>
        <input id="password" name="password" type="password" required minlength="6" autocomplete="${needsBootstrap ? 'new-password' : 'current-password'}" placeholder="${needsBootstrap ? '至少 6 位字符' : '请输入密码'}" />
      </div>
      ${
        needsBootstrap
          ? `<div class="field">
        <label for="confirmPassword">确认密码</label>
        <input id="confirmPassword" name="confirmPassword" type="password" required minlength="6" autocomplete="new-password" placeholder="再次输入密码" />
      </div>`
          : ''
      }
      <button id="submitBtn" type="submit">${needsBootstrap ? '创建管理员并登录' : '登录'}</button>
    </form>

    <p class="hint">
      ${
        needsBootstrap
          ? '密码将使用 scrypt 加盐哈希保存，不会明文存储。初始化完成后可在设置中新增子用户并分配权限。'
          : '如需开通账号、重置密码或调整模型/插件权限，请联系系统管理员。'
      }
    </p>
  </main>

  <script>
    (function () {
      var isBootstrap = ${needsBootstrap ? 'true' : 'false'};
      var form = document.getElementById('authForm');
      var errorBox = document.getElementById('errorBox');
      var submitBtn = document.getElementById('submitBtn');

      function showError(msg) {
        errorBox.textContent = msg;
        errorBox.classList.add('visible');
      }

      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        errorBox.classList.remove('visible');
        var username = document.getElementById('username').value.trim();
        var password = document.getElementById('password').value;

        if (isBootstrap) {
          var confirmPassword = document.getElementById('confirmPassword').value;
          if (password !== confirmPassword) {
            showError('两次输入的密码不一致');
            return;
          }
        }

        submitBtn.disabled = true;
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
            return;
          }
          window.location.replace('/');
        } catch (err) {
          showError('网络请求失败，请稍后重试');
          submitBtn.disabled = false;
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
