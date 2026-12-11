/// <reference types="vitest/config" />
import { svelte } from '@sveltejs/vite-plugin-svelte'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { defineConfig } from 'vite'

export default defineConfig(({ command }) => ({
  // Dev only: HTTPS with a self-signed certificate, so a phone on the LAN may open the camera.
  plugins: [svelte(), command === 'serve' && basicSsl()],
  test: {
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
  },
}))
