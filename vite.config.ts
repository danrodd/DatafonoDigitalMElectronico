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

/**
 * Writes sw.js from pwa/sw.js with the list of every built and public file to precache, and a
 * version that changes whenever any of them does (so a deploy replaces the old cache).
 */
function serviceWorker(): Plugin {
  return {
    name: 'service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      const publicFiles = filesIn('public').filter((f) => !f.endsWith('.md'))
      const built = Object.keys(bundle).filter((f) => f !== 'index.html' && !f.endsWith('.map'))
      const precache = ['/', ...publicFiles.map((f) => `/${f}`), ...built.map((f) => `/${f}`)]
      const hash = createHash('sha256')
      for (const f of built) hash.update(f)
      for (const f of publicFiles) hash.update(f).update(readFileSync(join('public', f)))
      const source = readFileSync('pwa/sw.js', 'utf8')
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
        .replace('__PRECACHE__', JSON.stringify(precache))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

export default defineConfig(({ command }) => ({
  // Dev only: HTTPS with a self-signed certificate, so a phone on the LAN may open the camera.
  plugins: [svelte(), command === 'serve' && basicSsl(), serviceWorker()],
  test: {
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
  },
}))
