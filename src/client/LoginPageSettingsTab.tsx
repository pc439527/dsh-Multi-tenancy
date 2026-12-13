import { useEffect, useMemo, useState } from 'react'
import { renderLoginPageHtml } from '../auth/login-page.ts'
import { DEFAULT_LOGIN_PAGE_CONFIG } from '../store/types.ts'
import { isDesktopTransport, saveLoginPageConfig, type LoginPageConfig, type LoginPageTheme } from './api.ts'
import styles from './styles.module.css'

interface LoginPageSettingsTabProps {
  initialConfig: LoginPageConfig
  onSaved: (saved: LoginPageConfig) => void
  onError: (msg: string) => void
  onNotice: (msg: string) => void
}

const CSS_PRESETS: Array<{ label: string; theme?: LoginPageTheme; css: string }> = [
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
]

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
]

export function LoginPageSettingsTab({
  initialConfig,
  onSaved,
  onError,
  onNotice,
}: LoginPageSettingsTabProps) {
  const [draft, setDraft] = useState<LoginPageConfig>(initialConfig)
  const [saving, setSaving] = useState(false)
  const [showRef, setShowRef] = useState(false)
  const [previewMode, setPreviewMode] = useState<'login' | 'bootstrap'>('login')

  useEffect(() => {
    setDraft(initialConfig)
  }, [initialConfig])

  const previewHtml = useMemo(
    () =>
      renderLoginPageHtml({
        needsBootstrap: previewMode === 'bootstrap',
        loginPage: draft,
        preview: true,
      }),
    [draft, previewMode],
  )

  const cssBytes = useMemo(() => new TextEncoder().encode(draft.customCss).length, [draft.customCss])

  const handleCssKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Tab') return
    e.preventDefault()
    const target = e.currentTarget
    const start = target.selectionStart
    const end = target.selectionEnd
    const next = `${draft.customCss.slice(0, start)}  ${draft.customCss.slice(end)}`
    setDraft({ ...draft, customCss: next })
    window.requestAnimationFrame(() => {
      target.selectionStart = start + 2
      target.selectionEnd = start + 2
    })
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      const saved = await saveLoginPageConfig(draft)
      onSaved(saved)
      onNotice('登录页配置已保存并立即生效')
    } catch (err) {
      onError(err instanceof Error ? err.message : '保存登录页配置失败')
    } finally {
      setSaving(false)
    }
  }

  const handleReset = async () => {
    if (!window.confirm('确认恢复默认登录页配置并清空自定义 CSS？')) return
    setSaving(true)
    try {
      const saved = await saveLoginPageConfig({ ...DEFAULT_LOGIN_PAGE_CONFIG })
      setDraft(saved)
      onSaved(saved)
      onNotice('已恢复默认登录页样式')
    } catch (err) {
      onError(err instanceof Error ? err.message : '重置登录页配置失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={styles.loginConfigSplit}>
      {/* 左侧配置表单 */}
      <div className={styles.wbDetailCard}>
        <div className={styles.headerRow} style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
          <div style={{ minWidth: 0 }}>
            <h3 className={styles.title}>登录页外观与自定义 CSS</h3>
            <p className={styles.subtitle}>固定保留核心登录字段，可自由定制文案、主题与 CSS。</p>
          </div>
          <div className={styles.btnRow} style={{ flexWrap: 'nowrap', flexShrink: 0 }}>
            <button type="button" className={styles.btn} onClick={() => void handleReset()} disabled={saving}>
              恢复默认
            </button>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnPrimary}`}
              onClick={() => void handleSave()}
              disabled={saving}
            >
              {saving ? '保存中…' : '保存配置'}
            </button>
          </div>
        </div>

        {/* 基础文案与主题 */}
        <div className={styles.gridTwo}>
          <div className={styles.field}>
            <label>主标题</label>
            <input
              className={styles.input}
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              placeholder={DEFAULT_LOGIN_PAGE_CONFIG.title}
              maxLength={80}
            />
          </div>
          <div className={styles.field}>
            <label>副标题</label>
            <input
              className={styles.input}
              value={draft.subtitle}
              onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })}
              placeholder={DEFAULT_LOGIN_PAGE_CONFIG.subtitle}
              maxLength={160}
            />
          </div>
          <div className={styles.field}>
            <label>登录按钮文案</label>
            <input
              className={styles.input}
              value={draft.submitLabel}
              onChange={(e) => setDraft({ ...draft, submitLabel: e.target.value })}
              placeholder={DEFAULT_LOGIN_PAGE_CONFIG.submitLabel}
              maxLength={40}
            />
          </div>
          <div className={styles.field}>
            <label>预设基础主题</label>
            <select
              className={styles.select}
              value={draft.theme}
              onChange={(e) => setDraft({ ...draft, theme: e.target.value as LoginPageTheme })}
            >
              <option value="obsidian">深邃暗黑（默认）</option>
              <option value="minimal-light">极简浅色</option>
              <option value="auto">跟随系统明暗</option>
            </select>
          </div>
        </div>

        <div className={styles.field}>
          <label>自定义 Logo 图片地址（可选，支持 https://、站内路径 / 或 data:image/...）</label>
          <input
            className={styles.input}
            value={draft.logoUrl}
            onChange={(e) => setDraft({ ...draft, logoUrl: e.target.value })}
            placeholder="留空则使用内置矢量徽标"
          />
        </div>

        <div className={styles.field}>
          <label>底部提示文案</label>
          <input
            className={styles.input}
            value={draft.footerHint}
            onChange={(e) => setDraft({ ...draft, footerHint: e.target.value })}
            placeholder={DEFAULT_LOGIN_PAGE_CONFIG.footerHint}
            maxLength={240}
          />
        </div>

        {/* 自定义 CSS 区域 */}
        <div className={styles.wbSection}>
          <div className={styles.headerRow}>
            <div>
              <h4 className={styles.wbSectionTitle}>自定义 CSS</h4>
              <span className={styles.subtitle}>注入在默认样式表之后，支持覆盖 CSS 变量或任意 .dsh-login-* 选择器</span>
            </div>
            <div className={styles.btnRow}>
              {CSS_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className={styles.btn}
                  onClick={() =>
                    setDraft({
                      ...draft,
                      ...(preset.theme ? { theme: preset.theme } : {}),
                      customCss: preset.css,
                    })
                  }
                >
                  {preset.label}
                </button>
              ))}
              {draft.customCss && (
                <button
                  type="button"
                  className={styles.btn}
                  onClick={() => setDraft({ ...draft, customCss: '' })}
                >
                  清空 CSS
                </button>
              )}
            </div>
          </div>

          <textarea
            className={`${styles.textarea} ${styles.codeArea}`}
            value={draft.customCss}
            onChange={(e) => setDraft({ ...draft, customCss: e.target.value })}
            onKeyDown={handleCssKeyDown}
            placeholder={`/* 示例：通过 CSS 变量或类名自定义登录页（支持 Tab 缩进） */\n:root {\n  --dsh-login-accent: #4d6bfe;\n  --dsh-login-radius: 18px;\n}\n.dsh-login-card {\n  max-width: 420px;\n}`}
            spellCheck={false}
          />
          <div className={styles.headerRow}>
            <span className={styles.subtitle}>支持 Tab 键插入 2 空格缩进；保存时自动过滤非法闭合标签</span>
            <span className={styles.mono}>{(cssBytes / 1024).toFixed(1)} / 64.0 KB</span>
          </div>
        </div>

        {/* 固定登录字段与选择器参考 */}
        <div className={styles.wbSection}>
          <div className={styles.headerRow}>
            <span className={styles.wbSectionTitle}>固定登录字段与 CSS 选择器速查</span>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnGhost}`}
              onClick={() => setShowRef((v) => !v)}
            >
              {showRef ? '收起' : '展开速查表'}
            </button>
          </div>
          {showRef && (
            <table className={styles.selectorTable}>
              <thead>
                <tr>
                  <th>选择器 / 固定字段</th>
                  <th>说明</th>
                </tr>
              </thead>
              <tbody>
                {FIXED_FIELDS_REF.map((row) => (
                  <tr key={row.selector}>
                    <td className={styles.mono}>{row.selector}</td>
                    <td>{row.desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* 右侧实时预览 */}
      <div className={styles.previewShell}>
        <div className={styles.previewTopBar}>
          <div className={styles.previewDots} aria-hidden="true">
            <span className={styles.previewDot} />
            <span className={styles.previewDot} />
            <span className={styles.previewDot} />
          </div>
          <div className={styles.btnRow} style={{ gap: 6 }}>
            <button
              type="button"
              className={`${styles.filterPill} ${previewMode === 'login' ? styles.filterPillActive : ''}`}
              style={{ height: 22, fontSize: 11 }}
              onClick={() => setPreviewMode('login')}
            >
              登录态
            </button>
            <button
              type="button"
              className={`${styles.filterPill} ${previewMode === 'bootstrap' ? styles.filterPillActive : ''}`}
              style={{ height: 22, fontSize: 11 }}
              onClick={() => setPreviewMode('bootstrap')}
            >
              初始化态
            </button>
          </div>
          {!isDesktopTransport() ? (
            <a
              href="/login?preview=1"
              target="_blank"
              rel="noreferrer"
              className={styles.btn}
              style={{ textDecoration: 'none', height: 24, fontSize: 11 }}
            >
              新标签页打开
            </a>
          ) : (
            <span className={styles.subtitle}>Desktop 预览</span>
          )}
        </div>
        <iframe
          title="登录页实时预览"
          className={styles.previewFrame}
          sandbox="allow-scripts"
          srcDoc={previewHtml}
        />
      </div>
    </div>
  )
}
