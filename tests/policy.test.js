import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createMultiTenancyPolicy } from '../lib/access/policy.js'
import { resolveConfig } from '../lib/config.js'
import { TenantStore } from '../lib/store/tenant-store.js'

function isAllowed(policy, principal, action, resource) {
  const bindings = policy.bindings(principal)
  for (const b of bindings) {
    if (b.resource.kind !== resource.kind) continue
    if (resource.kind !== 'global' && b.resource.id !== resource.id) continue
    if (!b.role.actions.includes(action)) continue
    if (b.condition) {
      const res = b.condition({ action, resource })
      if (res.kind === 'deny') continue
    }
    return true
  }
  return false
}

test('RBAC policy strictly isolates sessions/workspaces and blocks admin endpoints for normal users', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-mt-policy-'))
  try {
    const store = new TenantStore(join(dir, 'store.json'))
    await store.load()

    const admin = await store.createUser({ username: 'admin', password: 'Password123', role: 'admin' })
    const alice = await store.createUser({ username: 'alice', password: 'Password123', role: 'user', allowShell: false })
    const bob = await store.createUser({ username: 'bob', password: 'Password123', role: 'user', allowShell: true })

    await store.bindSessionOwner('sess-alice-1', alice.id)
    await store.bindSessionOwner('sess-bob-1', bob.id)
    await store.bindWorkspaceOwner('ws-alice', alice.id)
    await store.bindWorkspaceOwner('ws-bob', bob.id)

    const policy = createMultiTenancyPolicy(store, () => resolveConfig({ allowAdminViewAllSessions: false }))

    const alicePrincipal = { kind: 'tenant-user', userId: alice.id, username: 'alice', role: 'user' }
    const bobPrincipal = { kind: 'tenant-user', userId: bob.id, username: 'bob', role: 'user' }
    const adminPrincipal = { kind: 'tenant-user', userId: admin.id, username: 'admin', role: 'admin' }

    // 会话隔离：Alice 只能看自己的会话，不能越权访问 Bob 的会话
    assert.equal(isAllowed(policy, alicePrincipal, 'session/prompt', { kind: 'session', id: 'sess-alice-1' }), true)
    assert.equal(isAllowed(policy, alicePrincipal, 'session/prompt', { kind: 'session', id: 'sess-bob-1' }), false)

    // 工作区隔离
    assert.equal(isAllowed(policy, alicePrincipal, 'workspaceFiles/list', { kind: 'workspace', id: 'ws-alice' }), true)
    assert.equal(isAllowed(policy, alicePrincipal, 'workspaceFiles/list', { kind: 'workspace', id: 'ws-bob' }), false)

    // 管理接口：普通用户可只读 settings/describe（继承管理员的皮肤与插件设置），但禁止修改 settings 与访问 credentials/pluginManager，管理员全允许
    assert.equal(isAllowed(policy, alicePrincipal, 'settings/describe', { kind: 'global' }), true)
    assert.equal(isAllowed(policy, alicePrincipal, 'settings/update', { kind: 'global' }), false)
    assert.equal(isAllowed(policy, alicePrincipal, 'settings/replace', { kind: 'global' }), false)
    assert.equal(isAllowed(policy, alicePrincipal, 'settings/mutate', { kind: 'global' }), false)
    assert.equal(isAllowed(policy, alicePrincipal, 'credentials/list', { kind: 'global' }), false)
    assert.equal(isAllowed(policy, alicePrincipal, 'pluginManager/install', { kind: 'global' }), false)
    assert.equal(isAllowed(policy, adminPrincipal, 'settings/describe', { kind: 'global' }), true)
    assert.equal(isAllowed(policy, adminPrincipal, 'settings/update', { kind: 'global' }), true)
    assert.equal(isAllowed(policy, adminPrincipal, 'pluginManager/install', { kind: 'global' }), true)

    // Shell/Terminal 开关
    assert.equal(isAllowed(policy, alicePrincipal, 'terminal/create', { kind: 'global' }), false)
    assert.equal(isAllowed(policy, bobPrincipal, 'terminal/create', { kind: 'global' }), true)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('TenantStore persists allowedKnowledgeBases and weknoraAllowWrite cleanly across reloads', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-mt-kb-'))
  try {
    const filePath = join(dir, 'store.json')
    const store = new TenantStore(filePath)
    await store.load()

    const admin = await store.createUser({ username: 'admin', password: 'password123', role: 'admin' })
    const alice = await store.createUser({
      username: 'alice',
      password: 'password123',
      role: 'user',
      allowedKnowledgeBases: ['kb-oa', ' kb-oa ', 'kb-hr'],
      weknoraAllowWrite: false,
    })

    assert.deepEqual(admin.allowedKnowledgeBases, [])
    assert.equal(admin.weknoraAllowWrite, true)
    assert.deepEqual(alice.allowedKnowledgeBases, ['kb-oa', 'kb-hr'])
    assert.equal(alice.weknoraAllowWrite, false)

    await store.updateUser(alice.id, {
      allowedKnowledgeBases: ['kb-pc9527'],
      weknoraAllowWrite: true,
    })

    const reloaded = new TenantStore(filePath)
    await reloaded.load()
    const aliceAfter = reloaded.getUserById(alice.id)
    assert.deepEqual(aliceAfter?.allowedKnowledgeBases, ['kb-pc9527'])
    assert.equal(aliceAfter?.weknoraAllowWrite, true)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
