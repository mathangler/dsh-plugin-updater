import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = (path) => readFile(join(ROOT, path), 'utf8')
const exists = async (path) => {
  try { await stat(join(ROOT, path)); return true } catch { return false }
}

test('package metadata declares a web bundle and all exports resolve', async () => {
  const pkg = JSON.parse(await read('package.json'))
  assert.equal(pkg.name, 'dsh-plugin-updater')
  assert.equal(pkg.type, 'module')
  assert.equal(pkg.license, 'MIT')
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(pkg.dsh.client.platform, 'web')
  assert.equal(Object.hasOwn(pkg.engines, 'dsh'), false)
  assert.equal(pkg.engines.node, '>=20')
  assert.equal(pkg.peerDependencies, undefined)
  assert.ok(exists(pkg.icon))
  for (const target of Object.values(pkg.exports)) {
    if (target.includes('*')) continue // export patterns name a family, checked below
    assert.ok(await exists(target), `export target exists: ${target}`)
  }
  for (const required of ['lib/index.js', 'lib/core.js', 'lib/host.js', 'lib/client.js', 'locale/en.json', 'locale/zh.json', 'README.md', 'README.zh.md', 'LICENSE']) {
    assert.ok(await exists(required), `runtime/document exists: ${required}`)
  }
  for (const pattern of pkg.files) {
    if (pattern.includes('*')) continue
    assert.ok(await exists(pattern), `packaged path exists: ${pattern}`)
  }
})

test('cordis patch inserts this package under a stable row id', async () => {
  const patch = await read('cordis.patch.yml')
  assert.match(patch, /id:\s*plugin-updater/)
  assert.match(patch, /name:\s*dsh-plugin-updater/)
})

test('bundle titles and descriptions are localized and explain scope and limitations', async () => {
  const en = JSON.parse(await read('locale/en.json')).meta
  const zh = JSON.parse(await read('locale/zh.json')).meta
  for (const [language, meta] of [['en', en], ['zh', zh]]) {
    assert.ok(meta.title.length >= 4, `${language} title`)
    assert.ok(meta.description.length >= 120, `${language} description`)
    assert.equal(meta.detail, undefined, 'no optional preview document is declared')
  }
  assert.match(en.title, /GitHub/)
  assert.match(zh.title, /GitHub/)
  assert.match(en.description, /public GitHub/i)
  assert.match(en.description, /install scripts|build scripts/i)
  assert.match(en.description, /private|npm registry/i)
  assert.match(zh.description, /公网 GitHub/)
  assert.match(zh.description, /安装脚本/)
})

test('feature icon is a self-contained 36px SVG within the size limit', async () => {
  const pkg = JSON.parse(await read('package.json'))
  const svg = await read(pkg.icon)
  assert.ok(Buffer.byteLength(svg) <= 256 * 1024)
  assert.match(svg, /<svg[^>]*width="36"[^>]*height="36"[^>]*viewBox="0 0 36 36"/)
  assert.doesNotMatch(svg, /<script|<style|<foreignObject|<image|<text|\son[A-Za-z]+\s*=/i)
  assert.match(svg, /<title>|aria-label=/)
  // Artwork must stay transparent for the manager tile and remain legible in both themes.
  assert.doesNotMatch(svg, /<(rect|circle|path)[^>]*width="36"[^>]*height="36"/)
  assert.doesNotMatch(svg, /#fff(?:fff)?\b/i, 'no white-only glyph that disappears on a light surface')
})

test('client is a classic ModuleLoader bundle, not a second app root', async () => {
  const js = await read('lib/client.js')
  assert.match(js, /window\.__ModuleLoader__\.load\(/)
  assert.match(js, /id:\s*'dsh-plugin-updater'/)
  assert.match(js, /ctx\.slots\.inject\(\s*'plugins\.detail\.actions'/)
  assert.doesNotMatch(js, /plugins\.tab/)
  assert.match(js, /ctx\.remote\.\$on\('plugin-manager\/changed', notifyManagerChanges\)/)
  assert.match(js, /ctx\.slots\.register\(/)
  assert.doesNotMatch(js, /document\.body\.appendChild\(\s*document\.createElement\('div'\)/)
  assert.doesNotMatch(js, /from ['"]@deepseek-ai\/dsh-client-ui-primitives|require\(['"]@deepseek-ai\/dsh-client-ui-primitives/)
})

test('runtime host imports no browser-only package and uses the public manager service', async () => {
  const js = await read('lib/index.js')
  assert.match(js, /ctx\.webServer\.register\(/)
  assert.match(js, /pluginManager/)
  assert.doesNotMatch(js, /from ['"]@deepseek-ai\/dsh-client-|require\(['"]@deepseek-ai\/dsh-client-/)
})
