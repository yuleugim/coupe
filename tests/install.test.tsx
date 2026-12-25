import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { AppNotices } from "../src/components/AppNotices";
import { AuthProvider } from "../src/components/AuthProvider";
import { InstallButton } from "../src/components/InstallButton";
import { startInstall } from "../src/lib/install";
import { hasNewVersion, reloadWhenPartIsGone } from "../src/lib/updates";

vi.mock("../src/lib/supabase", () => ({ supabase: null, isSupabaseConfigured: false }));

const readPublic = (path: string) => readFileSync(resolve(process.cwd(), `public/${path}`));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Manifest", () => {
  const manifest = JSON.parse(readPublic("manifest.webmanifest").toString());

  it("is linked from the page and opens Coupe in its own window", () => {
    const page = readFileSync(resolve(process.cwd(), "index.html"), "utf8");
    expect(page).toContain('<link rel="manifest" href="/manifest.webmanifest" />');
    expect(manifest).toMatchObject({ name: "Coupe", start_url: "/", scope: "/", display: "standalone" });
  });

  it("has icons of the sizes it says, one of them for round icons", () => {
    for (const { src, sizes } of manifest.icons) {
      expect(existsSync(resolve(process.cwd(), `public${src}`))).toBe(true);
      const png = readPublic(src.slice(1));
      expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(sizes);
    }
    expect(manifest.icons.some(({ purpose }: { purpose?: string }) => purpose === "maskable")).toBe(true);
  });
});

describe("Installing", () => {
  beforeAll(startInstall);

  it("offers a button when the browser can install, once", async () => {
    const prompt = vi.fn(async () => {});
    const offer = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt });
    window.dispatchEvent(offer);
    expect(offer.defaultPrevented).toBe(true);

    const user = userEvent.setup();
    render(<InstallButton signedIn={false} />);
    await user.click(screen.getByRole("button", { name: "Install Coupe" }));
    expect(prompt).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Install Coupe" })).not.toBeInTheDocument();
  });

  it("explains the steps on an iPhone, and that the app has its own bar", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (iPhone; CPU iPhone OS 19_0)");
    const user = userEvent.setup();
    const { rerender } = render(<InstallButton signedIn={false} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Install Coupe" }));
    expect(screen.getByRole("dialog", { name: "Install Coupe" })).toBeInTheDocument();
    expect(screen.getByText("Add to Home Screen")).toBeInTheDocument();
    expect(screen.getByText(/starts with an empty bar/)).toHaveTextContent("sign in here first");
    rerender(<InstallButton signedIn />);
    expect(screen.getByText(/starts with an empty bar/)).not.toHaveTextContent("sign in here first");

    await user.click(screen.getByRole("button", { name: "Got it" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("isn't offered where it isn't possible or inside the installed app", () => {
    const { container, unmount } = render(<InstallButton signedIn={false} />);
    expect(container).toBeEmptyDOMElement();
    unmount();

    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (iPhone; CPU iPhone OS 19_0)");
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    expect(render(<InstallButton signedIn={false} />).container).toBeEmptyDOMElement();
  });

  it("remembers that Coupe was installed", () => {
    window.dispatchEvent(new Event("appinstalled"));
    expect(localStorage.getItem("coupe-installed")).toBe("yes");
  });
});

describe("New versions", () => {
  const answer = (html: string) => vi.stubGlobal("fetch", vi.fn(async () => new Response(html)));

  it("are found by the names of the files", async () => {
    answer('<script src="/assets/index-one.js"></script>');
    expect(await hasNewVersion(["/assets/index-one.js"])).toBe(false);
    expect(await hasNewVersion(["/assets/index-zero.js"])).toBe(true);
  });

  it("are not reported when the check fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
    expect(await hasNewVersion(["/assets/index-zero.js"])).toBe(false);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    expect(await hasNewVersion(["/assets/index-zero.js"])).toBe(false);
  });

  it("reload a page whose parts are gone, but not over and over", () => {
    const reload = vi.fn();
    const stop = reloadWhenPartIsGone(reload);
    window.dispatchEvent(new Event("vite:preloadError"));
    window.dispatchEvent(new Event("vite:preloadError"));
    stop();
    expect(reload).toHaveBeenCalledOnce();
  });

  it("are offered in the installed app only", async () => {
    vi.resetModules();
    const script = document.createElement("script");
    script.setAttribute("src", "/assets/index-zero.js");
    script.type = "text/plain";
    document.head.append(script);
    vi.doMock("../src/lib/updates", async (original) => ({
      ...(await original<typeof import("../src/lib/updates")>()),
      hasNewVersion: async () => true,
    }));
    const { AppNotices: Notices } = await import("../src/components/AppNotices");
    const { AuthProvider: Provider } = await import("../src/components/AuthProvider");
    const { render: renderFresh } = await import("@testing-library/react");
    script.remove();

    const inBrowser = renderFresh(<Provider><Notices /></Provider>);
    await act(async () => {});
    expect(inBrowser.container).toBeEmptyDOMElement();
    inBrowser.unmount();

    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const installed = renderFresh(<Provider><Notices /></Provider>);
    expect(await installed.findByRole("button", { name: "Update" })).toBeInTheDocument();
    installed.unmount();
  });

  it("show nothing otherwise", () => {
    const { container } = render(<AuthProvider><AppNotices /></AuthProvider>);
    expect(container).toBeEmptyDOMElement();
  });
});
