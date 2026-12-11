import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import {
  createDesktopAdminFetchHandler,
  DESKTOP_ADMIN_ROUTE,
} from '../lib/api/admin-routes.js'
import { installSessionCreateAccessGuard } from '../lib/access/policy.js'
import { installSessionOwnershipHook } from '../lib/access/session-owner.js'
import { TenantConnectionGuard, TENANT_TOKEN_HEADER } from '../lib/auth/connection-guard.js'
import { createAuthHandlers, DESKTOP_AUTH_ROUTE } from '../lib/auth/routes.js'
import { resolveConfig } from '../lib/config.js'
import { installModelGovernanceHook } from '../lib/llm/model-governor.js'
import { createLlmQuotaInterceptor } from '../lib/llm/quota-tracker.js'
import { installGlobalToolGuard } from '../lib/plugins/tool-governor.js'
import { TenantStore } from '../lib/store/tenant-store.js'

async function withTempStore(fn) {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-mt-desktop-'))
  try {
    const store = new TenantStore(join(dir, 'multi-tenancy.json'))
    await store.load()
    await fn(store, dir)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

test('desktop fetch auth & admin routes support full bootstrap, login, user management, password change, and logout', async () => {
  await withTempStore(async (store) => {
    const getConfig = () => resolveConfig({ enabled: store.getEnabledOverride() ?? true })
    const guard = new TenantConnectionGuard(store, getConfig)
    const authHandlers = createAuthHandlers({
      store,
      getConfig,
      isSecure: () => false,
      authenticateRequest: (req) => guard.authenticateRequest(req),
      authenticateFetchRequest: (req) => guard.authenticateFetchRequest(req),
      onDesktopSessionChange: (token) => guard.setDesktopSessionToken(token),
      onUserRevoked: (userId) => guard.revokeUser(userId),
    })
    const adminFetch = createDesktopAdminFetchHandler({
      store,
      getConfig,
      authenticateRequest: (req) => guard.authenticateRequest(req),
      authenticateFetchRequest: (req) => guard.authenticateFetchRequest(req),
      onUserRevoked: (userId) => guard.revokeUser(userId),
      onPolicyChanged: () => {},
      onUserCreated: async () => {},
      listTools: () => [{ name: 'bash', description: 'shell', category: 'shell', highRisk: true }],
      listModels: async () => [{ id: 'deepseek/deepseek-chat', provider: 'deepseek', model: 'deepseek-chat', label: 'DeepSeek Chat' }],
      listPlugins: async () => [],
    })

    // 1. Initial status: needsBootstrap = true
    const status0 = await authHandlers.handleDesktopAuthFetch(
      new Request(`http://dsh.internal${DESKTOP_AUTH_ROUTE}?action=status`),
    )
    assert.equal(status0.status, 200)
    const status0Json = await status0.json()
    assert.equal(status0Json.needsBootstrap, true)
    assert.equal(status0Json.authenticated, false)
    assert.equal(status0Json.mode, 'desktop')

    // 2. Bootstrap admin
    const bootRes = await authHandlers.handleDesktopAuthFetch(
      new Request(`http://dsh.internal${DESKTOP_AUTH_ROUTE}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'bootstrap', username: 'admin', password: 'secret123', displayName: '管理员' }),
      }),
    )
    assert.equal(bootRes.status, 200)
    const bootJson = await bootRes.json()
    assert.equal(bootJson.user.role, 'admin')
    assert.ok(typeof bootJson.token === 'string' && bootJson.token.startsWith('v1.'))
    const adminToken = bootJson.token

    // 3. Admin overview & create sub-user via desktop admin route
    const ovRes = await adminFetch(
      new Request(`http://dsh.internal${DESKTOP_ADMIN_ROUTE}?action=overview`, {
        headers: { [TENANT_TOKEN_HEADER]: adminToken },
      }),
    )
    assert.equal(ovRes.status, 200)
    const ovJson = await ovRes.json()
    assert.equal(ovJson.users.length, 1)

    const createRes = await adminFetch(
      new Request(`http://dsh.internal${DESKTOP_ADMIN_ROUTE}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', [TENANT_TOKEN_HEADER]: adminToken },
        body: JSON.stringify({
          action: 'create-user',
          user: {
            username: 'alice',
            password: 'password123',
            role: 'user',
            allowShell: false,
            allowedModels: ['deepseek/deepseek-chat'],
          },
        }),
      }),
    )
    assert.equal(createRes.status, 201)
    const createdUser = (await createRes.json()).user

    // 4. Toggle config via desktop admin route
    const cfgRes = await adminFetch(
      new Request(`http://dsh.internal${DESKTOP_ADMIN_ROUTE}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', [TENANT_TOKEN_HEADER]: adminToken },
        body: JSON.stringify({ action: 'set-config', enabled: false }),
      }),
    )
    assert.equal(cfgRes.status, 200)
    assert.equal((await cfgRes.json()).enabled, false)
    await store.setEnabledOverride(true)

    // 5. Login as normal user -> admin route must return 403
    const loginRes = await authHandlers.handleDesktopAuthFetch(
      new Request(`http://dsh.internal${DESKTOP_AUTH_ROUTE}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'login', username: 'alice', password: 'password123' }),
      }),
    )
    assert.equal(loginRes.status, 200)
    const aliceToken = (await loginRes.json()).token
    assert.equal(guard.getDesktopActiveUser()?.username, 'alice')

    const forbiddenAdmin = await adminFetch(
      new Request(`http://dsh.internal${DESKTOP_ADMIN_ROUTE}?action=overview`, {
        headers: { [TENANT_TOKEN_HEADER]: aliceToken },
      }),
    )
    assert.equal(forbiddenAdmin.status, 403)

    // 6. Change password invalidates old token and returns a fresh valid token
    const chPwdRes = await authHandlers.handleDesktopAuthFetch(
      new Request(`http://dsh.internal${DESKTOP_AUTH_ROUTE}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', [TENANT_TOKEN_HEADER]: aliceToken },
        body: JSON.stringify({ action: 'change-password', currentPassword: 'password123', newPassword: 'newpassword123' }),
      }),
    )
    assert.equal(chPwdRes.status, 200)
    const newAliceToken = (await chPwdRes.json()).token
    assert.notEqual(newAliceToken, aliceToken)

    // Old token rejected
    const oldMeRes = await authHandlers.handleDesktopAuthFetch(
      new Request(`http://dsh.internal${DESKTOP_AUTH_ROUTE}?action=me`, {
        headers: { [TENANT_TOKEN_HEADER]: aliceToken },
      }),
    )
    assert.equal(oldMeRes.status, 401)

    // New token accepted
    const newMeRes = await authHandlers.handleDesktopAuthFetch(
      new Request(`http://dsh.internal${DESKTOP_AUTH_ROUTE}?action=me`, {
        headers: { [TENANT_TOKEN_HEADER]: newAliceToken },
      }),
    )
    assert.equal(newMeRes.status, 200)

    // 7. Logout clears host desktop active user
    const logoutRes = await authHandlers.handleDesktopAuthFetch(
      new Request(`http://dsh.internal${DESKTOP_AUTH_ROUTE}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', [TENANT_TOKEN_HEADER]: newAliceToken },
        body: JSON.stringify({ action: 'logout' }),
      }),
    )
    assert.equal(logoutRes.status, 200)
    assert.equal(guard.getDesktopActiveUser(), undefined)

    // 8. Admin deletes alice via desktop admin route
    const delRes = await adminFetch(
      new Request(`http://dsh.internal${DESKTOP_ADMIN_ROUTE}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', [TENANT_TOKEN_HEADER]: adminToken },
        body: JSON.stringify({ action: 'delete-user', userId: createdUser.id }),
      }),
    )
    assert.equal(delRes.status, 200)
    assert.equal(store.getUserById(createdUser.id), undefined)
  })
})

