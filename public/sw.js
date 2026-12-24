// Guarda a aplicação no telemóvel para abrir sem rede. Os dados ficam no IndexedDB, não aqui.
const CACHE = 'mqs-17', FOTOS = 'mqs-fotos-2';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(['/', '/entrada.webp', '/icone.svg', '/sons/nova.mp3', '/sons/urgente.mp3', '/manifest.webmanifest']))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== FOTOS).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (Array.isArray(e.data)) e.waitUntil(caches.open(CACHE).then(c => c.addAll(e.data))); });
const guardar = async (cache, pedido, r) => { if (r.ok) { const c = await caches.open(cache); await c.put(pedido, r.clone()); } return r; };
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || (u.pathname.startsWith('/api/') && !/^\/api\/(fotos|sons)\//.test(u.pathname))) return;
  if (e.request.mode === 'navigate') return e.respondWith(fetch(e.request).then(r => guardar(CACHE, '/', r)).catch(() => caches.match('/')));
  const cache = /^\/api\/(fotos|sons)\//.test(u.pathname) || u.pathname.startsWith('/exemplo/') ? FOTOS : CACHE;
  e.respondWith(caches.match(e.request).then(c => c || fetch(e.request).then(r => guardar(cache, e.request, r))));
});
// O toque que acorda o telemóvel vem vazio. O texto vai-se buscar ao próprio sistema, com a sessão da pessoa.
self.addEventListener('push', e => e.waitUntil((async () => {
  const abertas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  let lista = [];
  try { const s = await self.registration.pushManager.getSubscription(), r = await fetch('/api/push/novidades', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint: s.endpoint }) }); if (r.ok) lista = (await r.json()).lista; } catch { /* sem rede: fica o aviso geral */ }
  // Com a aplicação à frente, é ela que mostra e toca.
  if (abertas.some(c => c.visibilityState === 'visible' && c.focused)) return;
  if (!lista.length) lista = [{ titulo: 'MQS Operações', texto: 'Tem uma novidade.', ligacao: '#/avisos', tag: 'mqs' }];
  await Promise.all(lista.slice(-4).map(x => self.registration.showNotification(x.titulo, { body: x.texto, icon: '/icone-192.png', tag: x.tag, renotify: true, data: x.ligacao, requireInteraction: !!x.urgente, vibrate: x.urgente ? [300, 120, 300, 120, 300] : [200, 100, 200] })));
})()));
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil((async () => {
  const url = new URL('/' + (e.notification.data || '#/avisos'), self.location.origin).href, c = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))[0];
  if (c) { try { await c.focus(); await c.navigate(url); return; } catch { /* abre outra */ } } await self.clients.openWindow(url);
})()); });
