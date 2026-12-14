import assert from 'node:assert/strict'
import test from 'node:test'
import { apply } from '../lib/index.js'
import { detectDesktopHost } from '../lib/runtime-env.js'
import { PLUGIN_BRIDGE_SYMBOL } from '../lib/store/types.js'

test('detectDesktopHost accurately distinguishes DSH Desktop from DSH Web launched via Electron binary', () => {
  // 1. Real macOS DSH Desktop process argv
  const desktopRes = detectDesktopHost({
    argv: [
      '/Applications/DeepSeek Harness.app/Contents/MacOS/DeepSeek Harness',
      '--expose-internals',
      '/Applications/DeepSeek Harness.app/Contents/Resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-desktop-host/lib/index.js',
      '/Applications/DeepSeek Harness.app/Contents/Resources/app.asar/dsh',
      '/Users/kinder/.dsh/profiles/desktop',
    ],
    cwd: '/Users/kinder/.dsh/profiles/desktop',
  })
  assert.equal(desktopRes.isDesktop, true)

  // 2. Real macOS `dsh web` launched through DeepSeek Harness.app + cli.js web MUST NOT be misclassified as Desktop
  const webViaElectronRes = detectDesktopHost({
    argv: [
      '/Applications/DeepSeek Harness.app/Contents/Resources/../MacOS/DeepSeek Harness',
      '--expose-internals',
      '/Applications/DeepSeek Harness.app/Contents/Resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-desktop-host/lib/cli.js',
      'web',
      '--host',
      '127.0.0.1',
      '--port',
      '3080',
    ],
    cwd: '/Users/kinder/.dsh/profiles/web',
  })
  assert.equal(webViaElectronRes.isDesktop, false)
  assert.equal(webViaElectronRes.reason, 'argv:cli-web')

  // 3. Registry containing @deepseek-ai/dsh-desktop-host
  const registryRes = detectDesktopHost({
    argv: ['node', 'server.js'],
    registeredPluginNames: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-desktop-host'],
  })
  assert.equal(registryRes.isDesktop, true)
  assert.equal(registryRes.reason, 'registry:dsh-desktop-host')

  // 4. Explicit override env vars
  assert.equal(
    detectDesktopHost({
      argv: ['node', '/Users/test/.dsh/profiles/desktop'],
      env: { DSH_MULTI_TENANCY_FORCE_WEB: '1' },
    }).isDesktop,
    false,
  )
  assert.equal(
    detectDesktopHost({
      argv: ['node', 'dsh', 'web'],
      env: { DSH_MULTI_TENANCY_DESKTOP_SLEEP: '1' },
    }).isDesktop,
    true,
  )
})

test('apply() enters safe sleep mode in Desktop host without mounting auth/RBAC/tool/llm guards', async () => {
  const injectedServices = []
  const registeredFetchRoutes = new Map()
  const registeredWebRoutes = []
  const disposers = []
  const logs = []

  const fakeCtx = {
    baseDir: '/Users/kinder/.dsh/profiles/desktop',
    logger: {
      info: (...args) => logs.push(['info', ...args]),
      warn: (...args) => logs.push(['warn', ...args]),
      error: (...args) => logs.push(['error', ...args]),
    },
    get(service) {
      if (service === 'homePaths') return { home: '/tmp/dsh-test-home', profile: 'desktop' }
      if (service === 'connection') {
        return {
          fetch: {
            register(route) {
              registeredFetchRoutes.set(route.path, route)
              return async () => {
                registeredFetchRoutes.delete(route.path)
              }
            },
          },
        }
      }
      if (service === 'webServer') {
        return {
          register(route) {
            registeredWebRoutes.push(route)
            return () => {}
          },
        }
      }
      return undefined
    },
    on() {
      throw new Error('Desktop sleep mode must not subscribe to webserver/llm events')
    },
    effect(fn) {
      const dispose = fn()
      if (typeof dispose === 'function') disposers.push(dispose)
      return () => {}
    },
    inject(services, cb) {
      injectedServices.push([...services])
      if (services.length === 1 && (services[0] === 'connection' || services[0] === 'webServer')) {
        cb(fakeCtx)
      }
    },
  }

  try {
    await apply(fakeCtx, { enabled: true })

    // Must NOT inject any security/isolation/auth guard services
    const flatInjected = injectedServices.flat()
    assert.equal(flatInjected.includes('connection.authentication'), false)
    assert.equal(flatInjected.includes('remoteAccess'), false)
    assert.equal(flatInjected.includes('sessionController'), false)
    assert.equal(flatInjected.includes('workspaceController'), false)
    assert.equal(flatInjected.includes('directoryPickerController'), false)
    assert.equal(flatInjected.includes('tools'), false)
    assert.equal(flatInjected.includes('llm'), false)

    // Must log a clear sleep warning
    assert.ok(logs.some(([level, msg]) => level === 'warn' && String(msg).includes('自动休眠')))

    // Bridge must report inactive and allow all
    const bridge = globalThis[PLUGIN_BRIDGE_SYMBOL]?.multiTenancy
    assert.ok(bridge)
    assert.equal(bridge.isEnabled(), false)
    assert.equal(bridge.getKnowledgePolicyForSession('any').active, false)
    assert.equal(bridge.getKnowledgePolicyForSession('any').pluginAllowed, true)

    // Desktop status route returns desktopUnsupported: true
    const authRoute = registeredFetchRoutes.get('/api/dsh-multi-tenancy/auth')
    assert.ok(authRoute)
    const statusRes = await authRoute.fetch(new Request('http://dsh.internal/api/dsh-multi-tenancy/auth?action=status'))
    assert.equal(statusRes.status, 200)
    const statusJson = await statusRes.json()
    assert.equal(statusJson.desktopUnsupported, true)
    assert.equal(statusJson.enabled, false)
    assert.equal(statusJson.needsBootstrap, false)

    // Web auth status route also returns desktopUnsupported: true without registering /login redirect
    assert.equal(registeredWebRoutes.some((r) => r.path === '/login'), false)
    const webAuthRoute = registeredWebRoutes.find((r) => r.path === '/plugins/dsh-multi-tenancy/auth')
    assert.ok(webAuthRoute)
    let webStatusCode = 0
    let webBody = ''
    await webAuthRoute.handler(
      { method: 'GET', url: '/plugins/dsh-multi-tenancy/auth/status' },
      {
        writeHead(code) {
          webStatusCode = code
        },
        end(body) {
          webBody = body
        },
      },
    )
    assert.equal(webStatusCode, 200)
    assert.equal(JSON.parse(webBody).desktopUnsupported, true)
  } finally {
    for (const d of disposers) await d()
  }
})
