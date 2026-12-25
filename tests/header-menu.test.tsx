import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { createMockSupabase, mockSession, setMockClient } from "./helpers/mockSupabase";

vi.mock("../src/lib/supabase", async () => {
  const { mockSupabase } = await import("./helpers/mockSupabase");
  return {
    supabase: mockSupabase,
    isSupabaseConfigured: true,
    requireSupabase: () => mockSupabase,
  };
});

const panel = () => document.getElementById("header-menu-panel");

async function openMenu({ signedIn }: { signedIn: boolean }) {
  setMockClient(createMockSupabase({ session: signedIn ? mockSession : null }).client);
  window.history.replaceState({}, "", "/agents");
  render(<App />);
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: "Menu" }));
  return { user, menu: within(panel()!) };
}

describe("Menu on phones", () => {
  it("has the pages, marks the current one, and closes when one is opened", async () => {
    const { user, menu } = await openMenu({ signedIn: false });
    expect(menu.getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Suggestions", "My bar", "Agents", "Feedback", "Sign in",
    ]);
    expect(menu.getByRole("link", { name: "Agents" })).toHaveAttribute("aria-current", "page");
    expect(menu.queryByRole("button", { name: "Sign out" })).not.toBeInTheDocument();

    await user.click(menu.getByRole("link", { name: "My bar" }));
    expect(window.location.pathname).toBe("/bar");
    expect(panel()).not.toBeInTheDocument();
  });

  it("takes guests to the sign-in page", async () => {
    const { user, menu } = await openMenu({ signedIn: false });
    await user.click(menu.getByRole("link", { name: "Sign in" }));
    expect(window.location.pathname).toBe("/login");
  });

  it("signs out", async () => {
    const { user, menu } = await openMenu({ signedIn: true });
    expect(menu.queryByRole("link", { name: "Sign in" })).not.toBeInTheDocument();
    await user.click(menu.getByRole("button", { name: "Sign out" }));
    await vi.waitFor(() => expect(window.location.pathname).toBe("/login"));
  });

  it("opens the settings in its place, and starts with the pages again next time", async () => {
    const { user, menu } = await openMenu({ signedIn: true });
    await user.click(menu.getByRole("button", { name: "Settings" }));
    expect(panel()).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Settings" })).toHaveFocus();

    await user.click(screen.getByRole("radio", { name: "Dark" }));
    expect(document.documentElement.dataset.theme).toBe("dark");

    const button = screen.getByRole("button", { name: "Menu" });
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("region", { name: "Settings" })).not.toBeInTheDocument();
    expect(button).toHaveFocus();
    await user.click(button);
    expect(panel()).toBeInTheDocument();
  });

  it("goes back from the settings to the menu with the X", async () => {
    const { user, menu } = await openMenu({ signedIn: false });
    await user.click(menu.getByRole("button", { name: "Settings" }));
    await user.click(screen.getByRole("button", { name: "Back to menu" }));

    expect(screen.queryByRole("region", { name: "Settings" })).not.toBeInTheDocument();
    const again = within(panel()!);
    expect(again.getByRole("link", { name: "My bar" })).toBeInTheDocument();
    expect(again.getByRole("button", { name: "Settings" })).toHaveFocus();
  });

  it("has no X in the settings that open from their own button", async () => {
    const { user } = await openMenu({ signedIn: false });
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Settings" }));
    expect(screen.getByRole("region", { name: "Settings" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Back to menu" })).not.toBeInTheDocument();
  });

  it("closes with its button, Escape, or a tap outside", async () => {
    const { user } = await openMenu({ signedIn: false });
    const button = screen.getByRole("button", { name: "Menu" });
    expect(button).toHaveAttribute("aria-expanded", "true");
    await user.click(button);
    expect(panel()).not.toBeInTheDocument();

    await user.click(button);
    await user.keyboard("{Escape}");
    expect(panel()).not.toBeInTheDocument();
    expect(button).toHaveFocus();

    await user.click(button);
    await user.click(screen.getByRole("main"));
    expect(panel()).not.toBeInTheDocument();
  });
});
