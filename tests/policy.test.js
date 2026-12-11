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

    // 管理接口：普通用户禁止访问 settings/credentials/pluginManager，管理员允许
    assert.equal(isAllowed(policy, alicePrincipal, 'settings/describe', { kind: 'global' }), false)
    assert.equal(isAllowed(policy, alicePrincipal, 'credentials/list', { kind: 'global' }), false)
    assert.equal(isAllowed(policy, alicePrincipal, 'pluginManager/install', { kind: 'global' }), false)
    assert.equal(isAllowed(policy, adminPrincipal, 'settings/describe', { kind: 'global' }), true)
    assert.equal(isAllowed(policy, adminPrincipal, 'pluginManager/install', { kind: 'global' }), true)

    // Shell/Terminal 开关
    assert.equal(isAllowed(policy, alicePrincipal, 'terminal/create', { kind: 'global' }), false)
    assert.equal(isAllowed(policy, bobPrincipal, 'terminal/create', { kind: 'global' }), true)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
