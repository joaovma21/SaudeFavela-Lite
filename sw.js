// Mude o número da versão sempre que alterar index.html/ícones/manifest
const CACHE = 'favela-lite-v2';
const SHELL = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;

  // Dados dinâmicos (futura API do e-SUS): rede primeiro, cache como reserva
  if (url.pathname.includes('/api/')) return e.respondWith(redePrimeiro(req));

  // Navegação: sempre entrega o App Shell do cache
  if (req.mode === 'navigate') {
    return e.respondWith(caches.match('./index.html').then(r => r || fetch(req)));
  }

  // Estáticos: cache primeiro
  e.respondWith(cachePrimeiro(req));
});

async function cachePrimeiro(req) {
  const hit = await caches.match(req);
  if (hit) return hit;
  try {
    const res = await fetch(req);
    if (res.ok) (await caches.open(CACHE)).put(req, res.clone());
    return res;
  } catch {
    return new Response('Sem conexão.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }
}

async function redePrimeiro(req) {
  try {
    const res = await fetch(req);
    if (res.ok) (await caches.open(CACHE)).put(req, res.clone());
    return res;
  } catch {
    return (await caches.match(req)) || new Response(JSON.stringify({ erro: 'offline' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}

// Background Sync: avisa a página aberta para rodar a sincronização
self.addEventListener('sync', e => {
  if (e.tag === 'sync-agendamentos') {
    e.waitUntil(
      self.clients.matchAll().then(cs => cs.forEach(c => c.postMessage('sincronizar')))
    );
  }
});
