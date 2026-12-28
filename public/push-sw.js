// Wird vom Service Worker eingebunden (vite.config.ts, importScripts)
self.addEventListener('push', (event) => {
  let m = {}
  try { m = event.data.json() } catch { /* leere Nachricht */ }
  event.waitUntil(self.registration.showNotification(m.title || 'Kalorilo', {
    body: m.body || '', icon: '/icons/icon-192.png', tag: 'kalorilo', data: { url: m.url || '/' },
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href
  event.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    if (!open) return self.clients.openWindow(url)
    await open.focus()
    if (new URL(url).search) open.postMessage({ type: 'open', url })
  })())
})
