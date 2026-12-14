import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { decodeSessionCookie, encodeSessionCookie, extractCookie, TENANT_COOKIE_NAME } from '../lib/auth/cookie.js'
import { TenantConnectionGuard } from '../lib/auth/connection-guard.js'
import { renderLoginPageHtml } from '../lib/auth/login-page.js'
import { resolveConfig } from '../lib/config.js'
import { hashPassword, verifyPassword } from '../lib/store/password.js'
import { TenantStore } from '../lib/store/tenant-store.js'

test('password hashing uses scrypt and rejects invalid passwords', () => {
  assert.throws(() => hashPassword('12345'), /至少|少于 6/)
  const hash = hashPassword('SuperSecret123')
  assert.ok(hash.startsWith('scrypt$'))
  assert.equal(verifyPassword('SuperSecret123', hash), true)
  assert.equal(verifyPassword('WrongPassword', hash), false)
})

test('session cookie signs, verifies, detects tampering and expiration', () => {
  const secret = Buffer.alloc(32, 7)
  const now = 1_700_000_000_000
  const { value } = encodeSessionCookie('user-1', 2, secret, 7, now)

  const decoded = decodeSessionCookie(value, secret, now + 1000)
  assert.ok(decoded)
  assert.equal(decoded.uid, 'user-1')
  assert.equal(decoded.tv, 2)

  // 篡改签名必须拒绝
  const tampered = value.slice(0, -2) + (value.endsWith('aa') ? 'bb' : 'aa')
  assert.equal(decodeSessionCookie(tampered, secret, now + 1000), undefined)

  // 过期必须拒绝
  assert.equal(decodeSessionCookie(value, secret, now + 8 * 24 * 60 * 60 * 1000), undefined)

  // 提取 Cookie
  const extracted = extractCookie(`foo=1; ${TENANT_COOKIE_NAME}=${value}; bar=2`)
  assert.equal(extracted, value)
})

