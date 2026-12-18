const VERSION = "youmi-serveur-v29";
const SHELL = ["./", "./index.html", "./styles.css", "./data.js", "./store.js", "./escpos.js", "./app.js", "./motion-ui.js", "./manifest.webmanifest", "./assets/emblem-reference.png"];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await Promise.all(SHELL.map(path => cache.add(new Request(path, { cache: "reload" })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith("youmi-serveur-") && key !== VERSION).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET" || !request.url.startsWith("http")) return;
  const url = new URL(request.url);
  const lottieAsset = url.pathname.includes("/shared/animations/") || url.pathname.includes("/shared/vendor/dotlottie/");
  if (url.origin !== self.location.origin || url.pathname.includes("/api/") || (url.pathname.includes("/shared/") && !lottieAsset)) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match("./index.html")));
    return;
  }
  event.respondWith(
    fetch(request).then(response => {
      const type = response.headers.get("content-type") || "";
      if (response.ok && !type.includes("text/html")) {
        const copy = response.clone();
        caches.open(VERSION).then(cache => cache.put(request, copy)).catch(() => {});
      }
      return response;
    })    .catch(() => caches.match(request))
  );
});

self.addEventListener("push", event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = {}; }
  event.waitUntil(self.registration.showNotification(data.title || "Youmi Food", {
    body: data.text || "",
    icon: "./assets/emblem-reference.png",
    badge: "./assets/emblem-reference.png",
    data: { url: data.url || "./" }
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "./";
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) { if ("focus" in client) { await client.focus(); return; } }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});