test('desktop active user fallback enforces workspace isolation, model whitelist, tool guard, and quota without webServer', async () => {
  await withTempStore(async (store, dir) => {
    const user = await store.createUser({
      username: 'bob',
      password: 'password123',
      role: 'user',
      allowShell: false,
      allowedModels: ['deepseek/deepseek-chat'],
      workspaceDir: join(dir, 'tenants', 'bob'),
      quota: { dailyRequests: 1, dailyTokens: 0, monthlyTokens: 0 },
    })

    const getDesktopActiveUser = () => store.getUserById(user.id)

    // 1. Session ownership & workspace isolation (no peer.principal.userId, as in Electron browserPeer)
    let capturedCwd
    const controller = {
      ctx: { invocation: { peer: { principal: { kind: 'owner' } } } },
      async create(req) {
        capturedCwd = req.cwd
        return { sessionId: 'sess-desktop-1' }
      },
      async fork() {
        return { sessionId: 'sess-desktop-2' }
      },
      async modelCatalog() {
        return {
          groups: [
            {
              id: 'deepseek',
              models: [{ id: 'deepseek-chat' }, { id: 'deepseek-reasoner' }],
            },
          ],
        }
      },
      async selectModel() {
        return { ok: true }
      },
    }

    installSessionOwnershipHook(controller, store, undefined, getDesktopActiveUser)
    installModelGovernanceHook(controller, store, getDesktopActiveUser)

    await controller.create({ cwd: '/some/other/path' })
    assert.equal(capturedCwd, join(dir, 'tenants', 'bob'))
    assert.equal(store.getSessionOwner('sess-desktop-1'), user.id)

    // 2. Model catalog filtered & unauthorized model blocked
    const catalog = await controller.modelCatalog()
    assert.deepEqual(catalog.groups[0].models.map((m) => m.id), ['deepseek-chat'])
    await assert.rejects(
      () => controller.selectModel({ provider: 'deepseek', model: 'deepseek-reasoner' }),
      /未被授权使用模型/,
    )

    // 3. Tool guard blocks shell tool even for unbound legacy session in Desktop mode
    let registeredGuard
    installGlobalToolGuard(
      {
        guard(fn) {
          registeredGuard = fn
          return () => {}
        },
      },
      store,
      getDesktopActiveUser,
    )
    const shellDeny = registeredGuard({ name: 'pwsh', agent: { sessionId: 'legacy-session' } })
    assert.match(shellDeny, /未获授权使用本地 Shell 工具/)

    // 4. LLM quota interceptor enforces quota in Desktop mode
    const interceptor = createLlmQuotaInterceptor(store, getDesktopActiveUser)
    for await (const _ of interceptor({ provider: 'deepseek', model: 'deepseek-chat' }, async function* () {
      yield { type: 'done', usage: { inputTokens: 10, outputTokens: 20 } }
    })) {
      // consume
    }
    await assert.rejects(async () => {
      for await (const _ of interceptor({ provider: 'deepseek', model: 'deepseek-chat' }, async function* () {
        yield { type: 'done' }
      })) {
        // consume
      }
    }, /今日请求次数已达配额上限/)
  })
})

