import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { findAgent } from "../src/lib/agents";
import { leaveSite } from "../src/lib/leaveSite";
import {
  createMockSupabase,
  makeBarRow,
  mockUser,
  setMockClient,
  type ChangeRow,
  type MockSupabaseOptions,
} from "./helpers/mockSupabase";

vi.mock("../src/lib/leaveSite", () => ({ leaveSite: vi.fn() }));
vi.mock("../src/lib/supabase", async () => {
  const { mockSupabase } = await import("./helpers/mockSupabase");
  return {
    supabase: mockSupabase,
    isSupabaseConfigured: true,
    requireSupabase: () => mockSupabase,
  };
});

beforeEach(() => vi.mocked(leaveSite).mockClear());

const claude = "https://claude.ai/api/mcp/auth_callback";
const clientId = "00000000-0000-4000-8000-0000000000c1";

function askFrom(redirect_uri: string, name = "Claude") {
  return {
    authorization_id: "request-1",
    redirect_uri,
    client: { id: clientId, name, uri: "", logo_uri: "" },
    user: mockUser,
    scope: "email",
  };
}

function open(path: string, options: MockSupabaseOptions = {}) {
  const mock = createMockSupabase(options);
  setMockClient(mock.client);
  window.history.replaceState({}, "", path);
  render(<App />);
  return mock;
}

describe("which agents may connect", () => {
  it.each([
    [claude, "Claude"],
    ["https://chatgpt.com/connector_platform_oauth_redirect", "ChatGPT"],
    ["https://chatgpt.com/connector/oauth/abc-123_x", "ChatGPT"],
    ["http://localhost:53122/callback", "an app on this computer"],
    ["http://127.0.0.1:53122/callback", "an app on this computer"],
    ["http://[::1]:53122/callback", "an app on this computer"],
  ])("allows %s", (address, name) => {
    expect(findAgent(address)?.name).toBe(name);
  });

  it.each([
    "https://evil.example/api/mcp/auth_callback",
    "https://claude.ai.evil.example/api/mcp/auth_callback",
    "https://claude.ai/share/somebody",
    "https://claude.ai@evil.example/api/mcp/auth_callback",
    "https://user@claude.ai/api/mcp/auth_callback",
    "https://claude.ai:8443/api/mcp/auth_callback",
    "http://claude.ai/api/mcp/auth_callback",
    "http://localhost.evil.example/callback",
    "https://chatgpt.com/connector/oauth/../../evil",
    "javascript:alert(1)",
    "myapp://callback",
    "",
  ])("refuses %s", (address) => {
    expect(findAgent(address)).toBeNull();
  });
});

