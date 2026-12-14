import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  fetchFeedbackList,
  replyFeedback,
  submitFeedback,
  updateFeedbackStatus,
  type ClientFeedbackItem,
  type FeedbackCategory,
  type FeedbackStatus,
} from './api.ts'
import styles from './styles.module.css'

const CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  bug: '使用问题',
  feature: '功能建议',
  permission: '权限申请',
  other: '其他反馈',
}

const STATUS_META: Record<FeedbackStatus, { label: string; className: string }> = {
  open: { label: '待处理', className: 'fbStatusOpen' },
  replied: { label: '已回复', className: 'fbStatusReplied' },
  closed: { label: '已关闭', className: 'fbStatusClosed' },
}

const MAX_IMAGES = 4
const MAX_IMAGE_BYTES = 5 * 1024 * 1024

function formatDateTime(ts?: number): string {
  if (!ts) return '-'
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('读取图片失败'))
    }
    reader.onerror = () => reject(new Error('读取图片失败'))
    reader.readAsDataURL(file)
  })
}

function StatusBadge({ status }: { status: FeedbackStatus }) {
  const meta = STATUS_META[status] ?? STATUS_META.open
  return <span className={`${styles.fbStatusBadge} ${styles[meta.className]}`}>{meta.label}</span>
}

function ImageLightbox({ src, onClose }: { src: string | null; onClose: () => void }) {
  useEffect(() => {
    if (!src) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [src, onClose])

  if (!src) return null
  return (
    <div className={styles.fbLightbox} role="dialog" aria-modal="true" onClick={onClose}>
      <img
        src={src}
        alt="反馈附图预览"
        className={styles.fbLightboxImg}
        onClick={(e) => e.stopPropagation()}
      />
      <button type="button" className={styles.fbLightboxClose} onClick={onClose} aria-label="关闭大图预览">
        ×
      </button>
    </div>
  )
}

/* ==================== 子用户反馈表单与记录页签 ==================== */

export function SubUserFeedbackTab() {
  const [items, setItems] = useState<ClientFeedbackItem[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [category, setCategory] = useState<FeedbackCategory>('bug')
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [draftImages, setDraftImages] = useState<Array<{ id: string; name: string; dataUrl: string }>>([])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const loadList = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetchFeedbackList()
      setItems(res.items)
      setSelectedId((prev) => {
        if (prev && res.items.some((i) => i.id === prev)) return prev
        return res.items[0]?.id ?? null
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载反馈列表失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadList()
  }, [loadList])

  const appendImageFiles = async (files: FileList | File[]) => {
    setError(null)
    const list = Array.from(files).filter((f) => f.type.startsWith('image/'))
    if (list.length === 0) return
    const remain = MAX_IMAGES - draftImages.length
    if (remain <= 0) {
      setError(`最多上传 ${MAX_IMAGES} 张图片`)
      return
    }
    const next: Array<{ id: string; name: string; dataUrl: string }> = []
    for (const file of list.slice(0, remain)) {
      if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
        setError('仅支持 PNG、JPEG、WebP 或 GIF 图片')
        continue
      }
      if (file.size > MAX_IMAGE_BYTES) {
        setError(`图片「${file.name}」超过 5MB 限制`)
        continue
      }
      try {
        const dataUrl = await readFileAsDataUrl(file)
        next.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name: file.name || '截图', dataUrl })
      } catch {
        setError('读取图片失败，请重试')
      }
    }
    if (next.length > 0) {
      setDraftImages((prev) => [...prev, ...next].slice(0, MAX_IMAGES))
    }
  }

  const handlePaste = (e: React.ClipboardEvent) => {
    const pastedFiles = e.clipboardData?.files
    if (pastedFiles && pastedFiles.length > 0) {
      const imgs = Array.from(pastedFiles).filter((f) => f.type.startsWith('image/'))
      if (imgs.length > 0) {
        e.preventDefault()
        void appendImageFiles(imgs)
      }
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setNotice(null)
    if (!title.trim() || !content.trim()) {
      setError('请填写反馈标题与详细描述')
      return
    }
    setSubmitting(true)
    try {
      const created = await submitFeedback({
        category,
        title: title.trim(),
        content: content.trim(),
        images: draftImages.map((img) => ({ dataUrl: img.dataUrl })),
      })
      setItems((prev) => [created, ...prev])
      setSelectedId(created.id)
      setTitle('')
      setContent('')
      setDraftImages([])
      setNotice('反馈已提交给管理员，可在下方列表查看处理状态与回复。')
    } catch (err) {
      setError(err instanceof Error ? err.message : '提交反馈失败')
    } finally {
      setSubmitting(false)
    }
  }

  const selected = useMemo(() => items.find((i) => i.id === selectedId) ?? null, [items, selectedId])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {error && <div className={styles.bannerError}>{error}</div>}
      {notice && <div className={styles.bannerOk}>{notice}</div>}

      {/* 提交反馈表单 */}
      <form className={styles.card} onSubmit={(e) => void handleSubmit(e)} onPaste={handlePaste}>
        <div className={styles.headerRow} style={{ marginBottom: 12 }}>
          <div>
            <strong style={{ fontSize: 14 }}>提交使用反馈</strong>
            <p className={styles.subtitle} style={{ margin: '2px 0 0' }}>
              遇到问题、需要新功能或权限调整，可图文提交给系统管理员（支持 Ctrl+V 直接粘贴截图）。
            </p>
          </div>
        </div>

        <div className={styles.gridTwo}>
          <div className={styles.field}>
            <label>反馈分类</label>
            <select
              className={styles.select}
              value={category}
              onChange={(e) => setCategory(e.target.value as FeedbackCategory)}
            >
              <option value="bug">使用问题</option>
              <option value="feature">功能建议</option>
              <option value="permission">权限申请</option>
              <option value="other">其他反馈</option>
            </select>
          </div>
          <div className={styles.field}>
            <label>反馈标题 *</label>
            <input
              className={styles.input}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="简要概括遇到的问题或建议"
              maxLength={100}
              required
            />
          </div>
        </div>

        <div className={styles.field} style={{ marginTop: 12 }}>
          <label>详细说明 *</label>
          <textarea
            className={styles.textarea}
            rows={4}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="请描述具体场景、报错信息或期望效果，可在此处直接 Ctrl+V 粘贴截图…"
            maxLength={4000}
            required
          />
        </div>

        <div className={styles.field} style={{ marginTop: 12 }}>
          <div className={styles.headerRow}>
            <label>附图截图（可选，最多 {MAX_IMAGES} 张，单张 ≤ 5MB）</label>
            <button
              type="button"
              className={styles.btn}
              disabled={draftImages.length >= MAX_IMAGES}
              onClick={() => fileInputRef.current?.click()}
            >
              选择图片 ({draftImages.length}/{MAX_IMAGES})
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            multiple
            style={{ display: 'none' }}
            onChange={(e) => {
              if (e.target.files) void appendImageFiles(e.target.files)
              e.target.value = ''
            }}
          />
          {draftImages.length > 0 && (
            <div className={styles.fbThumbGrid}>
              {draftImages.map((img) => (
                <div key={img.id} className={styles.fbThumbItem}>
                  <img
                    src={img.dataUrl}
                    alt={img.name}
                    className={styles.fbThumbImg}
                    onClick={() => setLightboxSrc(img.dataUrl)}
                  />
                  <button
                    type="button"
                    className={styles.fbThumbRemove}
                    onClick={() => setDraftImages((prev) => prev.filter((x) => x.id !== img.id))}
                    aria-label="移除图片"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className={styles.btnRow} style={{ marginTop: 14, justifyContent: 'flex-end' }}>
          <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={submitting}>
            {submitting ? '提交中…' : '提交反馈'}
          </button>
        </div>
      </form>

      {/* 我的反馈列表 + 详情 */}
      <div className={styles.fbSplit}>
        <div className={styles.card} style={{ padding: 0, overflow: 'hidden' }}>
          <div className={styles.fbListHeader}>
            <strong>我的反馈记录 ({items.length})</strong>
            <button type="button" className={styles.btn} onClick={() => void loadList()} disabled={loading}>
              刷新
            </button>
          </div>
          {loading ? (
            <div className={styles.fbEmpty}>加载中…</div>
          ) : items.length === 0 ? (
            <div className={styles.fbEmpty}>暂无提交记录</div>
          ) : (
            <div className={styles.fbList}>
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`${styles.fbListItem} ${selectedId === item.id ? styles.fbListItemActive : ''}`}
                  onClick={() => setSelectedId(item.id)}
                >
                  <div className={styles.fbListRowTop}>
                    <span className={styles.fbListTitle}>{item.title}</span>
                    <StatusBadge status={item.status} />
                  </div>
                  <div className={styles.fbListRowMeta}>
                    <span>{CATEGORY_LABELS[item.category] ?? item.category}</span>
                    {item.images.length > 0 && <span>· {item.images.length} 张附图</span>}
                    <span>· {formatDateTime(item.createdAt)}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className={styles.card}>
          {!selected ? (
            <div className={styles.fbEmpty}>选择左侧任意反馈以查看详情与管理员回复</div>
          ) : (
            <div className={styles.fbDetail}>
              <div className={styles.headerRow} style={{ alignItems: 'flex-start' }}>
                <div>
                  <h4 style={{ margin: 0, fontSize: 15 }}>{selected.title}</h4>
                  <p className={styles.subtitle} style={{ margin: '4px 0 0' }}>
                    {CATEGORY_LABELS[selected.category] ?? selected.category} · 提交于 {formatDateTime(selected.createdAt)}
                  </p>
                </div>
                <StatusBadge status={selected.status} />
              </div>

              <div className={styles.fbContentBox}>{selected.content}</div>

              {selected.images.length > 0 && (
                <div>
                  <div className={styles.subtitle} style={{ marginBottom: 6 }}>
                    附图（点击查看大图）
                  </div>
                  <div className={styles.fbThumbGrid}>
                    {selected.images.map((img) => (
                      <div key={img.id} className={styles.fbThumbItem}>
                        <img
                          src={img.url}
                          alt={img.filename}
                          className={styles.fbThumbImg}
                          onClick={() => setLightboxSrc(img.url)}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selected.adminReply ? (
                <div className={styles.fbReplyBox}>
                  <div className={styles.fbReplyHeader}>
                    <strong>管理员回复</strong>
                    <span className={styles.subtitle}>
                      {selected.adminReplyBy ?? '管理员'} · {formatDateTime(selected.adminReplyAt)}
                    </span>
                  </div>
                  <div className={styles.fbReplyText}>{selected.adminReply}</div>
                </div>
              ) : (
                <div className={styles.subtitle}>
                  {selected.status === 'closed' ? '该反馈已关闭。' : '等待管理员查看与回复…'}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <ImageLightbox src={lightboxSrc} onClose={() => setLightboxSrc(null)} />
    </div>
  )
}

/* ==================== 管理员反馈管理页签 ==================== */

interface AdminFeedbackTabProps {
  onOpenCountChange?: (count: number) => void
  onError: (msg: string) => void
  onNotice: (msg: string) => void
}

export function AdminFeedbackTab({ onOpenCountChange, onError, onNotice }: AdminFeedbackTabProps) {
  const [items, setItems] = useState<ClientFeedbackItem[]>([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState<'all' | FeedbackStatus>('all')
  const [categoryFilter, setCategoryFilter] = useState<'all' | FeedbackCategory>('all')
  const [keyword, setKeyword] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [replyText, setReplyText] = useState('')
  const [busy, setBusy] = useState(false)
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null)

  const syncOpenCount = useCallback(
    (list: ClientFeedbackItem[]) => {
      onOpenCountChange?.(list.filter((i) => i.status === 'open').length)
    },
    [onOpenCountChange],
  )

  const loadList = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetchFeedbackList()
      setItems(res.items)
      syncOpenCount(res.items)
      setSelectedId((prev) => {
        if (prev && res.items.some((i) => i.id === prev)) return prev
        return res.items[0]?.id ?? null
      })
    } catch (err) {
      onError(err instanceof Error ? err.message : '加载用户反馈列表失败')
    } finally {
      setLoading(false)
    }
  }, [onError, syncOpenCount])

  useEffect(() => {
    void loadList()
  }, [loadList])

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return items.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false
      if (kw) {
        const hay = `${item.title} ${item.content} ${item.username} ${item.displayName}`.toLowerCase()
        if (!hay.includes(kw)) return false
      }
      return true
    })
  }, [items, statusFilter, categoryFilter, keyword])

  const selected = useMemo(
    () => items.find((i) => i.id === selectedId) ?? filtered[0] ?? null,
    [items, filtered, selectedId],
  )

  useEffect(() => {
    setReplyText(selected?.adminReply ?? '')
  }, [selected?.id, selected?.adminReply])

  const replaceItem = (updated: ClientFeedbackItem) => {
    setItems((prev) => {
      const next = prev.map((x) => (x.id === updated.id ? updated : x))
      syncOpenCount(next)
      return next
    })
  }

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selected) return
    if (!replyText.trim()) {
      onError('请输入回复内容')
      return
    }
    setBusy(true)
    try {
      const updated = await replyFeedback(selected.id, replyText.trim())
      replaceItem(updated)
      onNotice('已回复用户反馈')
    } catch (err) {
      onError(err instanceof Error ? err.message : '回复失败')
    } finally {
      setBusy(false)
    }
  }

  const handleStatusChange = async (nextStatus: FeedbackStatus) => {
    if (!selected) return
    setBusy(true)
    try {
      const updated = await updateFeedbackStatus(selected.id, nextStatus)
      replaceItem(updated)
      onNotice(nextStatus === 'closed' ? '反馈已关闭' : '反馈已重新打开')
    } catch (err) {
      onError(err instanceof Error ? err.message : '更新状态失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className={styles.headerRow}>
        <div className={styles.btnRow}>
          <strong style={{ fontSize: 14 }}>用户反馈 ({filtered.length})</strong>
          <select
            className={styles.select}
            style={{ width: 'auto' }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | FeedbackStatus)}
          >
            <option value="all">全部状态</option>
            <option value="open">待处理</option>
            <option value="replied">已回复</option>
            <option value="closed">已关闭</option>
          </select>
          <select
            className={styles.select}
            style={{ width: 'auto' }}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | FeedbackCategory)}
          >
            <option value="all">全部分类</option>
            <option value="bug">使用问题</option>
            <option value="feature">功能建议</option>
            <option value="permission">权限申请</option>
            <option value="other">其他反馈</option>
          </select>
        </div>
        <div className={styles.btnRow}>
          <input
            className={styles.input}
            style={{ width: 220 }}
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜索标题、正文或提交人…"
          />
          <button type="button" className={styles.btn} onClick={() => void loadList()} disabled={loading}>
            刷新
          </button>
        </div>
      </div>

      <div className={styles.fbSplit}>
        <div className={styles.card} style={{ padding: 0, overflow: 'hidden' }}>
          {loading ? (
            <div className={styles.fbEmpty}>加载中…</div>
          ) : filtered.length === 0 ? (
            <div className={styles.fbEmpty}>暂无符合条件的反馈</div>
          ) : (
            <div className={styles.fbList}>
              {filtered.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`${styles.fbListItem} ${selected?.id === item.id ? styles.fbListItemActive : ''}`}
                  onClick={() => setSelectedId(item.id)}
                >
                  <div className={styles.fbListRowTop}>
                    <span className={styles.fbListTitle}>{item.title}</span>
                    <StatusBadge status={item.status} />
                  </div>
                  <div className={styles.fbListRowMeta}>
                    <span>{item.displayName} (@{item.username})</span>
                    <span>· {CATEGORY_LABELS[item.category] ?? item.category}</span>
                    {item.images.length > 0 && <span>· {item.images.length} 图</span>}
                    <span>· {formatDateTime(item.createdAt)}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className={styles.wbDetailCard}>
          {!selected ? (
            <div className={styles.fbEmpty}>请选择左侧任意反馈查看详情</div>
          ) : (
            <div className={styles.fbDetail}>
              <div className={styles.headerRow} style={{ alignItems: 'flex-start' }}>
                <div style={{ minWidth: 0 }}>
                  <div className={styles.btnRow} style={{ gap: 8, marginBottom: 4 }}>
                    <StatusBadge status={selected.status} />
                    <span className={styles.badgeMuted} style={{ fontSize: 11, padding: '2px 7px', borderRadius: 999 }}>
                      {CATEGORY_LABELS[selected.category] ?? selected.category}
                    </span>
                  </div>
                  <h3 className={styles.title} style={{ margin: '4px 0 2px' }}>{selected.title}</h3>
                  <p className={styles.subtitle} style={{ margin: 0 }}>
                    提交人：{selected.displayName} (@{selected.username}) · {formatDateTime(selected.createdAt)}
                  </p>
                </div>
                <div className={styles.btnRow} style={{ flexShrink: 0 }}>
                  {selected.status !== 'closed' ? (
                    <button
                      type="button"
                      className={styles.btn}
                      disabled={busy}
                      onClick={() => void handleStatusChange('closed')}
                    >
                      关闭反馈
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={styles.btn}
                      disabled={busy}
                      onClick={() => void handleStatusChange(selected.adminReply ? 'replied' : 'open')}
                    >
                      重新打开
                    </button>
                  )}
                </div>
              </div>

              <div className={styles.fbContentBox}>{selected.content}</div>

              {selected.images.length > 0 && (
                <div>
                  <div className={styles.subtitle} style={{ marginBottom: 6 }}>
                    用户附图（{selected.images.length} 张，点击放大）
                  </div>
                  <div className={styles.fbThumbGrid}>
                    {selected.images.map((img) => (
                      <div key={img.id} className={styles.fbThumbItem}>
                        <img
                          src={img.url}
                          alt={img.filename}
                          className={styles.fbThumbImg}
                          onClick={() => setLightboxSrc(img.url)}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <form className={styles.wbSection} onSubmit={(e) => void handleReply(e)}>
                <div className={styles.headerRow} style={{ marginBottom: 8 }}>
                  <h4 className={styles.wbSectionTitle} style={{ margin: 0 }}>
                    管理员回复
                  </h4>
                  {selected.adminReplyAt && (
                    <span className={styles.subtitle}>
                      上次回复：{selected.adminReplyBy} · {formatDateTime(selected.adminReplyAt)}
                    </span>
                  )}
                </div>
                <textarea
                  className={styles.textarea}
                  rows={4}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="输入给用户的回复内容（提交后状态自动变为「已回复」）…"
                  maxLength={4000}
                />
                <div className={styles.btnRow} style={{ marginTop: 10, justifyContent: 'flex-end' }}>
                  <button
                    type="submit"
                    className={`${styles.btn} ${styles.btnPrimary}`}
                    disabled={busy || !replyText.trim()}
                  >
                    {busy ? '提交中…' : selected.adminReply ? '更新回复' : '发送回复'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>

      <ImageLightbox src={lightboxSrc} onClose={() => setLightboxSrc(null)} />
    </div>
  )
}
