import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { startTheme, themeChoices, themeStorageKey } from "../src/lib/theme";
import { createMockSupabase, mockSession, setMockClient } from "./helpers/mockSupabase";

vi.mock("../src/lib/supabase", async () => {
  const { mockSupabase } = await import("./helpers/mockSupabase");
  return {
    supabase: mockSupabase,
    isSupabaseConfigured: true,
    requireSupabase: () => mockSupabase,
  };
});

const shownTheme = () => document.documentElement.dataset.theme;

let device: EventTarget & { matches: boolean };
let stopTheme: (() => void) | undefined;

function setDevice(setting: "light" | "dark") {
  device.matches = setting === "dark";
  act(() => void device.dispatchEvent(new Event("change")));
}

function open() {
  stopTheme?.();
  stopTheme = startTheme();
  setMockClient(createMockSupabase({ session: mockSession }).client);
  window.history.replaceState({}, "", "/bar");
  render(<App />);
}

async function openSettings() {
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: "Settings" }));
  return user;
}

beforeEach(() => {
  device = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal("matchMedia", () => device);
});

afterEach(() => {
  stopTheme?.();
  stopTheme = undefined;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.theme;
});

describe("theme setting", () => {
  it("follows the device until a theme is chosen", async () => {
    open();
    expect(shownTheme()).toBe("light");
    setDevice("dark");
    expect(shownTheme()).toBe("dark");

    const user = await openSettings();
    expect(screen.getByRole("radio", { name: "Match my device" })).toBeChecked();
    await user.click(screen.getByRole("radio", { name: "Light" }));
    expect(shownTheme()).toBe("light");
    setDevice("light");
    setDevice("dark");
    expect(shownTheme()).toBe("light");

    await user.click(screen.getByRole("radio", { name: "Match my device" }));
    expect(shownTheme()).toBe("dark");
  });

  it("keeps the chosen theme for the next visit", async () => {
    open();
    const user = await openSettings();
    await user.click(screen.getByRole("radio", { name: "Cyberpunk" }));

    cleanup();
    delete document.documentElement.dataset.theme;
    open();
    expect(shownTheme()).toBe("cyberpunk");
    await openSettings();
    expect(screen.getByRole("radio", { name: "Cyberpunk" })).toBeChecked();
  });

  it("still changes the theme when the browser blocks saving", async () => {
    open();
    const user = await openSettings();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    await user.click(screen.getByRole("radio", { name: "Dark" }));

    expect(shownTheme()).toBe("dark");
    expect(screen.getByRole("alert")).toHaveTextContent("did not allow Coupe to save");
  });

  it("closes the panel with Escape or a click outside it", async () => {
    open();
    const user = await openSettings();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("region", { name: "Settings" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Settings" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Settings" }));
    expect(screen.getByRole("region", { name: "Settings" })).toBeInTheDocument();
    await user.click(await screen.findByRole("heading", { name: "Ingredients I have" }));
    expect(screen.queryByRole("region", { name: "Settings" })).not.toBeInTheDocument();
  });
});

describe("script that sets the theme before the page draws", () => {
  const html = readFileSync(resolve(process.cwd(), "index.html"), "utf8");
  const script = html.match(/<script>([\s\S]*?)<\/script>/)![1];

  it.each([null, "unknown", ...themeChoices])("agrees with the app when %s is saved", (saved) => {
    for (const matches of [false, true]) {
      device.matches = matches;
      if (saved) localStorage.setItem(themeStorageKey, saved);

      new Function(script)();
      const early = shownTheme();
      stopTheme?.();
      stopTheme = startTheme();
      expect(early).toBe(shownTheme());
    }
  });
});

describe("theme colors", () => {
  const css = readFileSync(resolve(process.cwd(), "src/styles.css"), "utf8");

  it.each(["light", "dark", "cyberpunk"])("starts %s in its own background color", (theme) => {
    const html = readFileSync(resolve(process.cwd(), "index.html"), "utf8");
    expect(html).toContain(`${theme}: "${tokens(theme).bg}"`);
    // Before the scripts, so that nothing is drawn without styles.
    expect(html).toContain('<link rel="stylesheet" href="/src/styles.css" />');
    expect(html).toMatch(/<svg class="brand-icon[^>]* width="26" height="26"/);
  });

  function tokens(theme: string): Record<string, string> {
    // The last block is the theme's own; an earlier one holds what light and dark share.
    const blocks = [...css.matchAll(new RegExp(`\\[data-theme="${theme}"\\] \\{([\\s\\S]*?)\\n\\}`, "g"))];
    const block = blocks.at(-1)![1];
    return Object.fromEntries(
      [...block.matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)].map(([, name, color]) => [name, color]),
    );
  }

  function luminance(color: string): number {
    const [red, green, blue] = [1, 3, 5].map((start) => {
      const value = parseInt(color.slice(start, start + 2), 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  }

  function contrast(first: string, second: string): number {
    const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
    return (light + 0.05) / (dark + 0.05);
  }

  // 4.5 is the WCAG AA minimum for text, and 3 for icons and the edges of controls.
  it.each(["light", "dark"])("keeps text and controls readable in %s", (theme) => {
    const color = tokens(theme);
    for (const background of [
      "bg", "bg-deep", "surface", "surface-raised", "surface-input",
    ]) {
      for (const text of [
        "text", "muted", "accent", "accent-strong", "accent-bright",
        "highlight", "highlight-strong", "warning", "danger", "success",
      ]) {
        expect(contrast(color[text], color[background]), `${text} on ${background}`).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(color["line-strong"], color[background]), `line on ${background}`).toBeGreaterThanOrEqual(3);
    }
    for (const background of ["header-bg", "footer-bg"]) {
      for (const text of ["header-text", "header-muted"]) {
        expect(contrast(color[text], color[background]), `${text} on ${background}`).toBeGreaterThanOrEqual(4.5);
      }
    }
    // What cards draw, on their own color.
    for (const drawn of ["ready-dot", "icon"]) {
      expect(contrast(color[drawn], color["surface-raised"]), drawn).toBeGreaterThanOrEqual(3);
    }
    expect(contrast(color["header-control"], color["header-bg"])).toBeGreaterThanOrEqual(3);
    for (const background of ["button-bg", "button-bg-hover"]) {
      expect(contrast(color["on-accent"], color[background]), background).toBeGreaterThanOrEqual(4.5);
    }
    // People often can't press these, but still want to know what they are.
    expect(contrast(color["disabled-text"], color["disabled-bg"])).toBeGreaterThanOrEqual(3);
  });
});
