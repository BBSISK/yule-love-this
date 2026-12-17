/* Yule Love This service worker. It exists so phones offer "Add to Home Screen" / "Install app".
 * It deliberately stores nothing: cards and photos are private and deleted after 30 days, so they must never sit in a
 * cache on someone's phone. Pages always come from the network; only when there is no connection at all does it show
 * a small offline note. */
const OFFLINE = '<!doctype html><html lang="en-IE"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
  + '<title>Yule Love This · offline</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;text-align:center;'
  + 'font:400 1.05rem/1.5 system-ui,sans-serif;color:#fff7ea;background:linear-gradient(180deg,#120a2a,#2b1250);padding:2rem}'
  + 'h1{font:italic 600 2rem Georgia,serif;margin:.4rem 0}</style></head><body><div><div style="font-size:3rem">⭐</div>'
  + '<h1>No connection</h1><p>Your cards need the internet to open. Check your signal and try again.</p></div></body></html>';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => new Response(OFFLINE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});
