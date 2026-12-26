import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { agentAddress, pages, siteAddress } from "../src/lib/pages";
import { createMockSupabase, mockSession, setMockClient } from "./helpers/mockSupabase";

vi.mock("../src/lib/supabase", async () => {
  const { mockSupabase } = await import("./helpers/mockSupabase");
  return {
    supabase: mockSupabase,
    isSupabaseConfigured: true,
    requireSupabase: () => mockSupabase,
  };
});

afterEach(() => vi.restoreAllMocks());

function renderAt(path: string, session: typeof mockSession | null = null) {
  setMockClient(createMockSupabase({ session }).client);
  window.history.replaceState({}, "", path);
  return render(<App />);
}

const heading = { name: "Use Coupe with your AI agent", level: 1 };

describe("page about AI agents", () => {
  it("opens without an account and shows the address the Worker answers", async () => {
    renderAt("/agents");

    expect(await screen.findByRole("heading", heading)).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe(pages["/agents"].title));
    expect(agentAddress).toBe(`${siteAddress}/mcp`);
    expect(screen.getByText(agentAddress)).toBeInTheDocument();
    expect(screen.getByText(/a smoky sour without egg white/)).toBeInTheDocument();
    expect(screen.getByText(/Which one ingredient should I get next/)).toBeInTheDocument();
  });

  it("copies the address and the Claude Code command", async () => {
    const user = userEvent.setup();
    renderAt("/agents");

    await user.click(await screen.findByRole("button", { name: "Copy the address" }));
    expect(await navigator.clipboard.readText()).toBe(agentAddress);
    expect(screen.getByText("Copied.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Copy the Claude Code command" }));
    expect(await navigator.clipboard.readText()).toBe(
      `claude mcp add --transport http coupe ${agentAddress}`,
    );
  });

  it("says so when the browser doesn't allow copying", async () => {
    const user = userEvent.setup();
    renderAt("/agents");
    const button = await screen.findByRole("button", { name: "Copy the address" });
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("Not allowed"));

    await user.click(button);
    expect(await screen.findByText(/Couldn't copy/)).toBeInTheDocument();
  });

  it("is linked from the home page for guests", async () => {
    renderAt("/");
    expect(await screen.findByRole("link", { name: /AI agent/, hidden: false })).toHaveAttribute(
      "href",
      "/agents",
    );
  });

  it("is linked from the header, and leads signed-in people to their connected agents", async () => {
    const user = userEvent.setup();
    renderAt("/bar", mockSession);

    await user.click(await screen.findByRole("link", { name: "Agents" }));
    const [button] = await screen.findAllByRole("link", { name: "Connected agents" });
    await user.click(button);
    expect(await screen.findByRole("heading", { name: "Connected agents", level: 1 })).toBeInTheDocument();
  });

  it("explains accounts and what to do when signing in fails", async () => {
    renderAt("/agents");
    expect(await screen.findByRole("heading", { name: "Use your Coupe account" })).toBeInTheDocument();
    expect(screen.getByText(/Read your ratings and notes/)).toHaveTextContent("save new ones when you tell it how a drink was.");
    expect(screen.getByText(/remove Coupe\s+under Connectors, add it again/)).toBeInTheDocument();
    expect(screen.getByText("Coupe accounts haven't been tried with ChatGPT yet.")).toBeInTheDocument();
  });

  it("shows guests no button for connected agents, only the link in the explanation", async () => {
    renderAt("/agents");
    expect(await screen.findByRole("heading", heading)).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Connected agents/ })).toHaveLength(1);
  });

  it("is linked from the footer for everyone", async () => {
    const user = userEvent.setup();
    renderAt("/bar", mockSession);

    await user.click(await screen.findByRole("link", { name: "Use with AI" }));
    expect(await screen.findByRole("heading", heading)).toBeInTheDocument();
  });
});