test('session.create never passes both workspaceId and cwd, and session/create guard allows new unowned sessionId', async () => {
  await withTempStore(async (store, dir) => {
    const admin = await store.createUser({
      username: 'admin',
      password: 'password123',
      role: 'admin',
      workspaceId: 'ws-admin',
      workspaceDir: join(dir, 'tenants', 'admin'),
    })
    const alice = await store.createUser({
      username: 'alice',
      password: 'password123',
      role: 'user',
      workspaceId: 'ws-alice',
      workspaceDir: join(dir, 'tenants', 'alice'),
    })
    const bob = await store.createUser({
      username: 'bob',
      password: 'password123',
      role: 'user',
      workspaceId: 'ws-bob',
      workspaceDir: join(dir, 'tenants', 'bob'),
    })
    await store.bindSessionOwner('sess-bob-existing', bob.id)

    // 1. session.create with workspaceId + workspaceDir on user must strip cwd and send only workspaceId
    let receivedReq
    const controller = {
      ctx: {
        invocation: {
          peer: { principal: { kind: 'tenant-user', userId: alice.id, username: 'alice', role: 'user' } },
        },
      },
      async create(req) {
        receivedReq = req
        return { sessionId: 'sess-alice-new' }
      },
      async fork() {
        return { sessionId: 'sess-alice-fork' }
      },
    }
    installSessionOwnershipHook(controller, store)
    await controller.create({ workspaceId: 'ws-bob', cwd: '/unauthorized/dir' })
    assert.equal(receivedReq.workspaceId, 'ws-alice')
    assert.equal(receivedReq.cwd, undefined)

    // 2. installSessionCreateAccessGuard allows new unowned sessionId, blocks foreign sessionId/workspaceId
    const fakeRemoteAccess = {
      decide() {
        return { kind: 'deny', reason: '无权访问该会话（会话按用户隔离）' }
      },
    }
    installSessionCreateAccessGuard(fakeRemoteAccess, store, () => resolveConfig({}))

    // Alice creating a brand-new session in her own workspace -> allow
    assert.deepEqual(
      fakeRemoteAccess.decide({
        principal: { kind: 'tenant-user', userId: alice.id },
        action: 'session/create',
        resources: [
          { kind: 'workspace', id: 'ws-alice' },
          { kind: 'session', id: 'sess-brand-new-uuid' },
        ],
      }),
      { kind: 'allow' },
    )

    // Admin creating a brand-new session in any workspace -> allow
    assert.deepEqual(
      fakeRemoteAccess.decide({
        principal: { kind: 'tenant-user', userId: admin.id },
        action: 'session/create',
        resources: [
          { kind: 'workspace', id: 'ws-any-external' },
          { kind: 'session', id: 'sess-admin-new-uuid' },
        ],
      }),
      { kind: 'allow' },
    )

    // Alice attempting to reuse Bob's existing session -> deny
    assert.equal(
      fakeRemoteAccess.decide({
        principal: { kind: 'tenant-user', userId: alice.id },
        action: 'session/create',
        resources: [
          { kind: 'workspace', id: 'ws-alice' },
          { kind: 'session', id: 'sess-bob-existing' },
        ],
      }).kind,
      'deny',
    )

    // Alice attempting to create in Bob's workspace -> deny
    assert.equal(
      fakeRemoteAccess.decide({
        principal: { kind: 'tenant-user', userId: alice.id },
        action: 'session/create',
        resources: [
          { kind: 'workspace', id: 'ws-bob' },
          { kind: 'session', id: 'sess-brand-new-uuid-2' },
        ],
      }).kind,
      'deny',
    )
  })
})
