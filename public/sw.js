// Generals Baseball service worker: push notifications, and offline use.
// Offline: app screens and their code are saved on the device, so the app opens with no connection.
// Data is handled in the page (src/lib/offline.ts), not here.
const PAGES = 'gen-pages-v1'
const STATIC = 'gen-static-v1'
const ASSETS = 'gen-assets-v1'
const KEEP = [PAGES, STATIC, ASSETS]

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('gen-') && !KEEP.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
)

const OFFLINE_HTML = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title></head>
<body style="font-family:-apple-system,system-ui,sans-serif;background:#f3f5f9;margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;text-align:center;padding:24px">
<div><div style="font-size:40px">⚾</div><h1 style="font-size:20px;color:#0f172a;margin:8px 0">You're offline</h1>
<p style="color:#64748b;font-size:14px;max-width:300px">This screen hasn't been opened on this device yet. Go back Home, or open it once you're online.</p>
<a href="/" style="display:inline-block;margin-top:12px;background:#1746b8;color:#fff;padding:10px 18px;border-radius:999px;font-weight:800;text-decoration:none;font-size:14px">Go Home</a></div></body></html>`

// A copy without the "redirected" flag (Safari and Chrome refuse redirected responses for page loads)
async function plain(res) {
  const body = await res.clone().blob()
  return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers })
}

function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))
}

async function pageResponse(request) {
  const cache = await caches.open(PAGES)
  try {
    const res = await Promise.race([fetch(request), timeout(6000)])
    if (res && res.ok && res.type === 'basic') cache.put(new URL(request.url).pathname, await plain(res))
    return res
  } catch (e) {
    const path = new URL(request.url).pathname
    return (
      (await cache.match(path)) ||
      (await cache.match(request, { ignoreSearch: true })) ||
      new Response(OFFLINE_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
    )
  }
}

// Screen data for client-side navigation (React Server Components). The _rsc hash in the URL keys it to the exact request.
async function rscResponse(request) {
  const cache = await caches.open(PAGES)
  try {
    const res = await fetch(request)
    if (res && res.ok) cache.put(request, res.clone())
    return res
  } catch (e) {
    const hit = await cache.match(request)
    if (hit) return hit
    // No saved copy: fail, so Next.js falls back to a full page load (served from the saved page)
    return Response.error()
  }
}

async function cacheFirst(request, name) {
  const cache = await caches.open(name)
  const hit = await cache.match(request)
  if (hit) return hit
  const res = await fetch(request)
  if (res && res.ok) cache.put(request, res.clone())
  return res
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(ASSETS)
  const hit = await cache.match(request)
  const net = fetch(request)
    .then((res) => {
      if (res && res.ok) cache.put(request, res.clone())
      return res
    })
    .catch(() => hit || Response.error())
  return hit || net
}

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/')) return
  if (url.pathname.startsWith('/_next/static/')) return event.respondWith(cacheFirst(req, STATIC))
  if (req.mode === 'navigate') return event.respondWith(pageResponse(req))
  if (req.headers.get('RSC') === '1' || url.searchParams.has('_rsc')) return event.respondWith(rscResponse(req))
  if (url.pathname.startsWith('/icons/') || url.pathname.startsWith('/_next/image') || /\.(png|jpg|jpeg|svg|webp|ico|woff2?|webmanifest)$/.test(url.pathname))
    return event.respondWith(staleWhileRevalidate(req))
})

// Save the main screens (and the code they load) ahead of time
async function warm(urls) {
  const pages = await caches.open(PAGES)
  const statics = await caches.open(STATIC)
  for (const u of urls) {
    try {
      const res = await fetch(u, { credentials: 'same-origin' })
      if (!res.ok) continue
      const html = await res.clone().text()
      await pages.put(u, await plain(res))
      const assets = new Set(html.match(/\/_next\/static\/[^"'\s)\\]+/g) || [])
      for (const a of assets) {
        if (await statics.match(a)) continue
        try {
          const r = await fetch(a)
          if (r.ok) await statics.put(a, r)
        } catch (e) {}
      }
    } catch (e) {}
  }
}

self.addEventListener('message', (event) => {
  const d = event.data || {}
  if (d.type === 'warm' && Array.isArray(d.urls)) event.waitUntil(warm(d.urls))
})

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : '' }
  }
  const title = data.title || 'Generals Baseball'
  // Number on the app icon = unread messages (only message pushes carry it)
  const badge =
    typeof data.badge === 'number' && self.navigator && 'setAppBadge' in self.navigator
      ? (data.badge > 0 ? self.navigator.setAppBadge(data.badge) : self.navigator.clearAppBadge()).catch(() => {})
      : Promise.resolve()
  event.waitUntil(
    badge.then(() => self.registration.showNotification(title, {
      body: data.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-72.png',
      tag: data.tag || undefined,
      data: { url: data.url || '/' },
    }))
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      for (const w of windows) {
        if ('focus' in w) {
          if ('navigate' in w) w.navigate(target)
          return w.focus()
        }
      }
      return self.clients.openWindow(target)
    })
  )
})
