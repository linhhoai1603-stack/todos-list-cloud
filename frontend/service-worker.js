// The build supplies ASSETS and CACHE. Do not cache API responses or OAuth redirects.
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)))
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith('daylist-') && name !== CACHE) await caches.delete(name)
      await self.clients.claim()
    })(),
  )
})
self.addEventListener('fetch', (event) => {
  const r = event.request
  const url = new URL(r.url)
  if (r.method !== 'GET' || url.origin !== location.origin) return
  const shell = r.mode === 'navigate' && ['/', '/index.html'].includes(url.pathname)
  if (!shell && !ASSETS.includes(url.pathname)) return
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE)
      if (shell) {
        try {
          return await fetch(r)
        } catch {
          return (await cache.match('/index.html')) || Response.error()
        }
      }
      return (await cache.match(url.pathname)) || fetch(r)
    })(),
  )
})
self.addEventListener('push', (event) => {
  event.waitUntil(
    self.registration.showNotification('Daylist', {
      body: self.navigator.language.startsWith('vi')
        ? 'Có việc sắp đến hạn.'
        : 'You have a task reminder.',
      icon: '/daylist-192.png',
      tag: 'daylist-reminders',
    }),
  )
})
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    (async () => {
      const pages = await self.clients.matchAll({ type: 'window' })
      if (pages.length) return pages[0].focus()
      return self.clients.openWindow('/')
    })(),
  )
})
