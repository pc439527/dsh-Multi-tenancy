import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { resolveClientIp } from '../lib/auth/client-ip.js'
import { FeedbackStore } from '../lib/store/feedback-store.js'
import { createFeedbackApiHandler, FEEDBACK_API_BASE_PATH } from '../lib/api/feedback-routes.js'

// 1x1 透明 PNG
const VALID_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

function makeMockReq(method, url, bodyObj, headers = {}) {
  const payload = bodyObj !== undefined ? Buffer.from(JSON.stringify(bodyObj), 'utf8') : Buffer.alloc(0)
  const req = Readable.from(payload.length > 0 ? [payload] : [])
  req.method = method
  req.url = url
  req.headers = headers
  req.socket = { remoteAddress: '127.0.0.1' }
  return req
}

function makeMockRes() {
  let status = 200
  let headers = {}
  const chunks = []
  return {
    writeHead(code, hdrs = {}) {
      status = code
      headers = { ...hdrs }
    },
    end(chunk) {
      if (chunk !== undefined) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
      }
    },
    getStatus: () => status,
    getHeaders: () => headers,
    getBuffer: () => Buffer.concat(chunks),
    getJson: () => JSON.parse(Buffer.concat(chunks).toString('utf8')),
  }
}

test('resolveClientIp extracts real IP behind Nginx loopback/private proxy and rejects public spoofing', () => {
  assert.equal(
    resolveClientIp({
      socket: { remoteAddress: '127.0.0.1' },
      headers: { 'x-forwarded-for': '192.168.73.25, 127.0.0.1', 'x-real-ip': '192.168.73.25' },
    }),
    '192.168.73.25',
  )

  assert.equal(
    resolveClientIp({
      socket: { remoteAddress: '::ffff:127.0.0.1' },
      headers: { 'x-real-ip': '10.20.30.40' },
    }),
    '10.20.30.40',
  )

  // 公网直连时忽略伪造的 X-Forwarded-For
  assert.equal(
    resolveClientIp({
      socket: { remoteAddress: '203.0.113.5' },
      headers: { 'x-forwarded-for': '1.2.3.4' },
    }),
    '203.0.113.5',
  )

  // 无代理头时自动剥离 ::ffff: 前缀
  assert.equal(
    resolveClientIp({
      socket: { remoteAddress: '::ffff:192.168.1.9' },
      headers: {},
    }),
    '192.168.1.9',
  )
})

test('feedback store and HTTP routes enforce isolation, image magic-byte check, admin reply, and close flow', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-mt-feedback-'))
  try {
    const storeFile = join(dir, 'store.json')
    const fbStore = new FeedbackStore(storeFile)
    await fbStore.load()

    const adminUser = { id: 'u_admin', username: 'admin', displayName: '管理员', role: 'admin' }
    const subA = { id: 'u_alice', username: 'alice', displayName: 'Alice', role: 'user' }
    const subB = { id: 'u_bob', username: 'bob', displayName: 'Bob', role: 'user' }

    let currentActor = subA
    const handler = createFeedbackApiHandler({
      feedbackStore: fbStore,
      authenticateRequest: () => currentActor,
    })

    // 1. 拒绝伪造的非 PNG 内容
    const badRes = makeMockRes()
    await handler(
      makeMockReq('POST', FEEDBACK_API_BASE_PATH, {
        category: 'bug',
        title: '伪造图片测试',
        content: '测试非法文件头拦截',
        images: [{ dataUrl: 'data:image/png;base64,' + Buffer.from('<script>alert(1)</script>').toString('base64') }],
      }),
      badRes,
    )
    assert.equal(badRes.getStatus(), 400)

    // 2. 子用户 Alice 提交图文反馈
    const createRes = makeMockRes()
    await handler(
      makeMockReq('POST', FEEDBACK_API_BASE_PATH, {
        category: 'bug',
        title: '知识库检索偶发超时',
        content: '上传 PDF 后查询报错，见截图',
        images: [{ dataUrl: VALID_PNG_DATA_URL }],
      }),
      createRes,
    )
    assert.equal(createRes.getStatus(), 201)
    const created = createRes.getJson().item
    assert.equal(created.status, 'open')
    assert.equal(created.images.length, 1)
    assert.match(created.images[0].url, /^\/plugins\/dsh-multi-tenancy\/feedback\/images\/fb_/)

    // 3. 子用户 Bob 看不到 Alice 的反馈，也无权读取 Alice 的图片
    currentActor = subB
    const bobListRes = makeMockRes()
    await handler(makeMockReq('GET', FEEDBACK_API_BASE_PATH), bobListRes)
    assert.equal(bobListRes.getStatus(), 200)
    assert.equal(bobListRes.getJson().items.length, 0)

    const bobImgRes = makeMockRes()
    await handler(makeMockReq('GET', created.images[0].url), bobImgRes)
    assert.equal(bobImgRes.getStatus(), 403)

    // 子用户无权回复或关闭
    const bobReplyRes = makeMockRes()
    await handler(makeMockReq('POST', `${FEEDBACK_API_BASE_PATH}/${created.id}/reply`, { reply: '越权回复' }), bobReplyRes)
    assert.equal(bobReplyRes.getStatus(), 403)

    // 4. 管理员可查看列表、读取图片、回复并关闭
    currentActor = adminUser
    const adminListRes = makeMockRes()
    await handler(makeMockReq('GET', FEEDBACK_API_BASE_PATH), adminListRes)
    assert.equal(adminListRes.getStatus(), 200)
    assert.equal(adminListRes.getJson().items.length, 1)
    assert.equal(adminListRes.getJson().openCount, 1)

    const adminImgRes = makeMockRes()
    await handler(makeMockReq('GET', created.images[0].url), adminImgRes)
    assert.equal(adminImgRes.getStatus(), 200)
    assert.equal(adminImgRes.getHeaders()['content-type'], 'image/png')
    assert.ok(adminImgRes.getBuffer().length > 20)

    const replyRes = makeMockRes()
    await handler(
      makeMockReq('POST', `${FEEDBACK_API_BASE_PATH}/${created.id}/reply`, { reply: '已定位到超时配置问题，今晚修复' }),
      replyRes,
    )
    assert.equal(replyRes.getStatus(), 200)
    assert.equal(replyRes.getJson().item.status, 'replied')
    assert.equal(replyRes.getJson().item.adminReply, '已定位到超时配置问题，今晚修复')

    const closeRes = makeMockRes()
    await handler(makeMockReq('PATCH', `${FEEDBACK_API_BASE_PATH}/${created.id}/status`, { status: 'closed' }), closeRes)
    assert.equal(closeRes.getStatus(), 200)
    assert.equal(closeRes.getJson().item.status, 'closed')

    // 5. 子用户 Alice 能看到管理员回复与关闭状态，且持久化重载后数据完整
    currentActor = subA
    const aliceListRes = makeMockRes()
    await handler(makeMockReq('GET', FEEDBACK_API_BASE_PATH), aliceListRes)
    assert.equal(aliceListRes.getStatus(), 200)
    const aliceItem = aliceListRes.getJson().items[0]
    assert.equal(aliceItem.status, 'closed')
    assert.equal(aliceItem.adminReply, '已定位到超时配置问题，今晚修复')

    const reloaded = new FeedbackStore(storeFile)
    await reloaded.load()
    assert.equal(reloaded.listAll().length, 1)
    assert.equal(reloaded.listAll()[0].status, 'closed')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
