import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { access } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const entry = fileURLToPath(new URL('../.output/server/index.mjs', import.meta.url))
await access(entry).catch(() => { throw new Error('Run pnpm build before pnpm test:ssr.') })
const server = spawn(process.execPath, [entry], {
  env: { ...process.env, NITRO_HOST: '127.0.0.1', NITRO_PORT: '0', NITRO_UNIX_SOCKET: '', TEST: '' },
  stdio: ['ignore', 'pipe', 'inherit'],
})
const closed = once(server, 'close')

try {
  let timer
  const origin = await new Promise((resolve, reject) => {
    let output = ''
    timer = setTimeout(() => reject(new Error('The built server did not bind a loopback port.')), 8000)
    server.stdout.setEncoding('utf8').on('data', (chunk) => {
      output = (output + chunk).slice(-2048)
      const address = output.match(/http:\/\/127\.0\.0\.1:\d+/)
      if (address) resolve(address[0])
    })
    void closed.then(([code]) => reject(new Error(`The built server exited (${code}).`)), reject)
  }).finally(() => clearTimeout(timer))

  const request = (path) => fetch(`${origin}${path}`, { redirect: 'manual', signal: AbortSignal.timeout(5000) })
  const locales = [
    ['', 'en-US', 'On your infrastructure.', 'a real task.', 'on your terms.'],
    ['/zh', 'zh-CN', '部署和权限，你做主', '具体的事开始。', '由你决定。'],
    ['/es', 'es-ES', 'En tu infraestructura.', 'una tarea real.', 'a tu manera.'],
    ['/pt', 'pt-BR', 'Na sua infraestrutura.', 'uma tarefa real.', 'seu jeito.'],
    ['/fr', 'fr-FR', 'Sur votre infrastructure.', 'une tâche réelle.', 'à votre façon.'],
    ['/ja', 'ja-JP', '自社の環境で運用。', '始めよう。', '自分たちで決める。'],
  ]
  for (const [prefix, locale, home, cases, hosting] of locales) {
    const docs = locale === 'en-US' ? 'https://linksense.org/doc/' : `https://linksense.org/doc/${locale}/`
    for (const [suffix, heading] of [['', home], ['/use-cases', cases], ['/self-hosted', hosting]]) {
      const path = (prefix + suffix) || '/'
      const response = await request(path)
      assert.equal(response.status, 200, path)
      const html = await response.text()
      const title = html.match(/<h1\b[^>]*>(.*?)<\/h1>/s)?.[1] ?? ''
      assert.ok(html.includes(`<html lang="${locale}"`), path)
      assert.ok(title.includes(heading), `SSR heading missing on ${path}`)
      assert.ok(html.includes(`href="${docs}"`), `Documentation link missing on ${path}`)
      assert.ok(html.includes('name="description"'), path)
      assert.ok(html.includes('href="/brand/linksense-icon.png"'), `Brand favicon missing on ${path}`)
      assert.equal(html.match(/src="\/brand\/linksense-lockup-light\.png"/g)?.length, 3, `Light header, menu, and footer logos missing on ${path}`)
      assert.equal(html.match(/src="\/brand\/linksense-lockup-dark\.png"/g)?.length, 3, `Dark header, menu, and footer logos missing on ${path}`)
      assert.equal(html.match(/src="\/brand\/linksense-icon\.png"/g)?.length, suffix ? 3 : 4, `Brand icons missing on ${path}`)
      assert.ok(html.includes('name="color-scheme" content="light dark"'), `System theme default missing on ${path}`)
      if (!process.env.VITE_SITE_URL) assert.ok(html.includes('noindex, nofollow'), path)
      if (!suffix) {
        assert.ok(html.includes('WorkBuddy') && html.includes('ChatGPT Enterprise'), `Product positioning missing on ${path}`)
        const film = locale === 'zh-CN'
          ? '/media/linksense-intro-zh-CN.mp4'
          : '/media/linksense-intro-en-US.mp4'
        const otherFilm = locale === 'zh-CN'
          ? '/media/linksense-intro-en-US.mp4'
          : '/media/linksense-intro-zh-CN.mp4'
        assert.ok(html.includes(`href="${film}"`), `Localized introduction film missing on ${path}`)
        assert.ok(!html.includes(`href="${otherFilm}"`), `Wrong introduction film on ${path}`)
        for (const theme of ['light', 'dark']) {
          assert.ok(html.includes(`src="/media/workspace-result-${theme}.webp"`), `Missing ${theme} workspace still on ${path}`)
        }
        for (const anchor of ['procurement', 'reporting', 'knowledge']) {
          assert.ok(html.includes(`href="${prefix}/use-cases#${anchor}"`), `Localized use case missing on ${path}`)
        }
        const story = ['id="workspace"', 'id="scenarios-title"', 'id="team-title"', 'id="ownership-title"'].map((name) => html.indexOf(name))
        assert.ok(story.every((position, index) => position >= 0 && (!index || position > story[index - 1])), `Homepage story order is wrong on ${path}`)
      }
      if (suffix === '/use-cases') {
        for (const anchor of ['procurement', 'reporting', 'knowledge', 'capability-sharing']) {
          assert.ok(html.includes(`id="${anchor}"`), `Linked example is missing on ${path}`)
        }
      }
      if (suffix === '/self-hosted') {
        const hero = html.slice(html.indexOf('<h1'), html.indexOf('id="profiles"'))
        assert.ok(hero.replace(/<wbr\s*\/?>/g, '').includes('curl -fsSL https://linksense.org/manager/install.sh | sh'), path)
        for (const edition of ['core', 'full']) {
          assert.ok(html.includes(`href="${docs}deploy/${edition}/"`), `Missing ${edition} guide on ${path}`)
        }
      }
    }
  }
  const alias = await request('/en/use-cases')
  assert.equal(alias.status, 308)
  assert.equal(alias.headers.get('location'), '/use-cases')
  const invalid = await request('/unavailable/use-cases')
  assert.equal(invalid.status, 404)
  assert.ok((await invalid.text()).includes('Page not found'))
  assert.equal((await request('/doc/deploy/core')).status, 404)

  for (const [path, type] of [
    ['/brand/linksense-icon.png', 'image/png'],
    ['/brand/linksense-lockup-light.png', 'image/png'],
    ['/brand/linksense-lockup-dark.png', 'image/png'],
    ['/favicon.ico', 'image/vnd.microsoft.icon'],
    ['/media/social.jpg', 'image/jpeg'],
  ]) {
    const asset = await request(path)
    assert.equal(asset.status, 200, path)
    assert.equal(asset.headers.get('content-type'), type, path)
    await asset.arrayBuffer()
  }
  for (const path of [
    '/media/linksense-intro-en-US.mp4',
    '/media/linksense-intro-zh-CN.mp4',
    '/media/product-demo.mp4',
  ]) {
    const film = await fetch(`${origin}${path}`, {
      headers: { Range: 'bytes=0-255' }, signal: AbortSignal.timeout(5000),
    })
    assert.equal(film.status, 206, path)
    assert.equal((await film.arrayBuffer()).byteLength, 256, path)
  }
  console.log('18 localized pages verified in SSR HTML; homepage story, example links, redirect, 404, brand and social images, and video range request passed.')
} finally {
  server.kill()
  await closed
}
