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
