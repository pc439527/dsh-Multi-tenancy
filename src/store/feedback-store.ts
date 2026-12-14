import { randomBytes } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

export type FeedbackCategory = 'bug' | 'feature' | 'permission' | 'other'
export type FeedbackStatus = 'open' | 'replied' | 'closed'

export interface FeedbackImage {
  id: string
  filename: string
  mimeType: string
  size: number
  url: string
}

export interface FeedbackItem {
  id: string
  userId: string
  username: string
  displayName: string
  category: FeedbackCategory
  title: string
  content: string
  images: FeedbackImage[]
  status: FeedbackStatus
  adminReply?: string
  adminReplyBy?: string
  adminReplyAt?: number
  closedBy?: string
  closedAt?: number
  createdAt: number
  updatedAt: number
}

interface FeedbackStoreData {
  version: 1
  items: FeedbackItem[]
}

export interface CreateFeedbackInput {
  userId: string
  username: string
  displayName: string
  category?: FeedbackCategory
  title: string
  content: string
  images?: Array<{ dataUrl: string }>
}

const VALID_CATEGORIES = new Set<FeedbackCategory>(['bug', 'feature', 'permission', 'other'])
const VALID_STATUSES = new Set<FeedbackStatus>(['open', 'replied', 'closed'])
const MAX_IMAGES_PER_FEEDBACK = 4
const MAX_IMAGE_BYTES = 5 * 1024 * 1024 // 5 MB
const MAX_FEEDBACK_ITEMS = 1000

function detectImageType(buf: Buffer): { mimeType: string; ext: 'png' | 'jpg' | 'webp' | 'gif' } | null {
  if (buf.length < 12) return null
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { mimeType: 'image/png', ext: 'png' }
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mimeType: 'image/jpeg', ext: 'jpg' }
  }
  // GIF: GIF87a or GIF89a
  if (
    buf[0] === 0x47 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x38 &&
    (buf[4] === 0x37 || buf[4] === 0x39) &&
    buf[5] === 0x61
  ) {
    return { mimeType: 'image/gif', ext: 'gif' }
  }
  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return { mimeType: 'image/webp', ext: 'webp' }
  }
  return null
}

function decodeImageDataUrl(dataUrl: string): { buffer: Buffer; mimeType: string; ext: 'png' | 'jpg' | 'webp' | 'gif' } {
  const trimmed = dataUrl.trim()
  const match = /^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=\r\n]+)$/i.exec(trimmed)
  if (!match) {
    throw new Error('仅支持 PNG、JPEG、WebP 或 GIF 格式的图片')
  }
  const base64Body = match[2]!.replace(/\s+/g, '')
  const buffer = Buffer.from(base64Body, 'base64')
  if (buffer.length === 0) {
    throw new Error('图片内容为空')
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new Error('单张图片大小不能超过 5MB')
  }
  const detected = detectImageType(buffer)
  if (!detected) {
    throw new Error('图片文件头校验失败，仅支持标准 PNG/JPEG/WebP/GIF 图片')
  }
  return { buffer, mimeType: detected.mimeType, ext: detected.ext }
}

export class FeedbackStore {
  readonly filePath: string
  readonly uploadsDir: string
  private data: FeedbackStoreData = { version: 1, items: [] }
  private writeChain: Promise<void> = Promise.resolve()

  constructor(storePath: string) {
    const baseDir = dirname(storePath)
    this.filePath = join(baseDir, 'feedback.json')
    this.uploadsDir = join(baseDir, 'feedback-uploads')
  }

  async load(): Promise<void> {
    try {
      const raw = await readFile(this.filePath, 'utf8')
      const parsed = JSON.parse(raw) as Partial<FeedbackStoreData>
      if (parsed && Array.isArray(parsed.items)) {
        this.data = {
          version: 1,
          items: parsed.items.filter(
            (item): item is FeedbackItem =>
              Boolean(item && typeof item === 'object' && typeof item.id === 'string' && typeof item.userId === 'string'),
          ),
        }
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code !== 'ENOENT') {
        throw error
      }
      this.data = { version: 1, items: [] }
    }
  }

  private async persist(): Promise<void> {
    const snapshot = JSON.stringify(this.data, null, 2)
    this.writeChain = this.writeChain.then(async () => {
      await mkdir(dirname(this.filePath), { recursive: true })
      const tmp = `${this.filePath}.tmp-${process.pid}-${Date.now()}`
      await writeFile(tmp, snapshot, { encoding: 'utf8', mode: 0o600 })
      await rename(tmp, this.filePath)
    })
    return this.writeChain
  }

