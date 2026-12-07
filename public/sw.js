/*
 * Service worker di NoZapp: solo notifiche della lista "Da vedere".
 * Nessuna cache: le pagine continuano a passare dalla rete come prima.
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
    let data = {};
    try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data && event.data.text() }; }
    const title = data.title || 'NoZapp';
    event.waitUntil(self.registration.showNotification(title, {
        body: data.body || '',
        icon: '/logo.png',
        badge: '/apple-touch-icon-120x120.png',
        tag: 'nozapp-watchlist',
        renotify: true,
        data: { url: data.url || '/sphere' },
    }));
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const url = new URL((event.notification.data && event.notification.data.url) || '/sphere', self.location.origin).href;
    event.waitUntil((async () => {
        const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const client of all) {
            if (new URL(client.url).origin === self.location.origin && 'focus' in client) {
                await client.focus();
                if ('navigate' in client) return client.navigate(url);
                return;
            }
        }
        return self.clients.openWindow(url);
    })());
});
