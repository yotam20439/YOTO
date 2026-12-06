/* Yoto Studio service worker: notifications, and opening the right page when one is tapped. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: "Yoto Studio", body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || "Yoto Studio", {
    body: d.body || "", icon: d.icon || "/icon-192.png", badge: "/badge-72.png", tag: d.tag, renotify: !!d.tag, dir: "rtl", lang: "he", data: { url: d.url || "/home" },
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "/home", self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) if (c.url.startsWith(self.location.origin)) { c.focus(); return c.navigate(url); }
    return self.clients.openWindow(url);
  }));
});
self.addEventListener("fetch", () => {});
