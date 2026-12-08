/* ───────────────────────────────────────────────────────────
   Raidighi CCC — Service Worker

   ★ নতুন আপডেট দিলে শুধু নিচের VERSION বদলান (যেমন '2026.12.08-2')।
     ব্যবহারকারী পরের বার অ্যাপ খুললে (বা অ্যাপ খোলা থাকলে কিছুক্ষণের মধ্যে)
     "নতুন আপডেট এসেছে" নোটিফিকেশন ও আপডেট বাটন পাবে।
   ─────────────────────────────────────────────────────────── */
const VERSION    = '2026.12.08-1';
const CACHE_NAME = 'raidighi-ccc-' + VERSION;
const ICON = 'https://cdn.aptoide.com/imgs/4/d/8/4d8c88cd950685bd2cf5aa33484f16a8_icon.png';
const ASSETS = [
    './index.html',
    './manifest.json'
];

const OFFLINE_HTML = `<!DOCTYPE html>
<html lang="bn">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Offline — Raidighi CCC</title>
<style>
  body { margin:0; background:#1a1a2e; display:flex; flex-direction:column; align-items:center; justify-content:center; height:100vh; font-family:sans-serif; text-align:center; padding:24px; box-sizing:border-box; }
  .icon  { font-size:72px; margin-bottom:20px; animation:pulse 2s ease-in-out infinite; }
  h1     { color:#fff; font-size:24px; margin-bottom:10px; }
  p      { color:rgba(255,255,255,0.6); font-size:14px; line-height:1.7; margin-bottom:32px; }
  button { padding:14px 36px; border-radius:50px; background:linear-gradient(90deg,#ff6b6b,#ffd93d); color:#fff; font-size:15px; font-weight:700; border:none; cursor:pointer; }
  @keyframes pulse { 0%,100%{transform:scale(1)} 50%{transform:scale(1.08)} }
</style>
</head>
<body>
  <div class="icon">📡</div>
  <h1>ইন্টারনেট নেই!</h1>
  <p>আপনার নেটওয়ার্ক সংযোগ পাওয়া যাচ্ছে না।<br>WiFi বা Mobile Data চালু করে চেষ্টা করুন।</p>
  <button onclick="location.reload()">🔄 আবার চেষ্টা করুন</button>
</body>
</html>`;

/* ── INSTALL ── */
self.addEventListener('install', e => {
    const isUpdate = !!self.registration.active;   // আগে থেকে কোনো SW চালু থাকলে এটা আপডেট

    e.waitUntil((async () => {
        const cache = await caches.open(CACHE_NAME);
        await cache.put('offline.html', new Response(OFFLINE_HTML, {
            headers: { 'Content-Type': 'text/html; charset=utf-8' }
        }));
        // একটা ফাইল না পেলেও যেন বাকিগুলো cache হয়
        await Promise.all(ASSETS.map(url =>
            cache.add(new Request(url, { cache: 'reload' })).catch(() => {})
        ));

        // আপডেট এলে সিস্টেম নোটিফিকেশন (permission দেওয়া থাকলে)
        if (isUpdate) {
            try {
                await self.registration.showNotification('নতুন আপডেট এসেছে 🔔', {
                    body: 'Raidighi CCC-এর নতুন সংস্করণ তৈরি। ট্যাপ করে আপডেট করুন।',
                    icon: ICON,
                    badge: ICON,
                    tag: 'app-update',
                    renotify: true,
                    vibrate: [200, 100, 200],
                    data: { url: self.registration.scope, update: true }
                });
            } catch (_) { /* permission নেই — অ্যাপের ভেতরের ব্যানার দেখাবে */ }
        }
    })());
    // skipWaiting এখানে নেই: ব্যবহারকারী "আপডেট করুন" চাপলে page থেকে মেসেজ আসবে
});

/* ── ACTIVATE ── */
self.addEventListener('activate', e => {
    e.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

/* ── MESSAGES FROM PAGE ── */
self.addEventListener('message', e => {
    const msg = e.data || {};
    if (msg.type === 'SKIP_WAITING') self.skipWaiting();
    if (msg.type === 'GET_VERSION' && e.source) e.source.postMessage({ type: 'VERSION', version: VERSION });
});

/* ── FETCH ── */
self.addEventListener('fetch', e => {
    const req = e.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;   // বাইরের রিসোর্স সরাসরি network-এ

    // HTML / পেজ: আগে network (সবসময় লেটেস্ট), না পেলে cache, তাও না পেলে offline পেজ
    if (req.mode === 'navigate' || req.destination === 'document') {
        e.respondWith((async () => {
            try {
                const fresh = await fetch(req);
                const copy = fresh.clone();
                caches.open(CACHE_NAME).then(c => c.put(req, copy));
                return fresh;
            } catch (_) {
                return (await caches.match(req, { ignoreSearch: true }))
                    || (await caches.match('./index.html'))
                    || (await caches.match('offline.html'));
            }
        })());
        return;
    }

    // বাকি ফাইল (আইকন, manifest): cache থেকে দেখাও, পেছনে নতুন করে আনো
    e.respondWith((async () => {
        const cached = await caches.match(req);
        const refresh = fetch(req).then(resp => {
            if (resp && resp.ok) {
                const copy = resp.clone();
                caches.open(CACHE_NAME).then(c => c.put(req, copy));
            }
            return resp;
        }).catch(() => null);
        return cached || (await refresh) || Response.error();
    })());
});

/* ── BACKGROUND UPDATE CHECK (Chrome/Android installed app) ── */
self.addEventListener('periodicsync', e => {
    if (e.tag === 'check-update') e.waitUntil(self.registration.update());
});

/* ── PUSH NOTIFICATIONS ── */
self.addEventListener('push', e => {
    const data = e.data ? e.data.json() : {};
    const title   = data.title   || 'Raidighi CCC';
    const options = {
        body:    data.body    || 'নতুন আপডেট এসেছে!',
        icon:    data.icon    || 'https://cdn.aptoide.com/imgs/4/d/8/4d8c88cd950685bd2cf5aa33484f16a8_icon.png',
        badge:   data.badge   || 'https://cdn.aptoide.com/imgs/4/d/8/4d8c88cd950685bd2cf5aa33484f16a8_icon.png',
        vibrate: [200, 100, 200],
        data:    { url: data.url || '/' }
    };
    e.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', e => {
    e.notification.close();
    const target = (e.notification.data && e.notification.data.url) || self.registration.scope;
    e.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
            for (const c of list) {
                if ('focus' in c) return c.focus();
            }
            if (clients.openWindow) return clients.openWindow(target);
        })
    );
});
