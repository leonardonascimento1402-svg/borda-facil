// Faz o app abrir sem internet. Busca a versão nova quando há conexão
// e usa a cópia guardada quando não há.
const CACHE = 'borda-facil';
const ARQUIVOS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/estilo.css',
  'icones/icone.svg',
  'icones/icone-192.png',
  'icones/icone-512.png',
  'src/ajustes.js',
  'src/app.js',
  'src/conversor/converter.js',
  'src/conversor/cores-da-imagem.js',
  'src/conversor/costura.js',
  'src/conversor/regioes.js',
  'src/conversor/tracados.js',
  'src/conversor/trabalhador.js',
  'src/historico.js',
  'src/imagem.js',
  'src/nome-arquivo.js',
  'src/previa.js',
  'src/validador.js',
  'src/formatos/binario.js',
  'src/formatos/cores.js',
  'src/formatos/dst.js',
  'src/formatos/miniatura.js',
  'src/formatos/padrao.js',
  'src/formatos/pec.js',
  'src/formatos/pes.js',
];

self.addEventListener('install', (evento) => {
  evento.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (evento) => {
  const { request } = evento;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  evento.respondWith(responder(request));
});

async function responder(request) {
  const cache = await caches.open(CACHE);
  try {
    const resposta = await fetch(request);
    if (resposta.ok) await cache.put(request, resposta.clone());
    return resposta;
  } catch (erro) {
    const guardada = await cache.match(request, { ignoreSearch: true });
    if (guardada) return guardada;
    throw erro;
  }
}
