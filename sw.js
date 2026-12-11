/* Service worker mínimo: permite instalar la app. No guarda copias:
   siempre pide la versión más nueva, así las actualizaciones llegan solas. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => new Response(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<body style="background:#0b0d12;color:#fff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;text-align:center">' +
    '<div><h2 style="color:#f5b301">Sin internet</h2><p>Revisa tu conexión y vuelve a abrir la app.</p></div>',
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});
