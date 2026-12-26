import { render, screen } from "@testing-library/react";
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

function renderAt(path: string, session: typeof mockSession | null) {
  setMockClient(createMockSupabase({ session }).client);
  window.history.replaceState({}, "", path);
  return render(<App />);
}

describe("privacy policy", () => {
  it("opens without logging in", async () => {
    renderAt("/privacy", null);

    expect(await screen.findByRole("heading", { name: "Privacy policy" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/privacy");
  });

  it("says that the shopping list, ratings, and notes are stored, with and without an account", async () => {
    renderAt("/privacy", null);

    const items = (await screen.findAllByRole("listitem")).map((item) => item.textContent);
    for (const start of ["What you save.", "Without an account."]) {
      const item = items.find((text) => text?.startsWith(start));
      expect(item).toMatch(/ratings and notes/);
      expect(item).toMatch(/shopping list/);
    }
  });

  it("says what connected agents can see and change, notes included", async () => {
    renderAt("/privacy", null);

    const items = (await screen.findAllByRole("listitem")).map((item) => item.textContent);
    const item = items.find((text) => text?.startsWith("Agents you connect."));
    expect(item).toMatch(/see and change your bar, your shopping list/);
    expect(item).toMatch(/and your ratings and notes/);
    expect(item).toMatch(/the record holds the old and the new\s+one/);
  });

  it("says what is noted when something breaks, and mentions visits only when they are counted", async () => {
    renderAt("/privacy", null);

    const items = (await screen.findAllByRole("listitem")).map((item) => item.textContent);
    expect(items.find((text) => text?.startsWith("When something breaks."))).toMatch(/after 7\s+days/);
    expect(items.some((text) => text?.startsWith("Visits."))).toBe(false);
  });

  it("is linked from the login page", async () => {
    const user = userEvent.setup();
    renderAt("/login", null);

    await user.click(await screen.findByRole("link", { name: "Privacy policy" }));

    expect(await screen.findByRole("heading", { name: "Privacy policy" })).toBeInTheDocument();
  });

  it("is linked from the footer after logging in", async () => {
    renderAt("/bar", mockSession);

    expect(await screen.findByRole("link", { name: "Privacy policy" })).toHaveAttribute(
      "href",
      "/privacy",
    );
  });
});
