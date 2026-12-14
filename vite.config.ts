/// <reference types="vitest/config" />
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { defineConfig, type Plugin } from 'vite'

/** Every file under `dir`, as paths relative to it with forward slashes. */
function filesIn(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
}

/** Static landing pages, built next to the app and served (and cached) at their own URLs. */
const LANDING_PAGES = ['acerca/index.html', 'en/about/index.html']

/** Public files only crawlers and link previews use: the installed app never needs them offline. */
const NOT_PRECACHED = new Set(['og.png', 'robots.txt', 'sitemap.xml'])

/**
 * Writes sw.js from pwa/sw.js with the list of every built and public file to precache, and a
 * version that changes whenever any of them does (so a deploy replaces the old cache).
 * Landing pages are precached under their pretty URLs (/acerca/), the way they are navigated to.
 */
function serviceWorker(): Plugin {
  return {
    name: 'service-worker',
    apply: 'build',
    // Post: runs after Vite drops the empty JS chunks of the HTML entries, so none is listed.
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const publicFiles = filesIn('public').filter(
          (f) => !f.endsWith('.md') && !NOT_PRECACHED.has(f),
        )
        const built = Object.keys(bundle).filter((f) => !f.endsWith('.html') && !f.endsWith('.map'))
        const pages = LANDING_PAGES.map((f) => `/${f.replace(/index\.html$/, '')}`)
        const precache = [
          '/',
          ...pages,
          ...publicFiles.map((f) => `/${f}`),
          ...built.map((f) => `/${f}`),
        ]
        const hash = createHash('sha256')
        for (const f of built) hash.update(f)
        for (const f of publicFiles) hash.update(f).update(readFileSync(join('public', f)))
        for (const f of LANDING_PAGES) hash.update(f).update(readFileSync(f))
        const source = readFileSync('pwa/sw.js', 'utf8')
          .replace('__VERSION__', hash.digest('hex').slice(0, 12))
          .replace('__PRECACHE__', JSON.stringify(precache))
          .replace('__PAGES__', JSON.stringify(pages))
        this.emitFile({ type: 'asset', fileName: 'sw.js', source })
      },
    },
  }
}

export default defineConfig(({ command }) => ({
  // Dev only: HTTPS with a self-signed certificate, so a phone on the LAN may open the camera.
  plugins: [svelte(), command === 'serve' && basicSsl(), serviceWorker()],
  build: {
    // Fonts stay files, never data: URIs, so the landing pages' CSP can keep font-src 'self'.
    assetsInlineLimit: (file: string) => (file.endsWith('.woff2') ? false : undefined),
    // Multi-page: the app at / plus the static landing pages.
    rolldownOptions: { input: ['index.html', ...LANDING_PAGES] },
  },
  test: {
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
  },
}))
