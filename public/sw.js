// Service worker minimal (Karsa, 28 Nov 2026) — supaya web bisa dipasang sebagai aplikasi (Install App).
// Sengaja TIDAK menyimpan cache apa pun: data selalu diambil langsung dari server, jadi tidak ada tampilan basi.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', () => {})

// Notifikasi HP/laptop untuk Produksi (23 Des 2026)
self.addEventListener('push', (e) => {
  let d = {}
  try { d = e.data ? e.data.json() : {} } catch { d = { isi: e.data ? e.data.text() : '' } }
  e.waitUntil(self.registration.showNotification(d.judul || 'Karsa Circle', {
    body: d.isi || '', icon: '/ikon/ikon-192.png', badge: '/ikon/ikon-192.png', tag: d.tag || undefined, renotify: !!d.tag, data: { url: d.url || '/' },
  }))
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = new URL(e.notification.data?.url || '/', self.location.origin).href
  e.waitUntil((async () => {
    const semua = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const ada = semua.find(c => new URL(c.url).origin === self.location.origin)
    if (ada) { await ada.focus(); return ada.navigate(url).catch(() => {}) }
    return self.clients.openWindow(url)
  })())
})
