import { mount } from 'svelte'
import './app.css'
import { t } from './i18n'
import App from './ui/App.svelte'

document.title = t('app.title')

const target = document.getElementById('app')
if (!target) throw new Error('Missing #app element in index.html')

export default mount(App, { target })

// Installable and offline: the service worker caches the whole app (production builds only).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined)
  })
}
