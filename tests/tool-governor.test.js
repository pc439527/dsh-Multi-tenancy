import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { computeDeniedToolsForUser, installGlobalToolGuard, isToolAllowedForUser } from '../lib/plugins/tool-governor.js'
import { TenantStore } from '../lib/store/tenant-store.js'

test('tool governor blocks shell tools by default and enforces allow/deny patterns', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-mt-tools-'))
  try {
    const store = new TenantStore(join(dir, 'store.json'))
    await store.load()

    const alice = await store.createUser({
      username: 'alice',
      password: 'Password123',
      role: 'user',
      allowShell: false,
      deniedTools: ['jumpserver_*', 'web_fetch'],
    })

    // Shell 工具默认禁用
    assert.equal(isToolAllowedForUser(alice, 'bash').allowed, false)
    assert.equal(isToolAllowedForUser(alice, 'pwsh').allowed, false)
    assert.equal(isToolAllowedForUser(alice, 'terminal').allowed, false)

    // 黑名单与通配符生效
    assert.equal(isToolAllowedForUser(alice, 'jumpserver_exec').allowed, false)
    assert.equal(isToolAllowedForUser(alice, 'web_fetch').allowed, false)

    // 未禁用的普通插件工具放行
    assert.equal(isToolAllowedForUser(alice, 'weknora_search').allowed, true)

    const denied = computeDeniedToolsForUser(alice, ['bash', 'weknora_search', 'jumpserver_exec'])
    assert.deepEqual(denied, ['bash', 'jumpserver_exec'])

    // 全局 guard 按会话归属拦截
    await store.bindSessionOwner('sess-a', alice.id)
    let registeredGuard
    const fakeTools = {
      guard(fn) {
        registeredGuard = fn
        return () => {}
      },
    }
    installGlobalToolGuard(fakeTools, store)
    assert.equal(typeof registeredGuard({ name: 'bash', agent: { sessionId: 'sess-a' } }), 'string')
    assert.equal(registeredGuard({ name: 'weknora_search', agent: { sessionId: 'sess-a' } }), undefined)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