describe("approval page", () => {
  it("says what the agent can do, and lets it in only after a click", async () => {
    const user = userEvent.setup();
    const { client } = open("/connect?authorization_id=request-1", {
      authorization: askFrom(claude),
    });

    expect(await screen.findByRole("heading", { name: "Let Claude use your Coupe account?" })).toBeInTheDocument();
    expect(screen.getByText("See your bar and your shopping list")).toBeInTheDocument();
    expect(screen.getByText("Add and remove ingredients in both")).toBeInTheDocument();
    expect(screen.getByText(/Mark cocktails as tried or favorite/)).toBeInTheDocument();
    expect(screen.getByText("Read your ratings and the notes you wrote")).toBeInTheDocument();
    expect(screen.getByText(/Rate cocktails and write notes, and change or remove yours/)).toBeInTheDocument();
    expect(screen.queryByText("Change your ratings or notes")).not.toBeInTheDocument();
    expect(screen.getByText(/name, email address/)).toBeInTheDocument();
    expect(screen.getByText(/go back to claude\.ai/)).toBeInTheDocument();
    expect(client.auth.oauth.approveAuthorization).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Allow" }));
    expect(client.auth.oauth.approveAuthorization).toHaveBeenCalledWith("request-1", {
      skipBrowserRedirect: true,
    });
    expect(leaveSite).toHaveBeenCalledWith(`${claude}?code=mock-code`);
  });

  it("goes back without access when the person refuses", async () => {
    const user = userEvent.setup();
    const { client } = open("/connect?authorization_id=request-1", {
      authorization: askFrom(claude),
    });
    await user.click(await screen.findByRole("button", { name: "Don't allow" }));
    expect(client.auth.oauth.approveAuthorization).not.toHaveBeenCalled();
    expect(leaveSite).toHaveBeenCalledWith(`${claude}?error=access_denied`);
  });

  it("goes by the address, not by the name an app gives itself", async () => {
    open("/connect?authorization_id=request-1", {
      authorization: askFrom("https://evil.example/callback", "Claude"),
    });
    expect(await screen.findByRole("heading", { name: "Coupe can't connect this app" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Allow" })).not.toBeInTheDocument();
  });

  it("warns that it can't check an app on the person's computer", async () => {
    open("/connect?authorization_id=request-1", {
      authorization: askFrom("http://localhost:53122/callback", "Claude"),
    });
    expect(
      await screen.findByRole("heading", { name: "Let an app on this computer use your Coupe account?" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/can't check which app it is/)).toBeInTheDocument();
  });

  it("returns an agent that was approved before, but only to an allowed address", async () => {
    open("/connect?authorization_id=request-1", {
      authorization: { redirect_url: `${claude}?code=1` },
    });
    await waitFor(() => expect(leaveSite).toHaveBeenCalledWith(`${claude}?code=1`));
  });

  it("doesn't send an earlier approval to another address", async () => {
    open("/connect?authorization_id=request-1", {
      authorization: { redirect_url: "https://evil.example/?code=1" },
    });
    expect(await screen.findByRole("heading", { name: "Coupe can't connect this app" })).toBeInTheDocument();
    expect(leaveSite).not.toHaveBeenCalled();
  });

  it.each(["/connect", "/connect?authorization_id=old"])("explains an expired request at %s", async (path) => {
    open(path, { authorization: null });
    expect(await screen.findByRole("heading", { name: "This request has expired" })).toBeInTheDocument();
  });

  it("keeps the request while the person signs in", async () => {
    const user = userEvent.setup();
    const { client } = open("/connect?authorization_id=request-1", { session: null });
    await user.click(await screen.findByRole("link", { name: "Sign in" }));
    await user.click(await screen.findByRole("button", { name: "Continue with Google" }));
    expect(client.auth.signInWithOAuth.mock.calls[0][0].options?.redirectTo).toBe(
      `${window.location.origin}/connect?authorization_id=request-1`,
    );
  });

  it("lets the person try again when answering fails", async () => {
    const user = userEvent.setup();
    const { client } = open("/connect?authorization_id=request-1", { authorization: askFrom(claude) });
    client.auth.oauth.approveAuthorization.mockRejectedValueOnce(new Error("offline"));
    await user.click(await screen.findByRole("button", { name: "Allow" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("That didn't work");
    expect(screen.getByRole("button", { name: "Allow" })).toBeEnabled();
    expect(leaveSite).not.toHaveBeenCalled();
  });
});

function makeChange(overrides: Partial<ChangeRow>): ChangeRow {
  return {
    id: crypto.randomUUID(),
    user_id: mockUser.id,
    client_name: "Claude",
    kind: "bar",
    was_on_list: false,
    old_value: null,
    new_value: null,
    action: "added",
    name: "Campari",
    normalized_name: "campari",
    created_at: "2026-01-01T12:00:00.000Z",
    undone_at: null,
    ...overrides,
  };
}

describe("connected agents page", () => {
  const grants = [
    {
      client: { id: clientId, name: "Claude", uri: "", logo_uri: "" },
      scopes: ["email"],
      granted_at: "2026-01-01T12:00:00.000Z",
    },
  ];

  it("opens from settings and disconnects an agent", async () => {
    const user = userEvent.setup();
    const { client } = open("/bar", { grants });
    await user.click(await screen.findByRole("button", { name: "Settings" }));
    await user.click(screen.getByRole("link", { name: "Connected agents" }));

    expect(await screen.findByText(/see and change your bar.+and your ratings and notes/)).toBeInTheDocument();
    await user.click(await screen.findByRole("button", { name: /^Disconnect Claude/ }));
    expect(await screen.findByText("No agents are connected.")).toBeInTheDocument();
    expect(client.auth.oauth.revokeGrant).toHaveBeenCalledWith({ clientId });
  });

  it("undoes an added and a removed ingredient", async () => {
    const user = userEvent.setup();
    const { state } = open("/connected-agents", {
      rows: [makeBarRow({ name: "Campari", normalized_name: "campari" })],
      changes: [
        makeChange({}),
        makeChange({ action: "removed", name: "Gin", normalized_name: "gin" }),
      ],
    });

    await user.click(await screen.findByRole("button", { name: "Undo: Added Campari to your bar" }));
    await waitFor(() => expect(screen.getAllByText("Undone")).toHaveLength(1));
    await user.click(screen.getByRole("button", { name: "Undo: Removed Gin from your bar" }));
    await waitFor(() => expect(screen.getAllByText("Undone")).toHaveLength(2));
    expect(state.rows.map(({ normalized_name }) => normalized_name)).toEqual(["gin"]);
  });

  it("undoes changes to the shopping list and to marks", async () => {
    const user = userEvent.setup();
    const { state } = open("/connected-agents", {
      rows: [makeBarRow({ name: "Campari", normalized_name: "campari" })],
      shopping: [makeBarRow({ name: "Gin", normalized_name: "gin" })],
      marks: [{ user_id: mockUser.id, recipe_id: "negroni", tried: true, favorite: false, note: "Mine" }],
      changes: [
        makeChange({ was_on_list: true }),
        makeChange({ kind: "list", name: "Gin", normalized_name: "gin" }),
        makeChange({ kind: "tried", name: "negroni", normalized_name: "negroni" }),
        makeChange({ kind: "favorite", action: "removed", name: "negroni", normalized_name: "negroni" }),
      ],
    });

    let undone = 0;
    for (const change of [
      "Moved Campari from your shopping list to your bar",
      "Added Gin to your shopping list",
      "Marked Negroni as tried",
      "Removed Negroni from your favorites",
    ]) {
      await user.click(await screen.findByRole("button", { name: `Undo: ${change}` }));
      undone += 1;
      await waitFor(() => expect(screen.queryAllByText("Undone")).toHaveLength(undone));
    }
    expect(state.rows).toEqual([]);
    expect(state.shopping.map(({ name }) => name)).toEqual(["Campari"]);
    expect(state.marks).toMatchObject([{ tried: false, favorite: true, note: "Mine" }]);
  });

  it("undoes ratings and notes, and shows what they were", async () => {
    const user = userEvent.setup();
    const about = (recipe: string) => ({ name: recipe, normalized_name: recipe });
    const { state } = open("/connected-agents", {
      marks: [
        { user_id: mockUser.id, recipe_id: "negroni", tried: true, favorite: false, rating: 4, note: "Less ice" },
        { user_id: mockUser.id, recipe_id: "mojito", tried: true, favorite: false },
      ],
      changes: [
        makeChange({ kind: "rating", ...about("negroni"), old_value: "2", new_value: "4" }),
        makeChange({ kind: "note", ...about("negroni"), new_value: "Less ice" }),
        makeChange({ kind: "rating", action: "removed", ...about("mojito"), old_value: "1" }),
        makeChange({ kind: "note", action: "removed", ...about("mojito"), old_value: "Too sweet" }),
      ],
    });

    let undone = 0;
    for (const change of [
      "Changed your rating of Negroni from 2 to 4 stars",
      "Wrote a note on Negroni: “Less ice”",
      "Removed your rating of Mojito, which was 1 star",
      "Removed your note on Mojito: “Too sweet”",
    ]) {
      await user.click(await screen.findByRole("button", { name: `Undo: ${change}` }));
      undone += 1;
      await waitFor(() => expect(screen.queryAllByText("Undone")).toHaveLength(undone));
    }
    expect(state.marks).toMatchObject([
      { recipe_id: "negroni", tried: true, rating: 2, note: "" },
      { recipe_id: "mojito", tried: true, rating: 1, note: "Too sweet" },
    ]);
  });

  it("offers no undo for a rating or note that was changed again since", async () => {
    open("/connected-agents", {
      marks: [
        { user_id: mockUser.id, recipe_id: "negroni", tried: true, favorite: false, rating: 5, note: "Mine" },
      ],
      changes: [
        makeChange({ kind: "rating", name: "negroni", normalized_name: "negroni", new_value: "4" }),
        makeChange({ kind: "note", name: "negroni", normalized_name: "negroni", new_value: "Agent" }),
      ],
    });
    expect(await screen.findByText("Rated Negroni 4 stars")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Undo/ })).not.toBeInTheDocument();
  });

  it("doesn't offer to put back on the list what was bought since", async () => {
    open("/connected-agents", {
      rows: [makeBarRow({ name: "Gin", normalized_name: "gin" })],
      changes: [makeChange({ kind: "list", action: "removed", name: "Gin", normalized_name: "gin" })],
    });
    expect(await screen.findByText("Removed Gin from your shopping list")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Undo/ })).not.toBeInTheDocument();
  });

  it("offers no undo when the person already changed it back", async () => {
    open("/connected-agents", { changes: [makeChange({})] });
    const list = await screen.findByRole("list", { name: "Recent changes by agents" });
    expect(within(list).getByText(/Added Campari/)).toBeInTheDocument();
    expect(within(list).queryByRole("button")).not.toBeInTheDocument();
  });

  it("says so when undoing fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const user = userEvent.setup();
    open("/connected-agents", {
      rows: [makeBarRow({ name: "Campari", normalized_name: "campari" })],
      changes: [makeChange({})],
      undoError: "broken",
    });
    await user.click(await screen.findByRole("button", { name: "Undo: Added Campari to your bar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not undo the change");
  });

  it("asks guests to sign in, and isn't offered to them in settings", async () => {
    const user = userEvent.setup();
    open("/connected-agents", { session: null });
    expect(await screen.findByText(/to see which agents can use/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Settings" }));
    expect(screen.queryByRole("link", { name: "Connected agents" })).not.toBeInTheDocument();
  });
});
