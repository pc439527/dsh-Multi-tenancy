import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { filterModelCatalogForUser, isModelAllowedForUser } from '../lib/llm/model-governor.js'
import { checkUserQuota, createLlmQuotaInterceptor } from '../lib/llm/quota-tracker.js'
import { TenantStore } from '../lib/store/tenant-store.js'

test('model governor filters catalog and enforces allowlist', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-mt-llm-'))
  try {
    const store = new TenantStore(join(dir, 'store.json'))
    await store.load()

    const alice = await store.createUser({
      username: 'alice',
      password: 'Password123',
      role: 'user',
      allowedModels: ['deepseek/deepseek-chat'],
      quota: { dailyRequests: 2, dailyTokens: 1000, monthlyTokens: 5000 },
    })

    assert.equal(isModelAllowedForUser(alice, 'deepseek', 'deepseek-chat'), true)
    assert.equal(isModelAllowedForUser(alice, 'deepseek', 'deepseek-reasoner'), false)

    const filtered = filterModelCatalogForUser(
      {
        groups: [
          {
            id: 'deepseek',
            models: [{ id: 'deepseek-chat' }, { id: 'deepseek-reasoner' }],
          },
          {
            id: 'openai',
            models: [{ id: 'gpt-4o' }],
          },
        ],
      },
      alice,
    )
    assert.equal(filtered.groups.length, 1)
    assert.deepEqual(
      filtered.groups[0].models.map((m) => m.id),
      ['deepseek-chat'],
    )

    // 配额拦截器测试
    await store.bindSessionOwner('sess-q1', alice.id)
    const interceptor = createLlmQuotaInterceptor(store)

    // 1. 未授权模型被拒绝
    await assert.rejects(async () => {
      for await (const _chunk of interceptor(
        { sessionId: 'sess-q1', provider: 'deepseek', model: 'deepseek-reasoner' },
        async function* () {
          yield { type: 'done' }
        },
      )) {
        // noop
      }
    }, /未被授权使用模型/)

    // 2. 授权模型正常消费并计入 Token
    for await (const _chunk of interceptor(
      { sessionId: 'sess-q1', provider: 'deepseek', model: 'deepseek-chat' },
      async function* () {
        yield { type: 'text', text: 'hi' }
        yield { type: 'usage', usage: { inputTokens: 600, outputTokens: 500 } }
      },
    )) {
      // noop
    }

    const summary = store.getUsageSummary(alice.id)
    assert.equal(summary.daily.requests, 1)
    assert.equal(summary.daily.totalTokens, 1100)

    // 3. 超过每日 Token 上限 (1000) 后下一次请求被拒绝
    const quotaAfter = checkUserQuota(store, alice)
    assert.equal(quotaAfter.allowed, false)
    assert.match(quotaAfter.reason ?? '', /Token 用量已达配额上限/)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
