import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { installSettingsDescribeGuard } from '../lib/access/policy.js'
import { installSessionOwnershipHook } from '../lib/access/session-owner.js'
import { TenantConnectionGuard } from '../lib/auth/connection-guard.js'
import { createAuthHandlers } from '../lib/auth/routes.js'
import { resolveConfig } from '../lib/config.js'
import { installModelGovernanceHook } from '../lib/llm/model-governor.js'
import { TenantStore } from '../lib/store/tenant-store.js'

async function withTempStore(fn) {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-mt-subuser-'))
  try {
    const store = new TenantStore(join(dir, 'store.json'))
    await store.load()
    await fn(store, dir)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

test('settingsController.describe lets sub-users inherit admin plugin/skin settings read-only and hides multi-tenancy namespace', async () => {
  await withTempStore(async (store) => {
    const admin = await store.createUser({ username: 'admin', password: 'password123', role: 'admin' })
    const alice = await store.createUser({ username: 'alice', password: 'password123', role: 'user' })

    const baseResult = {
      writable: true,
      hasDocument: true,
      namespaces: [
        { ns: 'dsh-claude-style', value: { brand: 'deepseek', username: 'Leoch' } },
        { ns: 'multi-tenancy', value: { enabled: true } },
        { ns: 'dsh-multi-tenancy', value: { enabled: true } },
      ],
    }

    const controller = {
      ctx: { invocation: { peer: { principal: { kind: 'tenant-user', userId: alice.id } } } },
      describe() {
        return baseResult
      },
    }

    installSettingsDescribeGuard(controller, store)

    // Sub-user gets read-only settings with dsh-claude-style preserved and multi-tenancy hidden
    const subView = controller.describe()
    assert.equal(subView.writable, false)
    assert.deepEqual(
      subView.namespaces.map((n) => n.ns),
      ['dsh-claude-style'],
    )
    assert.equal(subView.namespaces[0].value.brand, 'deepseek')
    assert.equal(subView.namespaces[0].value.username, 'Leoch')

    // Admin gets full writable settings
    controller.ctx.invocation.peer.principal = { kind: 'tenant-user', userId: admin.id }
    const adminView = controller.describe()
    assert.equal(adminView.writable, true)
    assert.equal(adminView.namespaces.length, 3)
  })
})

test('resolvePeerForRequest authorizes top-level plugin routes like /dsh-claude-style/* for allowed sub-users', async () => {
  await withTempStore(async (store) => {
    await store.createUser({ username: 'admin', password: 'password123', role: 'admin' })
    const allowed = await store.createUser({
      username: 'alice',
      password: 'password123',
      role: 'user',
      allowedPlugins: ['dsh-claude-style'],
    })
    const denied = await store.createUser({
      username: 'bob',
      password: 'password123',
      role: 'user',
      allowedPlugins: ['dsh-weknora-visual'],
    })

    const browserPeer = { id: 'browser-owner', principal: { kind: 'owner' }, async dispose() {} }
    const fakeConnection = {
      browserPeer,
      createPeer({ principal }) {
        return { id: `peer-${principal.userId}`, principal, async dispose() {} }
      },
      admit() {
        return { rejection: 401 }
      },
    }

    const guard = new TenantConnectionGuard(store, () => resolveConfig({ enabled: true }))

    assert.equal(guard.resolvePeerForRequest(fakeConnection, allowed, '/dsh-claude-style/brand'), browserPeer)
    assert.equal(
      guard.resolvePeerForRequest(fakeConnection, allowed, '/dsh-claude-style/appearance-overlays'),
      browserPeer,
    )
    assert.equal(guard.resolvePeerForRequest(fakeConnection, allowed, '/dsh-claude-style/usage'), browserPeer)

    // Core tenant routes & DSH 0.3 /api/<namespace>/* RPCs must NEVER escalate to browserPeer even with wildcard/matching allowedPlugins
    const wildcardUser = await store.createUser({
      username: 'charlie',
      password: 'password123',
      role: 'user',
      allowedPlugins: ['*', 'session-helper', 'models-extra', 'dsh-claude-style'],
    })
    assert.notEqual(guard.resolvePeerForRequest(fakeConnection, allowed, '/'), browserPeer)
    assert.notEqual(guard.resolvePeerForRequest(fakeConnection, allowed, '/api/remote.mux'), browserPeer)
    for (const coreRpcPath of [
      '/api/session/list',
      '/api/session/create',
      '/api/session/selectModel',
      '/api/models/catalog',
      '/api/settings/describe',
      '/api/workspace/create',
      '/api/directoryPicker/list',
    ]) {
      assert.notEqual(
        guard.resolvePeerForRequest(fakeConnection, wildcardUser, coreRpcPath),
        browserPeer,
        `expected ${coreRpcPath} to stay on tenant-user peer`,
      )
    }
    // Third-party plugin routes still get browserPeer for authorized users
    assert.equal(guard.resolvePeerForRequest(fakeConnection, wildcardUser, '/dsh-claude-style/brand'), browserPeer)
    assert.equal(guard.resolvePeerForRequest(fakeConnection, wildcardUser, '/api/weknora-visual/kbs'), browserPeer)

    // Unauthorized sub-user does not get browserPeer for /dsh-claude-style/*
    assert.notEqual(guard.resolvePeerForRequest(fakeConnection, denied, '/dsh-claude-style/brand'), browserPeer)
  })
})

test('installSessionOwnershipHook pre-binds sessionId before origCreate so workspace/follow admits attached session immediately', async () => {
  await withTempStore(async (store, dir) => {
    const alice = await store.createUser({
      username: 'alice',
      password: 'password123',
      role: 'user',
      workspaceId: 'ws-alice',
      workspaceDir: join(dir, 'tenants', 'alice'),
    })

    let ownerDuringAttach
    let receivedSessionId
    const controller = {
      ctx: {
        invocation: {
          peer: { principal: { kind: 'tenant-user', userId: alice.id, username: 'alice', role: 'user' } },
        },
      },
      async create(req) {
        receivedSessionId = req.sessionId
        // Simulates workspace.attachSession(sessionId) firing workspace/follow while origCreate is running
        ownerDuringAttach = store.getSessionOwner(req.sessionId)
        return { sessionId: req.sessionId }
      },
      async fork() {
        return { sessionId: 'fork-1' }
      },
    }

    installSessionOwnershipHook(controller, store)
    const created = await controller.create({ workspaceId: 'ws-alice' })

    assert.ok(receivedSessionId && typeof receivedSessionId === 'string')
    assert.equal(ownerDuringAttach, alice.id)
    assert.equal(created.sessionId, receivedSessionId)
    assert.equal(store.getSessionOwner(created.sessionId), alice.id)

    // Failed creation rolls back pre-bound sessionId cleanly
    const failingController = {
      ctx: controller.ctx,
      async create(req) {
        receivedSessionId = req.sessionId
        throw new Error('boom')
      },
      async fork() {
        return { sessionId: 'fork-2' }
      },
    }
    installSessionOwnershipHook(failingController, store)
    await assert.rejects(() => failingController.create({ workspaceId: 'ws-alice' }), /boom/)
    assert.equal(store.getSessionOwner(receivedSessionId), undefined)
  })
})

test('installModelGovernanceHook filters DSH 0.3 modelController.catalog(), rewrites default/routableProviders, and keeps internal calls unfiltered', async () => {
  await withTempStore(async (store) => {
    const alice = await store.createUser({
      username: 'alice',
      password: 'password123',
      role: 'user',
      allowedModels: ['openai/gpt-4o-mini'],
    })

    const fullCatalog = {
      default: { provider: 'deepseek', model: 'deepseek-reasoner' },
      routableProviders: ['deepseek', 'openai'],
      groups: [
        { id: 'deepseek', name: 'DeepSeek', models: [{ id: 'deepseek-chat' }, { id: 'deepseek-reasoner' }] },
        { id: 'openai', name: 'OpenAI', models: [{ id: 'gpt-4o' }, { id: 'gpt-4o-mini' }] },
      ],
      failures: [
        { id: 'anthropic', name: 'Anthropic', message: 'missing key' },
        { id: 'openai', name: 'OpenAI', message: 'partial' },
      ],
    }

    const modelController = {
      async catalog() {
        return fullCatalog
      },
    }

    installModelGovernanceHook(modelController, store)

    // 1. Internal call (e.g. admin console listModels, no ctx.invocation.peer) gets full unfiltered catalog
    const internalResult = await modelController.catalog()
    assert.equal(internalResult.groups.length, 2)
    assert.equal(internalResult.default.provider, 'deepseek')

    // 2. Sub-user RPC call (via Cordis extended receiver with ctx.invocation.peer) gets strictly filtered catalog
    const scopedReceiver = Object.create(modelController)
    scopedReceiver.ctx = {
      invocation: {
        peer: { principal: { kind: 'tenant-user', userId: alice.id } },
      },
    }
    const subResult = await scopedReceiver.catalog()
    assert.deepEqual(
      subResult.groups.map((g) => ({ id: g.id, models: g.models.map((m) => m.id) })),
      [{ id: 'openai', models: ['gpt-4o-mini'] }],
    )
    assert.deepEqual(subResult.routableProviders, ['openai'])
    assert.deepEqual(subResult.default, { provider: 'openai', model: 'gpt-4o-mini' })
    assert.deepEqual(
      subResult.failures.map((f) => f.id),
      ['openai'],
    )
  })
})

test('auth /status and /me include personal usage summary, 14-day trend, and sessionCount for sub-users', async () => {
  await withTempStore(async (store) => {
    const alice = await store.createUser({
      username: 'alice',
      password: 'password123',
      role: 'user',
      quota: { dailyRequests: 100, dailyTokens: 50000, monthlyTokens: 500000 },
    })
    await store.bindSessionOwner('sess-a1', alice.id)
    await store.bindSessionOwner('sess-a2', alice.id)
    await store.recordUsage(alice.id, 1200, 800)

    const handlers = createAuthHandlers({
      store,
      getConfig: () => resolveConfig({ enabled: true }),
      isSecure: () => false,
      authenticateRequest: () => alice,
      authenticateFetchRequest: () => alice,
      onUserRevoked: () => {},
    })

    let statusBody = ''
    await handlers.handleAuthPrefix(
      { method: 'GET', url: '/plugins/dsh-multi-tenancy/auth/status', headers: {} },
      {
        writeHead() {},
        end(chunk) {
          statusBody = String(chunk ?? '')
        },
      },
    )
    const parsed = JSON.parse(statusBody)
    assert.equal(parsed.authenticated, true)
    assert.equal(parsed.user.sessionCount, 2)
    assert.equal(parsed.user.usage.daily.requests, 1)
    assert.equal(parsed.user.usage.daily.inputTokens, 1200)
    assert.equal(parsed.user.usage.daily.outputTokens, 800)
    assert.equal(parsed.user.usage.daily.totalTokens, 2000)
    assert.equal(parsed.user.usage.monthlyTokens, 2000)
    assert.equal(parsed.user.usage.trend.length, 14)
  })
})
