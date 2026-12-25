// Opens the installed app without a connection. Only people who installed Coupe get
// this; see src/lib/install.ts. The build fills in the two constants below and
// writes the result to /sw.js, so every new version of Coupe has a new one.
//
// It answers only two things: the app's own files, whose names change with their
// content, and opening a page. Everything else goes to the network as if this did
// not exist: saving, sign-in, AI agents, and the database.
const files = __FILES__;
const version = __VERSION__;

const cacheName = `coupe-${version}`;
// How long to wait for a page before opening the kept one.
const slowAfter = 4_000;
// Signing in and approving an agent make no sense without a connection.
const neverKept = /^\/(api|mcp|\.well-known|login|connect)(\/|$)/;

self.addEventListener("install", (event) => event.waitUntil(keepVersion()));
self.addEventListener("activate", (event) => event.waitUntil(removeOldVersions()));
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== "GET" || origin !== self.location.origin) return;
  if (files.includes(pathname)) event.respondWith(openFile(request, pathname));
  else if (request.mode === "navigate" && !neverKept.test(pathname)) {
    event.respondWith(openPage(request));
  }
});

// Fails as a whole when anything is missing. The version before it then stays, and
// the browser tries again later.
async function keepVersion() {
  const cache = await caches.open(cacheName);
  await Promise.all(
    files.map(async (file) => {
      // Most updates don't touch the recipes, so those are not downloaded again.
      const response = (await caches.match(file)) ?? (await fetch(file));
      if (!response.ok) throw new Error(`Could not download ${file}.`);
      await cache.put(file, response);
    }),
  );
  // Every page starts from the same file, so one is enough.
  const page = await fetch("/", { cache: "no-store" });
  const html = await page.clone().text();
  // An even newer version can go live in between. It brings its own files.
  if (!page.ok || !files.some((file) => html.includes(`src="${file}"`))) {
    throw new Error("The page belongs to another version.");
  }
  await cache.put("/", page);
  await self.skipWaiting();
}

async function removeOldVersions() {
  for (const name of await caches.keys()) {
    if (name.startsWith("coupe-") && name !== cacheName) await caches.delete(name);
  }
}

async function openFile(request, pathname) {
  return (await caches.match(pathname, { cacheName })) ?? fetch(request);
}

// The network comes first, so nobody stays on an old version while connected.
async function openPage(request) {
  const online = fetch(request);
  const kept = await caches.match("/", { cacheName });
  if (!kept) return online;
  return Promise.race([
    online.catch(() => kept),
    new Promise((resolve) => setTimeout(resolve, slowAfter, kept)),
  ]);
}