test('connection guard does not block native auth before any admin is initialized', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-mt-uninit-'))
  try {
    const store = new TenantStore(join(dir, 'store.json'))
    await store.load()
    const guard = new TenantConnectionGuard(store, () => resolveConfig({ enabled: true }))

    const nativePeer = { id: 'owner-peer', principal: { kind: 'owner' }, dispose: async () => {} }
    const fakeConn = {
      authorizeIndex: () => true,
      admit: () => ({ peer: nativePeer }),
      admitConnection: () => ({ peer: nativePeer, release: async () => {} }),
      isTrusted: () => true,
      createPeer: ({ principal }) => ({ id: 'peer-1', principal, dispose: async () => {} }),
    }
    const dispose = guard.installOnConnection(fakeConn)

    assert.equal(fakeConn.authorizeIndex({ url: '/', headers: {} }, { writeHead() {}, end() {} }), true)
    const admitted = fakeConn.admit({ headers: {} })
    assert.equal(admitted.peer, nativePeer)
    dispose()

    // 未持有原生登录态且未带 launchToken 时，自动重定向至 /login 进入首次初始化向导
    let redirectStatus = 0
    let redirectLocation = ''
    const unauthedConn = {
      authorizeIndex: () => false,
      admit: () => ({ rejection: 401 }),
      admitConnection: () => ({ rejection: 401 }),
      isTrusted: () => true,
      createPeer: ({ principal }) => ({ id: 'peer-2', principal, dispose: async () => {} }),
    }
    const disposeUnauthed = guard.installOnConnection(unauthedConn)
    const allowed = unauthedConn.authorizeIndex(
      { url: '/', headers: {} },
      {
        writeHead(code, headers) {
          redirectStatus = code
          redirectLocation = headers.location
        },
        end() {},
      },
    )
    assert.equal(allowed, false)
    assert.equal(redirectStatus, 302)
    assert.equal(redirectLocation, '/login')
    disposeUnauthed()
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('connection guard redirects unauthenticated index requests and honors tokenVersion revocation', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-mt-auth-'))
  try {
    const store = new TenantStore(join(dir, 'store.json'))
    await store.load()
    const admin = await store.createUser({
      username: 'admin',
      password: 'Password123',
      role: 'admin',
    })

    const guard = new TenantConnectionGuard(store, () => resolveConfig({ enabled: true }))
    const { value } = encodeSessionCookie(admin.id, admin.tokenVersion, store.getSigningSecret(), 7)

    // 1. 合法 Cookie 认证通过
    const authed = guard.authenticateRequest({ headers: { cookie: `${TENANT_COOKIE_NAME}=${value}` } })
    assert.equal(authed?.id, admin.id)

    // 2. 强制下线（tokenVersion 递增）后旧 Cookie 立即失效
    await store.revokeUserSessions(admin.id)
    const afterRevoke = guard.authenticateRequest({ headers: { cookie: `${TENANT_COOKIE_NAME}=${value}` } })
    assert.equal(afterRevoke, undefined)

    // 3. 未登录访问首页重定向至 /login
    let statusCode = 0
    let location = ''
    const fakeConn = {
      authorizeIndex: () => true,
      admit: () => ({ rejection: 401 }),
      admitConnection: () => ({ rejection: 401 }),
      isTrusted: () => true,
      createPeer: ({ principal }) => ({ id: 'peer-1', principal, dispose: async () => {} }),
    }
    const dispose = guard.installOnConnection(fakeConn)
    const allowed = fakeConn.authorizeIndex(
      { url: '/', headers: {} },
      {
        writeHead(code, headers) {
          statusCode = code
          location = headers.location
        },
        end() {},
      },
    )
    assert.equal(allowed, false)
    assert.equal(statusCode, 302)
    assert.equal(location, '/login')
    dispose()
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('login page config persists, validates logoUrl, and renders fixed required fields with sanitized customCss', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-mt-login-cfg-'))
  try {
    const file = join(dir, 'store.json')
    const store = new TenantStore(file)
    await store.load()

    await assert.rejects(
      () => store.setLoginPageConfig({ logoUrl: 'javascript:alert(1)' }),
      /Logo 地址仅支持/,
    )

    await assert.rejects(
      () => store.setLoginPageConfig({ backgroundImageUrl: 'javascript:alert(1)' }),
      /背景图地址仅支持/,
    )

    const saved = await store.setLoginPageConfig({
      brandName: 'LEOCH CRM',
      title: 'CRM',
      subtitle: '登录账户以继续访问业务工作台',
      heroKicker: 'CUSTOMER RELATIONSHIP MANAGEMENT',
      heroTitle: '让每一次业务连接\n更清晰、更高效',
      heroDesc: '统一客户信息、销售进程与团队协作。',
      backgroundImageUrl: 'https://example.com/hero-bg.jpg',
      submitLabel: '立即进入',
      footerHint: '有问题请联系 IT',
      logoUrl: 'https://example.com/logo.png',
      theme: 'minimal-light',
      customCss: '.dsh-login-card { border-radius: 20px; }</style><script>alert(1)</script>',
    })
    assert.equal(saved.brandName, 'LEOCH CRM')
    assert.equal(saved.title, 'CRM')
    assert.equal(saved.theme, 'minimal-light')
    assert.equal(saved.backgroundImageUrl, 'https://example.com/hero-bg.jpg')

    const reloaded = new TenantStore(file)
    await reloaded.load()
    const cfg = reloaded.getLoginPageConfig()
    assert.equal(cfg.brandName, 'LEOCH CRM')
    assert.equal(cfg.title, 'CRM')
    assert.equal(cfg.logoUrl, 'https://example.com/logo.png')
    assert.equal(cfg.backgroundImageUrl, 'https://example.com/hero-bg.jpg')

    const html = renderLoginPageHtml({ needsBootstrap: false, loginPage: cfg })
    assert.match(html, /id="authForm"/)
    assert.match(html, /id="username"/)
    assert.match(html, /name="username"/)
    assert.match(html, /id="password"/)
    assert.match(html, /name="password"/)
    assert.match(html, /id="submitBtn"/)
    assert.match(html, /data-theme="minimal-light"/)
    assert.match(html, /LEOCH CRM/)
    assert.match(html, /CUSTOMER RELATIONSHIP MANAGEMENT/)
    assert.match(html, /让每一次业务连接<br \/>更清晰、更高效/)
    assert.match(html, /https:\/\/example\.com\/hero-bg\.jpg/)
    assert.match(html, /立即进入/)
    assert.doesNotMatch(html, /<\/style><script>alert\(1\)<\/script>/)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('account expiration blocks login and active session tokens, and audit logs & usage trends persist', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-mt-exp-audit-'))
  try {
    const file = join(dir, 'store.json')
    const store = new TenantStore(file)
    await store.load()

    const now = Date.now()
    const tempUser = await store.createUser({
      username: 'tempuser',
      password: 'Password123',
      role: 'user',
      expiresAt: now + 60_000,
    })

    const guard = new TenantConnectionGuard(store, () => resolveConfig({ enabled: true }))
    const { value: cookieVal } = encodeSessionCookie(tempUser.id, tempUser.tokenVersion, store.getSigningSecret(), 7)

    // 未过期时登录与 Cookie 鉴权均通过
    assert.equal(store.authenticate('tempuser', 'Password123')?.id, tempUser.id)
    assert.equal(guard.authenticateRequest({ headers: { cookie: `${TENANT_COOKIE_NAME}=${cookieVal}` } })?.id, tempUser.id)

    // 设为已过期后，登录与既有 Cookie 均立即失效
    await store.updateUser(tempUser.id, { expiresAt: now - 1000 })
    assert.equal(store.authenticate('tempuser', 'Password123'), undefined)
    assert.equal(guard.authenticateRequest({ headers: { cookie: `${TENANT_COOKIE_NAME}=${cookieVal}` } }), undefined)

    // 清除有效期（设为永久）后恢复登录
    await store.updateUser(tempUser.id, { expiresAt: null })
    assert.equal(store.authenticate('tempuser', 'Password123')?.id, tempUser.id)

    // 审计日志与用量趋势持久化校验
    await store.appendAuditLog({
      action: 'login_success',
      actorUsername: 'tempuser',
      detail: 'test login',
      ok: true,
    })
    await store.recordUsage(tempUser.id, 120, 80)

    const reloaded = new TenantStore(file)
    await reloaded.load()
    const logs = reloaded.listAuditLogs(10)
    assert.equal(logs.length, 1)
    assert.equal(logs[0]?.action, 'login_success')
    assert.equal(logs[0]?.actorUsername, 'tempuser')

    const trend7 = reloaded.getUsageTrend(7, tempUser.id)
    assert.equal(trend7.length, 7)
    assert.equal(trend7[6]?.requests, 1)
    assert.equal(trend7[6]?.totalTokens, 200)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
