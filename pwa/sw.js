// Service worker: the whole app (code, fonts, sounds, icons) is cached on install, so it opens
// instantly and works without internet. A new deploy ships a new VERSION; the new worker takes
// over on the next launch and deletes the old cache.
const VERSION = '__VERSION__'
const PRECACHE = __PRECACHE__
// Static landing pages (/acerca/, /en/about/): always served as themselves, never as the app.
const PAGES = __PAGES__
const CACHE = `datafono-${VERSION}`

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return
  // Pages, network first so a deploy shows up when online. A landing page falls back to its own
  // cached copy; any other path to the app shell. Only a real 200 for that same page is cached,
  // so a landing page, a redirect or a 404 never replaces the app shell.
  if (request.mode === 'navigate') {
    const { pathname } = new URL(request.url)
    const page = PAGES.find((p) => [p, p.slice(0, -1), `${p}index.html`].includes(pathname))
    const key = page ?? '/'
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && response.type === 'basic' && (page || pathname === '/')) {
            const copy = response.clone()
            caches.open(CACHE).then((cache) => cache.put(key, copy))
          }
          return response
        })
        .catch(() => caches.match(key).then((cached) => cached ?? Response.error())),
    )
    return
  }
  // Everything else: cache first (file names carry a hash or never change within a version).
  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ??
        fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone()
            caches.open(CACHE).then((cache) => cache.put(request, copy))
          }
          return response
        }),
    ),
  )
})
