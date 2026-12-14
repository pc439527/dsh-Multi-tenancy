import { useEffect, useMemo, useRef, useState } from 'react'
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
]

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
]

const DESKTOP_PREVIEW_WIDTH = 1160
const DESKTOP_PREVIEW_HEIGHT = 680

export function LoginPageSettingsTab({
  initialConfig,
  onSaved,
  onError,
  onNotice,
}: LoginPageSettingsTabProps) {
  const [draft, setDraft] = useState<LoginPageConfig>(() => ({
    ...DEFAULT_LOGIN_PAGE_CONFIG,
    ...initialConfig,
  }))
  const [saving, setSaving] = useState(false)
  const [showRef, setShowRef] = useState(false)
  const [previewMode, setPreviewMode] = useState<'login' | 'bootstrap'>('login')
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'compact'>('desktop')
  const previewContainerRef = useRef<HTMLDivElement | null>(null)
  const [previewScale, setPreviewScale] = useState(0.5)

  useEffect(() => {
    setDraft({ ...DEFAULT_LOGIN_PAGE_CONFIG, ...initialConfig })
  }, [initialConfig])

  useEffect(() => {
    const el = previewContainerRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const update = () => {
      const width = el.clientWidth
      if (width > 0) {
        setPreviewScale(Math.min(1, width / DESKTOP_PREVIEW_WIDTH))
      }
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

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
            <h3 className={styles.title}>登录页外观与品牌定制</h3>
            <p className={styles.subtitle}>自定义品牌名称、Logo 地址、左侧视觉文案、背景图与 CSS 样式。</p>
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

        {/* 品牌与左侧视觉区 */}
        <div className={styles.wbSection} style={{ marginTop: 0, paddingTop: 0, borderTop: 'none' }}>
          <h4 className={styles.wbSectionTitle}>品牌标识与左侧视觉区</h4>
          <div className={styles.gridTwo}>
            <div className={styles.field}>
              <label>左上角品牌名称</label>
              <input
                className={styles.input}
                value={draft.brandName}
                onChange={(e) => setDraft({ ...draft, brandName: e.target.value })}
                placeholder="例如 LEOCH CRM"
                maxLength={80}
              />
            </div>
            <div className={styles.field}>
              <label>左侧英文眉标</label>
              <input
                className={styles.input}
                value={draft.heroKicker}
                onChange={(e) => setDraft({ ...draft, heroKicker: e.target.value })}
                placeholder={DEFAULT_LOGIN_PAGE_CONFIG.heroKicker}
                maxLength={80}
              />
            </div>
          </div>

          <div className={styles.field}>
            <label>品牌图标 Logo 地址（支持 https://、站内路径 / 或 data:image/...）</label>
            <input
              className={styles.input}
              value={draft.logoUrl}
              onChange={(e) => setDraft({ ...draft, logoUrl: e.target.value })}
              placeholder="输入图片地址，留空则使用内置矢量徽标"
            />
          </div>

          <div className={styles.field}>
            <label>左侧主宣传标语（支持回车换行）</label>
            <textarea
              className={styles.textarea}
              rows={2}
              style={{ minHeight: 62 }}
              value={draft.heroTitle}
              onChange={(e) => setDraft({ ...draft, heroTitle: e.target.value })}
              placeholder={DEFAULT_LOGIN_PAGE_CONFIG.heroTitle}
              maxLength={120}
            />
          </div>

          <div className={styles.field}>
            <label>左侧描述文案</label>
            <input
              className={styles.input}
              value={draft.heroDesc}
              onChange={(e) => setDraft({ ...draft, heroDesc: e.target.value })}
              placeholder={DEFAULT_LOGIN_PAGE_CONFIG.heroDesc}
              maxLength={240}
            />
          </div>

          <div className={styles.field}>
            <label>左侧背景图地址（可选，留空使用内置深蓝光影背景）</label>
            <input
              className={styles.input}
              value={draft.backgroundImageUrl}
              onChange={(e) => setDraft({ ...draft, backgroundImageUrl: e.target.value })}
              placeholder="支持 https://、站内路径 / 或 data:image/..."
            />
          </div>
        </div>

        {/* 右侧表单区文案与主题 */}
        <div className={styles.wbSection}>
          <h4 className={styles.wbSectionTitle}>右侧登录表单区</h4>
          <div className={styles.gridTwo}>
            <div className={styles.field}>
              <label>表单主标题</label>
              <input
                className={styles.input}
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="例如 CRM / 工作台"
                maxLength={80}
              />
            </div>
            <div className={styles.field}>
              <label>表单副标题</label>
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
              <label>右侧面板主题</label>
              <select
                className={styles.select}
                value={draft.theme}
                onChange={(e) => setDraft({ ...draft, theme: e.target.value as LoginPageTheme })}
              >
                <option value="minimal-light">商务浅色（默认）</option>
                <option value="obsidian">深邃暗黑</option>
                <option value="auto">跟随系统明暗</option>
              </select>
            </div>
          </div>

          <div className={styles.field}>
            <label>底部版权 / 提示文案</label>
            <input
              className={styles.input}
              value={draft.footerHint}
              onChange={(e) => setDraft({ ...draft, footerHint: e.target.value })}
              placeholder={DEFAULT_LOGIN_PAGE_CONFIG.footerHint}
              maxLength={240}
            />
          </div>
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
            placeholder={`/* 示例：通过 CSS 变量或类名自定义登录页（支持 Tab 缩进） */\n:root {\n  --dsh-login-accent: #1565c0;\n  --dsh-login-radius: 6px;\n}`}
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
            <button
              type="button"
              className={`${styles.filterPill} ${previewViewport === 'desktop' ? styles.filterPillActive : ''}`}
              style={{ height: 22, fontSize: 11 }}
              onClick={() => setPreviewViewport('desktop')}
            >
              桌面分栏
            </button>
            <button
              type="button"
              className={`${styles.filterPill} ${previewViewport === 'compact' ? styles.filterPillActive : ''}`}
              style={{ height: 22, fontSize: 11 }}
              onClick={() => setPreviewViewport('compact')}
            >
              窄屏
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
        <div
          ref={previewContainerRef}
          className={styles.previewStage}
          style={
            previewViewport === 'desktop'
              ? { height: Math.round(DESKTOP_PREVIEW_HEIGHT * previewScale) }
              : { height: 600 }
          }
        >
          <iframe
            title="登录页实时预览"
            className={previewViewport === 'desktop' ? styles.previewFrameDesktop : styles.previewFrame}
            style={
              previewViewport === 'desktop'
                ? {
                    width: DESKTOP_PREVIEW_WIDTH,
                    height: DESKTOP_PREVIEW_HEIGHT,
                    transform: `scale(${previewScale})`,
                  }
                : undefined
            }
            sandbox="allow-scripts"
            srcDoc={previewHtml}
          />
        </div>
      </div>
    </div>
  )
}
