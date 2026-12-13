import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createMultiTenancyPolicy } from '../lib/access/policy.js'
import { TenantConnectionGuard } from '../lib/auth/connection-guard.js'
import { encodeSessionCookie, TENANT_COOKIE_NAME } from '../lib/auth/cookie.js'
import { resolveConfig } from '../lib/config.js'
import { discoverInstalledPlugins } from '../lib/plugins/catalog.js'
import { TenantStore } from '../lib/store/tenant-store.js'

test('connection guard authorizes both /api/* and non-/api/* plugin fetch routes for admin and allowed users', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-mt-fetch-routes-'))
  try {
    const store = new TenantStore(join(dir, 'store.json'))
    await store.load()
    const admin = await store.createUser({ username: 'admin', password: 'Password123', role: 'admin' })
    const alice = await store.createUser({
      username: 'alice',
      password: 'Password123',
      role: 'user',
      allowedPlugins: ['@gehennawu/dsh-service'],
    })
    const bob = await store.createUser({
      username: 'bob',
      password: 'Password123',
      role: 'user',
      allowedPlugins: [],
    })

    const guard = new TenantConnectionGuard(store, () => resolveConfig({ enabled: true }))
    const browserPeer = { id: 'browser-owner', principal: { kind: 'owner' }, dispose: async () => {} }
    const fetchRoutes = new Map([
      ['/dsh-service/version', {}],
      ['dsh-service/health', {}],
      ['/api/weknora-visual/workbench', {}],
      ['/api/dsh-multi-tenancy/admin', {}],
      ['/api/remote.mux', {}],
    ])
    const fakeConn = {
      browserPeer,
      fetchRoutes,
      authorizeIndex: () => true,
      admit: () => ({ rejection: 401 }),
      admitConnection: () => ({ rejection: 401 }),
      isTrusted: () => true,
      createPeer: ({ principal }) => ({ id: `peer-${principal.userId}`, principal, dispose: async () => {} }),
    }
    const dispose = guard.installOnConnection(fakeConn)

    const cookieFor = (u) => {
      const { value } = encodeSessionCookie(u.id, u.tokenVersion, store.getSigningSecret(), 7)
      return { cookie: `${TENANT_COOKIE_NAME}=${value}` }
    }

    // 管理员访问 /dsh-service/version（带前导斜杠）和 /dsh-service/health（fetchRoutes 无前导斜杠键）以及 /api/weknora-visual/workbench 均应放行 browserPeer
    assert.equal(fakeConn.admit({ url: '/dsh-service/version', headers: cookieFor(admin) }).peer, browserPeer)
    assert.equal(fakeConn.admit({ url: '/dsh-service/health', headers: cookieFor(admin) }).peer, browserPeer)
    assert.equal(
      fakeConn.admit({ url: '/api/weknora-visual/workbench?action=kbs', headers: cookieFor(admin) }).peer,
      browserPeer,
    )

    // /api/dsh-multi-tenancy/* 与 /api/remote.mux 绝不能提升为 browserPeer
    assert.notEqual(fakeConn.admit({ url: '/api/dsh-multi-tenancy/admin', headers: cookieFor(admin) }).peer, browserPeer)
    assert.notEqual(fakeConn.admit({ url: '/api/remote.mux', headers: cookieFor(admin) }).peer, browserPeer)

    // 已授权 @gehennawu/dsh-service 的子用户 alice 应放行 /dsh-service/*，但未授权 weknora-visual 保持租户 Peer
    assert.equal(fakeConn.admit({ url: '/dsh-service/version', headers: cookieFor(alice) }).peer, browserPeer)
    assert.notEqual(
      fakeConn.admit({ url: '/api/weknora-visual/workbench', headers: cookieFor(alice) }).peer,
      browserPeer,
    )

    // 未授权任何插件的子用户 bob 全部保持租户 Peer
    assert.notEqual(fakeConn.admit({ url: '/dsh-service/version', headers: cookieFor(bob) }).peer, browserPeer)

    // DSH 0.3 新架构：createAuthenticationProvider.authenticate(facts) 同样放行 /dsh-service/* 与 /api/weknora-visual/*
    const provider = guard.createAuthenticationProvider(fakeConn)
    assert.equal(
      provider.authenticate({ url: 'https://dsh.local:13080/dsh-service/version', headers: cookieFor(admin) }),
      browserPeer,
    )
    assert.equal(
      provider.authenticate({
        url: 'https://dsh.local:13080/api/weknora-visual/workbench?action=kbs',
        headers: cookieFor(admin),
      }),
      browserPeer,
    )
    assert.equal(
      provider.authenticate({ url: 'https://dsh.local:13080/dsh-service/version', headers: cookieFor(alice) }),
      browserPeer,
    )
    assert.notEqual(
      provider.authenticate({ url: 'https://dsh.local:13080/dsh-service/version', headers: cookieFor(bob) }),
      browserPeer,
    )
    assert.notEqual(
      provider.authenticate({ url: 'https://dsh.local:13080/api/dsh-multi-tenancy/admin', headers: cookieFor(admin) }),
      browserPeer,
    )

    dispose()
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('discoverInstalledPlugins supports DSH 0.3 listBundles/listPlugins and deduplicates fetchRoutes', async () => {
  const plugins = await discoverInstalledPlugins({
    services: [
      {
        listBundles: async () => [
          { name: '@deepseek-ai/dsh-base', official: false, installed: false, enabled: true },
          {
            name: '@local/dsh-surge-panel',
            official: false,
            installed: true,
            enabled: true,
            meta: { title: { zh: 'Surge 系统监控', en: 'Surge system monitor' } },
          },
          {
            name: '@local/dsh-weknora-visual',
            official: false,
            installed: true,
            enabled: true,
            meta: { title: { zh: 'WeKnora 知识库问答' } },
          },
          {
            name: '@gehennawu/dsh-service',
            official: false,
            installed: true,
            enabled: true,
            meta: { title: { zh: 'DSH 运维面板' } },
          },
          {
            name: 'dsh-multi-tenancy',
            official: false,
            installed: true,
            enabled: true,
            meta: { title: { zh: '多租户权限管控' } },
          },
          {
            name: '@tnnevol/dsh-fnos',
            official: false,
            installed: true,
            enabled: false,
          },
        ],
        listPlugins: async () => [
          { entryId: 'include', moduleName: 'cordis:include', enabled: true },
          { entryId: 'include:dsh-service', moduleName: '@gehennawu/dsh-service', enabled: true },
        ],
      },
    ],
    fetchRoutes: new Map([
      ['/dsh-service/version', {}],
      ['/api/weknora-visual/workbench', {}],
      ['/api/experimental-inspector/bootstrap', {}],
      ['/api/custom-plugin/ping', {}],
    ]),
  })

  const byId = new Map(plugins.map((p) => [p.id, p]))
  assert.equal(byId.has('@deepseek-ai/dsh-base'), false)
  assert.equal(byId.has('dsh-multi-tenancy'), false)
  assert.equal(byId.has('cordis:include'), false)
  assert.equal(byId.has('experimental-inspector'), false)

  // 已通过 listBundles 发现的插件不应再被 fetchRoutes 重复加入
  assert.equal(byId.has('dsh-service'), false)
  assert.equal(byId.has('weknora-visual'), false)

  assert.deepEqual(byId.get('@local/dsh-surge-panel'), {
    id: '@local/dsh-surge-panel',
    name: 'Surge 系统监控',
    enabled: true,
  })
  assert.deepEqual(byId.get('@gehennawu/dsh-service'), {
    id: '@gehennawu/dsh-service',
    name: 'DSH 运维面板',
    enabled: true,
  })
  assert.deepEqual(byId.get('@tnnevol/dsh-fnos'), {
    id: '@tnnevol/dsh-fnos',
    name: '@tnnevol/dsh-fnos',
    enabled: false,
  })
  assert.deepEqual(byId.get('custom-plugin'), {
    id: 'custom-plugin',
    name: 'custom-plugin',
    enabled: true,
  })
})

test('RBAC policy exposes DSH 0.3 models/* and pluginManager bundle actions appropriately', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-mt-policy-03-'))
  try {
    const store = new TenantStore(join(dir, 'store.json'))
    await store.load()
    const admin = await store.createUser({ username: 'admin', password: 'Password123', role: 'admin' })
    const user = await store.createUser({ username: 'alice', password: 'Password123', role: 'user' })
    const policy = createMultiTenancyPolicy(store, () => resolveConfig({}))

    const adminGlobal = policy
      .bindings({ kind: 'tenant-user', userId: admin.id, username: 'admin', role: 'admin' })
      .find((b) => b.resource.kind === 'global')
    const userGlobal = policy
      .bindings({ kind: 'tenant-user', userId: user.id, username: 'alice', role: 'user' })
      .find((b) => b.resource.kind === 'global')

    assert.ok(adminGlobal?.role.actions.includes('models/catalog'))
    assert.ok(adminGlobal?.role.actions.includes('pluginManager/listBundles'))
    assert.ok(adminGlobal?.role.actions.includes('pluginManager/listPlugins'))
    assert.ok(adminGlobal?.role.actions.includes('pluginManager/readBundleDetail'))

    assert.ok(userGlobal?.role.actions.includes('models/catalog'))
    assert.ok(userGlobal?.role.actions.includes('models/initializeDefaultModel'))
    assert.equal(userGlobal?.role.actions.includes('pluginManager/listBundles'), false)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('createWebAuthorizeHandler prioritizes tenant-user peer over stale native cookies and blocks unauthenticated API requests', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-mt-web-auth-03-'))
  try {
    const store = new TenantStore(join(dir, 'store.json'))
    await store.load()
    await store.createUser({ username: 'admin', password: 'Password123', role: 'admin' })
    const alice = await store.createUser({ username: 'alice', password: 'Password123', role: 'user' })

    const guard = new TenantConnectionGuard(store, () => resolveConfig({ enabled: true, allowLaunchTokenBypass: false }))
    const browserPeer = { id: 'owner-peer', principal: { kind: 'owner' }, dispose: async () => {} }
    const fakeConn = {
      browserPeer,
      fetchRoutes: new Map([['/api/remote.mux', {}]]),
      isTrustedRequest: () => true,
      admit: () => ({ peer: browserPeer }),
      createPeer: ({ principal }) => ({ id: `peer:${principal.userId}`, principal, dispose: async () => {} }),
    }
    const handler = guard.createWebAuthorizeHandler(() => fakeConn)
    const { value: aliceCookie } = encodeSessionCookie(alice.id, alice.tokenVersion, store.getSigningSecret(), 7)

    // 1. 即使浏览器同时携带了 DSH 原生 Cookie，也必须优先返回 tenant-user Peer（/api/remote.mux WS 与 HTTP）
    const wsDecision = handler(
      {
        headers: { cookie: `dsh_auth_token=stale-owner-token; ${TENANT_COOKIE_NAME}=${aliceCookie}` },
        url: new URL('http://127.0.0.1:13080/api/remote.mux'),
      },
      'required',
    )
    assert.equal(wsDecision?.kind, 'allow')
    assert.equal(wsDecision?.peer?.principal?.kind, 'tenant-user')
    assert.equal(wsDecision?.peer?.principal?.userId, alice.id)

    // 2. 未携带多租户 Cookie 且关闭 launchToken 旁路时，即使携带旧原生 Cookie 也直接拒绝 401
    const unauthedDecision = handler(
      {
        headers: { cookie: 'dsh_auth_token=stale-owner-token' },
        url: new URL('http://127.0.0.1:13080/api/remote.mux'),
      },
      'required',
    )
    assert.deepEqual(unauthedDecision, { kind: 'deny', status: 401 })
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
