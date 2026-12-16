/* Service worker del panel de presupuestos (app instalable). Alcance: /presupuestos/.
   - La página: primero la red (siempre la última versión), y si no hay señal, la última guardada.
   - Scripts, estilos y fuentes de la build (tienen hash en el nombre): primero lo guardado.
   - Fotos aéreas de IDECOR ya vistas: guardadas, para la obra sin señal.
   - Supabase (login y datos) y el buscador de direcciones no pasan por acá: van siempre a la red. */
const PAGINA = 'pagina-v1';
const ARCHIVOS = 'archivos-v1';
const TESELAS = 'teselas-idecor-v1';
const HOSTS_IDECOR = ['idecor-tiles.mapascordoba.gob.ar', 'idecor-ws.mapascordoba.gob.ar'];

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

const recortar = async (nombre, maximo) => {
  const cache = await caches.open(nombre);
  const claves = await cache.keys();
  for (let i = 0; i < claves.length - maximo; i += 1) await cache.delete(claves[i]);
};

const guardar = async (nombre, request, resp, maximo) => {
  if (!resp.ok || resp.type === 'opaque') return;
  const cache = await caches.open(nombre);
  await cache.put(request, resp);
  if (maximo) await recortar(nombre, maximo);
};

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (request.mode === 'navigate' && url.href.startsWith(self.registration.scope)) {
    event.respondWith((async () => {
      try {
        const resp = await fetch(request);
        event.waitUntil(guardar(PAGINA, self.registration.scope, resp.clone()));
        return resp;
      } catch {
        return (await caches.match(self.registration.scope, { cacheName: PAGINA })) || Response.error();
      }
    })());
    return;
  }

  const propio = url.origin === self.location.origin;
  if (propio && /\/(assets|presupuestos\/icons)\//.test(url.pathname)) {
    event.respondWith((async () => {
      const guardada = await caches.match(request, { cacheName: ARCHIVOS, ignoreVary: true });
      if (guardada) return guardada;
      const resp = await fetch(request);
      event.waitUntil(guardar(ARCHIVOS, request, resp.clone(), 150));
      return resp;
    })());
    return;
  }

  if (HOSTS_IDECOR.includes(url.hostname)) {
    event.respondWith((async () => {
      const guardada = await caches.match(request, { cacheName: TESELAS });
      if (guardada) return guardada;
      const resp = await fetch(request);
      event.waitUntil(guardar(TESELAS, request, resp.clone(), 800));
      return resp;
    })());
  }
});
