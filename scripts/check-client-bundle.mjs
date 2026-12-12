import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const ROOT = process.cwd()
const ALLOWED_EXTERNALS = new Set([
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
  '@deepseek-ai/cordis',
  '@deepseek-ai/dsh-client-runtime/client',
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-ui-slots/client',
])

function assert(cond, message) {
  if (!cond) {
    console.error(`[check-client-bundle] FAIL: ${message}`)
    process.exit(1)
  }
}

async function main() {
  const pkg = JSON.parse(await readFile(resolve(ROOT, 'package.json'), 'utf8'))
  assert(pkg.dsh?.client?.platform === 'web', 'package.json dsh.client.platform must be "web"')
  assert(
    pkg.exports?.['./client']?.default === './lib/client.js' || pkg.exports?.['./client'] === './lib/client.js',
    'package.json exports["./client"] must point to ./lib/client.js',
  )

  const hostIndex = await readFile(resolve(ROOT, 'lib/index.js'), 'utf8')
  assert(/export\s+(?:async\s+)?function\s+apply\b|export\s*\{[^}]*\bapply\b/.test(hostIndex), 'lib/index.js must export apply')

  const patch = await readFile(resolve(ROOT, 'cordis.patch.yml'), 'utf8')
  assert(patch.includes(`name: ${pkg.name}`), `cordis.patch.yml must reference name: ${pkg.name}`)

  const clientBundle = await readFile(resolve(ROOT, 'lib/client.js'), 'utf8')
  const expectedBanner = `window.__ModuleLoader__.load({ id: ${JSON.stringify(pkg.name)}, factory: (require) => {`
  const withoutSourceMap = clientBundle.replace(/\r?\n\/\/# sourceMappingURL=[^\r\n]+\s*$/, '').trimEnd()
  assert(clientBundle.trimStart().startsWith(expectedBanner), 'lib/client.js missing __ModuleLoader__.load banner')
  assert(withoutSourceMap.endsWith('return module.exports; } });'), 'lib/client.js missing closure footer')

  const requirePattern = /require\(\s*["'](@deepseek-ai\/[^"']+)["']\s*\)/g
  for (const match of clientBundle.matchAll(requirePattern)) {
    const dep = match[1]
    assert(ALLOWED_EXTERNALS.has(dep), `disallowed @deepseek-ai require in client bundle: ${dep}`)
  }

  assert(
    /require\(\s*["']react["']\s*\)/.test(clientBundle),
    'lib/client.js must externalize "react" via require("react"), not bundle a duplicate React copy',
  )
  assert(
    !clientBundle.includes('react.production.min.js') && !clientBundle.includes('react-jsx-runtime.production'),
    'lib/client.js must not inline react or react/jsx-runtime',
  )

  console.log(`[check-client-bundle] PASS (${pkg.name}, ${clientBundle.length} bytes)`)
}

main().catch((error) => {
  console.error('[check-client-bundle] ERROR:', error)
  process.exit(1)
})
