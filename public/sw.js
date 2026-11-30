/*
 * Lumenous PWA shell. Honest scope: the LAST chapter opened is available
 * offline (plus the assets it needs). Nothing else is promised offline.
 */
const VERSION = "v1";
const SHELL = `lumen-shell-${VERSION}`;
const STATIC = `lumen-static-${VERSION}`;
const CHAPTER = "lumen-last-chapter";
const CHAPTER_PATH = /^\/read\/[a-z0-9-]+\/[1-3]?[A-Za-z]+\/\d+$/;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL).then((c) => c.addAll(["/offline", "/icon-192.png", "/manifest.webmanifest"])).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => ![SHELL, STATIC, CHAPTER].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "clear") event.waitUntil(caches.delete(CHAPTER));
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Hashed build assets are immutable: cache-first so the saved chapter can render offline.
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(STATIC).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }

  if (req.mode !== "navigate") return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && !res.redirected && CHAPTER_PATH.test(url.pathname)) {
          const copy = res.clone();
          // Keep exactly one chapter: the last one opened.
          caches.open(CHAPTER).then(async (c) => {
            for (const k of await c.keys()) await c.delete(k);
            await c.put(new Request(url.origin + url.pathname), copy);
          });
        }
        return res;
      })
      .catch(async () => {
        const cached = await caches.match(new Request(url.origin + url.pathname), { cacheName: CHAPTER });
        return cached || (await caches.match("/offline")) || Response.error();
      }),
  );
});
