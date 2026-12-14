import { mount } from 'svelte'
import './app.css'
import App from './ui/App.svelte'

// The page title stays the one in index.html: it carries the search terms crawlers index.

const target = document.getElementById('app')
if (!target) throw new Error('Missing #app element in index.html')

export default mount(App, { target })

// Installable and offline: the service worker caches the whole app (production builds only).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined)
  })
}
