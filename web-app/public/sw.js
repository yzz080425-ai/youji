/* 友记 · 生活助理 PWA shell */
const BUILD = '2026-12-26-1840'
const CACHE = `youji-shell-${BUILD}`
const INDEX_URL = `/index.html?build=${BUILD}`
const SHELL = [
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/icons/favicon-32.png',
]

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    try {
      const response = await fetch(INDEX_URL, { cache: 'no-store' })
      if (response.ok) {
        await cache.put('/index.html', response.clone())
        await cache.put('/', response.clone())
      }
    } catch {
      /* 拿不到新 shell 也让 SW 装完，避免卡在旧版本里出白屏 */
    }
    // 图标缺失不应该挡住安装。
    await Promise.all(SHELL.map(async url => {
      try {
        await cache.add(url)
      } catch {
        /* 单个资源缺失忽略 */
      }
    }))
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))
    await self.clients.claim()
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    await Promise.all(windows.map(client => client.navigate(client.url).catch(() => null)))
  })())
})

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Personal data and calendar feeds always go to the network. Never cache them.
  if (url.pathname.startsWith('/api') || url.pathname.startsWith('/ics')) return

  // Navigations always try the network first so a new build shows up on the
  // next launch; the cached shell is only a fallback for offline use.
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(request, { cache: 'no-store' })
        if (fresh.ok) {
          const cache = await caches.open(CACHE)
          await cache.put('/index.html', fresh.clone())
          await cache.put('/', fresh.clone())
        }
        return fresh
      } catch {
        return (await caches.match('/index.html')) || Response.error()
      }
    })())
    return
  }

  event.respondWith(
    caches.match(request).then(cached => {
      if (cached) return cached
      return fetch(request).then(response => {
        if (response.ok) {
          const copy = response.clone()
          caches.open(CACHE).then(cache => cache.put(request, copy))
        }
        return response
      })
    }),
  )
})

// ---------------------------------------------------------------- 推送通知
self.addEventListener('push', event => {
  let payload = { title: '友记 · 生活助理', body: '有新消息', url: '/' }
  try {
    if (event.data) payload = { ...payload, ...event.data.json() }
  } catch {
    try {
      payload.body = event.data ? event.data.text() : payload.body
    } catch {
      /* keep default */
    }
  }
  event.waitUntil(
    self.registration.showNotification(payload.title || '友记 · 生活助理', {
      body: payload.body || '',
      tag: payload.tag || 'youji',
      icon: '/icons/icon-192.png',
      badge: '/icons/favicon-32.png',
      data: { url: payload.url || '/' },
    }),
  )
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const target = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const client of windows) {
      if (client.url.startsWith(self.location.origin)) {
        await client.focus()
        if ('navigate' in client) await client.navigate(target).catch(() => null)
        return
      }
    }
    await self.clients.openWindow(target)
  })())
})
