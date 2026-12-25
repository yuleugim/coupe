import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { feedbackUrl } from "../src/lib/feedback";
import { createMockSupabase, mockSession, setMockClient } from "./helpers/mockSupabase";

vi.mock("../src/lib/supabase", async () => {
  const { mockSupabase } = await import("./helpers/mockSupabase");
  return {
    supabase: mockSupabase,
    isSupabaseConfigured: true,
    requireSupabase: () => mockSupabase,
  };
});

const name = "Send feedback on GitHub";

function renderAt(path: string, session: typeof mockSession | null = null) {
  setMockClient(createMockSupabase({ session }).client);
  window.history.replaceState({}, "", path);
  render(<App />);
}

describe("feedback button", () => {
  it.each([
    "/",
    "/bar",
    "/agents",
    "/recipes/negroni",
    "/login",
    "/privacy",
    "/connect",
    "/no-such-page",
  ])("is on %s, without an account", async (path) => {
    renderAt(path);

    const button = await screen.findByRole("link", { name });
    expect(button).toHaveAttribute("href", feedbackUrl);
    expect(button).toHaveAttribute("target", "_blank");
  });

  it.each(["/", "/login", "/privacy", "/connect"])("is a plain link at the end of %s on phones", async (path) => {
    renderAt(path);

    const link = await screen.findByRole("link", { name: "Feedback" });
    expect(link).toHaveAttribute("href", feedbackUrl);
    expect(link.closest(".phone-only")).toBeInTheDocument();
  });

  it("is on the pages of an account", async () => {
    renderAt("/connected-agents", mockSession);

    expect(await screen.findByRole("link", { name })).toBeInTheDocument();
  });

  it("sends nothing about the page or the person along", async () => {
    renderAt("/suggestions?q=negroni", mockSession);

    // GitHub's form starts empty, so the address holds only which form to open.
    const { searchParams } = new URL(
      (await screen.findByRole<HTMLAnchorElement>("link", { name })).href,
    );
    expect([...searchParams.keys()]).toEqual(["template"]);
  });

  it("has its own place in the recipe panel, and stays out of the mixing view", async () => {
    const user = userEvent.setup();
    renderAt("/suggestions?q=negroni", mockSession);
    await user.click(await screen.findByRole("link", { name: "Negroni" }));

    const panel = within(await screen.findByRole("dialog", { name: "Negroni" }));
    const footer = within(panel.getByRole("link", { name: "Full recipe and credits" }).parentElement!);
    expect(footer.getByRole("link", { name })).toHaveAttribute("href", feedbackUrl);

    await user.click(panel.getByRole("button", { name: "Start mixing" }));
    const mixing = (await screen.findByRole("button", { name: "Close mixing view" })).closest("dialog")!;
    expect(within(mixing).queryByRole("link", { name })).not.toBeInTheDocument();
  });

  it("opens a form that exists and warns that feedback is public", () => {
    const file = new URL(feedbackUrl).searchParams.get("template")!;
    const form = readFileSync(resolve(process.cwd(), ".github/ISSUE_TEMPLATE", file), "utf8");
    expect(form).toMatch(/^name: \S/m);
    expect(form).toMatch(/^description: \S/m);
    expect(form).toMatch(/^body:/m);
    expect(form).toContain("is public");
  });
});