  listAll(): FeedbackItem[] {
    return [...this.data.items].sort((a, b) => b.createdAt - a.createdAt)
  }

  listByUser(userId: string): FeedbackItem[] {
    return this.data.items.filter((item) => item.userId === userId).sort((a, b) => b.createdAt - a.createdAt)
  }

  getById(id: string): FeedbackItem | undefined {
    return this.data.items.find((item) => item.id === id)
  }

  countOpen(): number {
    return this.data.items.filter((item) => item.status === 'open').length
  }

  async create(input: CreateFeedbackInput): Promise<FeedbackItem> {
    const title = String(input.title ?? '').trim()
    const content = String(input.content ?? '').trim()
    if (!title || title.length > 100) {
      throw new Error('反馈标题不能为空，且不超过 100 个字符')
    }
    if (!content || content.length > 4000) {
      throw new Error('反馈内容不能为空，且不超过 4000 个字符')
    }
    const category: FeedbackCategory =
      input.category && VALID_CATEGORIES.has(input.category) ? input.category : 'bug'

    const rawImages = Array.isArray(input.images) ? input.images : []
    if (rawImages.length > MAX_IMAGES_PER_FEEDBACK) {
      throw new Error(`单条反馈最多上传 ${MAX_IMAGES_PER_FEEDBACK} 张图片`)
    }

    const decodedImages = rawImages.map((img) => {
      if (!img || typeof img.dataUrl !== 'string') {
        throw new Error('图片数据格式不正确')
      }
      return decodeImageDataUrl(img.dataUrl)
    })

    const id = `fb_${randomBytes(6).toString('hex')}`
    const images: FeedbackImage[] = []

    if (decodedImages.length > 0) {
      const targetDir = join(this.uploadsDir, id)
      await mkdir(targetDir, { recursive: true })
      for (const decoded of decodedImages) {
        const imageId = `img_${randomBytes(5).toString('hex')}`
        const filename = `${imageId}.${decoded.ext}`
        const filePath = join(targetDir, filename)
        await writeFile(filePath, decoded.buffer, { mode: 0o600 })
        images.push({
          id: imageId,
          filename,
          mimeType: decoded.mimeType,
          size: decoded.buffer.length,
          url: `/plugins/dsh-multi-tenancy/feedback/images/${id}/${filename}`,
        })
      }
    }

    const now = Date.now()
    const item: FeedbackItem = {
      id,
      userId: input.userId,
      username: input.username,
      displayName: input.displayName || input.username,
      category,
      title,
      content,
      images,
      status: 'open',
      createdAt: now,
      updatedAt: now,
    }

    this.data.items.unshift(item)
    if (this.data.items.length > MAX_FEEDBACK_ITEMS) {
      this.data.items.length = MAX_FEEDBACK_ITEMS
    }
    await this.persist()
    return item
  }

  async reply(id: string, input: { reply: string; actorUsername: string }): Promise<FeedbackItem> {
    const item = this.getById(id)
    if (!item) {
      throw new Error('反馈记录不存在')
    }
    const text = String(input.reply ?? '').trim()
    if (!text || text.length > 4000) {
      throw new Error('回复内容不能为空，且不超过 4000 个字符')
    }
    const now = Date.now()
    item.adminReply = text
    item.adminReplyBy = input.actorUsername
    item.adminReplyAt = now
    item.status = 'replied'
    item.updatedAt = now
    await this.persist()
    return item
  }

  async setStatus(id: string, status: FeedbackStatus, actorUsername: string): Promise<FeedbackItem> {
    if (!VALID_STATUSES.has(status)) {
      throw new Error('不支持的反馈状态')
    }
    const item = this.getById(id)
    if (!item) {
      throw new Error('反馈记录不存在')
    }
    const now = Date.now()
    item.status = status
    if (status === 'closed') {
      item.closedBy = actorUsername
      item.closedAt = now
    } else {
      delete item.closedBy
      delete item.closedAt
    }
    item.updatedAt = now
    await this.persist()
    return item
  }

  resolveImageFile(
    feedbackId: string,
    filename: string,
  ): { item: FeedbackItem; image: FeedbackImage; filePath: string } | undefined {
    if (!/^[a-zA-Z0-9_-]+$/.test(feedbackId)) return undefined
    if (!/^[a-zA-Z0-9_-]+\.(png|jpg|webp|gif)$/.test(filename)) return undefined
    const item = this.getById(feedbackId)
    if (!item) return undefined
    const image = item.images.find((img) => img.filename === filename)
    if (!image) return undefined
    return {
      item,
      image,
      filePath: join(this.uploadsDir, feedbackId, filename),
    }
  }
}
