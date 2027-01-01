/**
 * Keeps Momolumi on the phone so it opens at once and plays without a connection.
 *
 * - The page itself always comes from the network when there is one, so updates (and the owner-only sign-in in front of
 *   the site) work exactly as before. The kept copy is used only when the network cannot be reached.
 * - Code and pictures have a fingerprint in their address, so a kept copy is never out of date.
 * - Cloud save (/api) and everything on other sites is never touched.
 */
const CACHE = 'momolumi-v1';
const PAGE = '/';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith('momolumi-') && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

/** Only a real answer from this site is kept: never a sign-in page or an error. */
const good = (res) => res && res.ok && res.type === 'basic' && !res.redirected;
/**
 * The host answers an address it does not know with the home page. While an update is going live that can happen to a
 * code file for a moment, and keeping that page as the code would lock the player out. So: code and pictures only.
 */
const goodFile = (res) => good(res) && !(res.headers.get('content-type') ?? '').includes('text/html');
/** The phone's own storage can refuse to open; the game must carry on from the network then. */
const openCache = () => caches.open(CACHE).catch(() => null);
const fingerprinted = (url) => url.pathname.startsWith('/assets/') && (url.searchParams.has('v') || /-[\w-]{8,}\.(js|css|woff2)$/.test(url.pathname));

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/cdn-cgi/')) return;

  if (request.mode === 'navigate') {
    e.respondWith(
      // The kept copy is replaced in keep(), only once all of its code is here too.
      fetch(request).catch(async () => (await (await openCache())?.match(PAGE)) ?? Response.error()),
    );
    return;
  }

  if (fingerprinted(url)) {
    e.respondWith(
      openCache().then(async (cache) => {
        const kept = await cache?.match(request.url).catch(() => null);
        if (kept) return kept;
        const res = await fetch(request);
        if (cache && goodFile(res)) e.waitUntil(cache.put(request.url, res.clone()).catch(() => undefined));
        return res;
      }),
    );
    return;
  }

  // The app icon and the like: fresh when possible, kept copy otherwise.
  e.respondWith(
    fetch(request)
      .then((res) => {
        if (good(res)) {
          const copy = res.clone();
          e.waitUntil(openCache().then((c) => c?.put(request.url, copy)).catch(() => undefined));
        }
        return res;
      })
      .catch(async () => (await (await openCache())?.match(request.url)) ?? Response.error()),
  );
});

/** The page says what this version uses: fetch what is missing, a few at a time, and let go of what is no longer used. */
self.addEventListener('message', (e) => {
  if (e.data?.type !== 'keep') return;
  e.waitUntil(keep(e.data));
});

let keeping = false;
async function keep({ art, code, fetchAll }) {
  if (keeping) return;
  keeping = true;
  try {
    const cache = await caches.open(CACHE);
    const fetchInto = async (u) => {
      if (await cache.match(u)) return true;
      const res = await fetch(u, { credentials: 'same-origin' });
      if (!goodFile(res)) return false;
      await cache.put(u, res);
      return true;
    };
    // The page first, but only together with every code file it asks for: a page without its code would not open offline.
    const page = await fetch(PAGE, { credentials: 'same-origin' });
    if (!good(page)) return; // signed out: the next visit carries on
    const html = await page.clone().text();
    const needs = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g)].map((m) => new URL(m[1], location.href).href);
    if (!needs.length) return;
    for (const u of needs) if (!(await fetchInto(u))) return;
    await cache.put(PAGE, page);
    // Now anything no version in use needs can go.
    const wanted = new Set([...art, ...code, ...needs]);
    for (const req of await cache.keys()) if (fingerprinted(new URL(req.url)) && !wanted.has(req.url)) await cache.delete(req);

    // The lettering comes with the code; the first visit loaded it before this worker was listening.
    const missing = [...code, ...(fetchAll ? art : [])];
    const next = async () => {
      for (let u = missing.shift(); u; u = missing.shift()) if (!(await fetchInto(u))) return;
    };
    await Promise.all([next(), next(), next()]);
  } catch {
    // No connection: carry on next time.
  } finally {
    keeping = false;
  }
}
