import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { createServiceWorker } from "../worker/serviceWorkerFile";

const source = readFileSync(resolve(process.cwd(), "src/serviceWorker.js"), "utf8");

const origin = "https://coupe.example.test";
const script = "/assets/index-one.js";
const recipes = "/assets/recipes-one.js";
const pageWith = (file: string) => `<script type="module" src="${file}"></script>`;

// Enough of the browser's caches for the service worker.
function fakeCaches() {
  const stores = new Map<string, Map<string, Response>>();
  return {
    stores,
    open: async (name: string) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name)!;
      return { put: async (path: string, response: Response) => void store.set(path, response) };
    },
    match: async (path: string, { cacheName }: { cacheName?: string } = {}) => {
      for (const [name, store] of stores) {
        if ((!cacheName || cacheName === name) && store.has(path)) return store.get(path)!.clone();
      }
    },
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
  };
}

function start(caches = fakeCaches(), files = [script, recipes]) {
  const listeners = new Map<string, (event: object) => void>();
  const network = vi.fn(async (input: string | Request) => {
    const path = typeof input === "string" ? input : new URL(input.url).pathname;
    return new Response(path === "/" ? pageWith(files[0]) : `from the network: ${path}`);
  });
  const self = {
    location: { origin },
    addEventListener: (type: string, listener: (event: object) => void) => listeners.set(type, listener),
    skipWaiting: vi.fn(async () => {}),
  };
  const code = createServiceWorker(source, files, pageWith(files[0]));
  new Function("self", "caches", "fetch", code)(self, caches, network);

  async function run(type: "install" | "activate") {
    let done: Promise<void> | undefined;
    listeners.get(type)!({ waitUntil: (promise: Promise<void>) => (done = promise) });
    await done;
  }
  // Undefined when the browser handles the request as if there were no service worker.
  function request(path: string, { method = "GET", mode = "navigate" } = {}) {
    let answer: Promise<Response> | undefined;
    const url = new URL(path, origin).href;
    listeners.get("fetch")!({
      request: { url, method, mode },
      respondWith: (response: Promise<Response>) => (answer = response),
    });
    return answer;
  }
  return { caches, network, run, request, self };
}

const text = async (answer: Promise<Response> | undefined) => (await answer)?.text();

describe("Service worker", () => {
  it("opens every page and file without a connection once it is installed", async () => {
    const worker = start();
    await worker.run("install");
    worker.network.mockRejectedValue(new TypeError("Failed to fetch"));

    for (const path of ["/", "/bar", "/suggestions?q=gin", "/recipes/negroni"]) {
      expect(await text(worker.request(path))).toBe(pageWith(script));
    }
    expect(await text(worker.request(recipes, { mode: "cors" }))).toContain(recipes);
  });

  it("gets pages from the network while there is a connection", async () => {
    const worker = start();
    await worker.run("install");
    worker.network.mockResolvedValue(new Response("the newest version"));

    expect(await text(worker.request("/bar"))).toBe("the newest version");
  });

  it("opens the kept page when the connection hangs", async () => {
    vi.useFakeTimers();
    try {
      const worker = start();
      await worker.run("install");
      worker.network.mockReturnValue(new Promise(() => {}));
      const answer = text(worker.request("/bar"));
      await vi.advanceTimersByTimeAsync(4_000);
      expect(await answer).toBe(pageWith(script));
    } finally {
      vi.useRealTimers();
    }
  });

  it("leaves saving, signing in, agents, and other sites alone", async () => {
    const worker = start();
    await worker.run("install");

    for (const path of [
      "/api/bar-ingredients",
      "/mcp",
      "/.well-known/oauth-protected-resource/mcp",
      "/login",
      "/connect?authorization_id=1",
      "https://project.supabase.co/auth/v1/authorize",
    ]) {
      expect(worker.request(path)).toBeUndefined();
    }
    expect(worker.request("/api/recipe-marks", { method: "PUT", mode: "cors" })).toBeUndefined();
    expect(worker.request("/recipe-data/negroni.json", { mode: "cors" })).toBeUndefined();
    expect(worker.request("/", { mode: "cors" })).toBeUndefined();
    // Only its page starts the same as the agent's approval.
    expect(worker.request("/connected-agents")).toBeDefined();
  });

  it("replaces the version before it without downloading the same files again", async () => {
    const before = start();
    await before.run("install");
    const after = start(before.caches, ["/assets/index-two.js", recipes]);
    await after.run("install");
    await after.run("activate");

    expect(after.network).toHaveBeenCalledWith("/assets/index-two.js");
    expect(after.network).not.toHaveBeenCalledWith(recipes);
    expect(after.caches.stores.size).toBe(1);
    expect([...[...after.caches.stores.values()][0].keys()].sort()).toEqual([
      "/",
      "/assets/index-two.js",
      recipes,
    ]);
  });

  it("isn't used when a file is missing or the page is from another version", async () => {
    const missing = start();
    missing.network.mockResolvedValue(new Response("Not found", { status: 404 }));
    await expect(missing.run("install")).rejects.toThrow("Could not download");
    expect(missing.self.skipWaiting).not.toHaveBeenCalled();

    const mixed = start();
    mixed.network.mockImplementation(async () => new Response(pageWith("/assets/index-two.js")));
    await expect(mixed.run("install")).rejects.toThrow("another version");
    expect(mixed.self.skipWaiting).not.toHaveBeenCalled();
  });

  it("changes with every version, so browsers notice", () => {
    const code = createServiceWorker(source, [script], pageWith(script));
    expect(createServiceWorker(source, [script], pageWith(script))).toBe(code);
    expect(createServiceWorker(source, [script], `${pageWith(script)}<p>New</p>`)).not.toBe(code);
    expect(code).not.toMatch(/__[A-Z]+__/);
  });
});
