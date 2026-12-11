/* Matan EDU offline helper (a "service worker").
   It keeps a copy of the app's own files, and of the last data each page loaded, on this device,
   so the app still opens and shows that data without internet.
   - App files: taken from the internet when possible (so updates arrive at once), else from the copy.
   - Database reads: the same. Health notes and doctor's reports are never kept on the device.
   - Saving, sign-in, the AI and backups always need internet: they are not touched here.
   The app deletes the data copy when someone signs out, or when a different person signs in. */
const SHELL_CACHE = "matan-shell-v2";   // change the number to force every phone to fetch the app files again
const DATA_CACHE = "matan-data";
const LIB_CACHE = "matan-libs";
const SUPABASE_JS = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.3/dist/umd/supabase.js";
const SHELL = ["./", "index.html", "style.css", "app.js", "config.js", "logo.jpg", "manifest.webmanifest", "icon-192.png", "icon-512.png",
  "parent.html", "parent.js", "parent.webmanifest"];
// Sensitive health information: read from the internet only, never stored on the phone.
const NEVER_STORE = ["learner_health_notes", "learner_reports"];

self.addEventListener("install", e => {
  e.waitUntil((async () => {
    const c = await caches.open(SHELL_CACHE);
    await c.addAll(SHELL);
    try { await (await caches.open(LIB_CACHE)).add(SUPABASE_JS); } catch (err) { /* fetched again on first use */ }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("matan-shell-") && k !== SHELL_CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("message", e => {
  if (e.data && e.data.type === "clear-data") e.waitUntil(caches.delete(DATA_CACHE));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;                       // saving always goes straight to the internet
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith("/api/")) return;          // AI and staff functions need internet
    e.respondWith(appFile(req));
  } else if (url.hostname.endsWith(".supabase.co") && url.pathname.startsWith("/rest/v1/")) {
    e.respondWith(dataRead(req, url));
  } else if (/^(fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com)$/.test(url.hostname)) {
    e.respondWith(library(req));
  }
});

async function appFile(req) {
  const c = await caches.open(SHELL_CACHE);
  try {
    const r = await fetch(req);
    if (r.ok) c.put(req, r.clone());
    return r;
  } catch (err) {
    const hit = await c.match(req, { ignoreVary: true }) || await c.match(req, { ignoreSearch: true, ignoreVary: true });
    if (hit) return hit;
    if (req.mode === "navigate") return (await c.match(url.pathname.endsWith("/parent.html") ? "parent.html" : "index.html")) || Response.error();
    return Response.error();
  }
}

async function dataRead(req, url) {
  const table = url.pathname.split("/")[3] || "";
  const keep = !NEVER_STORE.includes(table);
  const c = await caches.open(DATA_CACHE);
  try {
    const r = await fetch(req);
    if (r.ok && keep) c.put(req, r.clone());
    return r;
  } catch (err) {
    const json = (body, status) => new Response(body, { status, headers: { "Content-Type": "application/json", "X-Matan-Offline": "1" } });
    if (!keep) return json((req.headers.get("Accept") || "").includes("vnd.pgrst.object") ? "null" : "[]", 200);
    const hit = await c.match(req, { ignoreVary: true });
    if (hit) return hit;
    return json(JSON.stringify({ message: "You are offline, and this has not been opened on this device with internet yet." }), 503);
  }
}

async function library(req) {
  const c = await caches.open(LIB_CACHE);
  const hit = await c.match(req, { ignoreVary: true });
  if (hit) return hit;                                     // these files never change at a fixed version
  try {
    const r = await fetch(req);
    if (r.ok || r.type === "opaque") c.put(req, r.clone());
    return r;
  } catch (err) { return Response.error(); }
}

// ---------- notifications for parents (Matan Parents) ----------
// The school's server sends an encrypted message (api/_push.js); the phone shows it even when the app is closed.
self.addEventListener("push", e => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch (err) { m = { body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(m.title || "Matan Parents", {
    body: m.body || "There is something new from school.",
    icon: "icon-192.png", badge: "icon-192.png",
    tag: m.tag || "matan", renotify: true,
    data: { url: m.url || "/parent.html" },
  }));
});

// Tapping a notification opens Matan Parents (or brings it to the front if it is already open).
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "/parent.html", self.location.origin).href;
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const open = all.find(c => c.url.includes("/parent.html"));
    if (open) { await open.focus(); try { open.postMessage({ type: "refresh" }); } catch (err) {} return; }
    await self.clients.openWindow(url);
  })());
});
