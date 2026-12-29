const APP_URL = "https://republic-585.github.io/vpn-finder-app/";

self.addEventListener("install", event => {
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", event => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch { payload = {}; }
  const notification = payload.notification || payload;
  if (!notification.title) return;
  const options = {
    body: notification.body || "",
    icon: notification.icon || APP_URL + "assets/images/category-icons/vpn-shield.png",
    badge: notification.badge || APP_URL + "assets/images/category-icons/vpn-shield.png",
    tag: notification.tag || "finder-notification",
    data: { navigate: notification.navigate || APP_URL },
    silent: notification.silent === true,
    navigate: notification.navigate || APP_URL,
  };
  event.waitUntil(self.registration.showNotification(notification.title, options));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = event.notification.data?.navigate || APP_URL;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (client.url.startsWith(APP_URL) && "focus" in client) {
        await client.focus();
        if ("navigate" in client) await client.navigate(target);
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});