const CACHE_NAME = 'favela-lite-v1';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  'https://cdn-icons-png.flaticon.com/512/2966/2966327.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        console.log('Cache aberto com sucesso. Arquivos armazenados.');
        return cache.addAll(ASSETS_TO_CACHE);
      })
  );
});

self.addEventListener('fetch', event => {
  event.respondWith(
    caches.match(event.request)
      .then(cachedResponse => {
        // Retorna do cache se existir
        if (cachedResponse) {
          return cachedResponse;
        }
        // Se não estiver no cache, tenta a rede. Se a rede falhar, trata o erro.
        return fetch(event.request).catch(() => {
          console.log('Modo Offline: Interceptação concluída.');
          // Num sistema completo, aqui carregaríamos uma página offline de fallback.
          return new Response('Sem conexão. Agendamento será sincronizado quando houver rede.', {
            headers: { 'Content-Type': 'text/plain; charset=utf-8' }
          });
        });
      })
  );
});