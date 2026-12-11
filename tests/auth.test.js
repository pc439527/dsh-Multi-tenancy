import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { decodeSessionCookie, encodeSessionCookie, extractCookie, TENANT_COOKIE_NAME } from '../lib/auth/cookie.js'
import { TenantConnectionGuard } from '../lib/auth/connection-guard.js'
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
