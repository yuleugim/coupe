import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { readGuestRecord, updateGuestRecord } from "../src/lib/guestStorage";
import {
  createMockSupabase,
  makeBarRow,
  setMockClient,
  type MockSupabaseOptions,
} from "./helpers/mockSupabase";

vi.mock("../src/lib/supabase", async () => {
  const { mockSupabase } = await import("./helpers/mockSupabase");
  return {
    supabase: mockSupabase,
    isSupabaseConfigured: true,
    requireSupabase: () => mockSupabase,
  };
});

beforeEach(() => vi.restoreAllMocks());

let nextId = 1;
const row = (name: string) =>
  makeBarRow({
    id: `00000000-0000-4000-8000-${String(nextId++).padStart(12, "0")}`,
    name,
    normalized_name: name.toLowerCase(),
  });

function setup(path: string, options: MockSupabaseOptions = {}) {
  const mock = createMockSupabase(options);
  setMockClient(mock.client);
  window.history.replaceState({}, "", path);
  render(<App />);
  return { ...mock, user: userEvent.setup() };
}

const addButton = { name: "Add to shopping list" };
const findList = async () => within(await screen.findByRole("region", { name: "Shopping list" }));
const queryList = () => screen.queryByRole("region", { name: "Shopping list" });
const names = (rows: { normalized_name: string }[]) =>
  rows.map(({ normalized_name }) => normalized_name).sort();

describe("adding to the shopping list from a recipe", () => {
  it("adds every required ingredient that is missing", async () => {
    const { user, state } = setup("/recipes/negroni", { rows: [row("Gin")] });
    const missing = (await screen.findByText("Not in your bar:")).closest("p")!;
    expect(missing).toHaveTextContent(/Campari/);
    expect(missing).toHaveTextContent(/Sweet Vermouth/i);
    expect(missing).not.toHaveTextContent(/Gin/);

    await user.click(screen.getByRole("button", addButton));
    const link = await screen.findByRole("link", { name: "shopping list" });
    expect(link).toHaveFocus();
    expect(names(state.shopping)).toEqual(["campari", "sweet vermouth"]);
    expect(names(state.rows)).toEqual(["gin"]);

    await user.click(link);
    expect((await findList()).getAllByRole("checkbox")).toHaveLength(2);
  });

  it("adds only what is not on the list yet", async () => {
    const { user, state } = setup("/recipes/negroni", {
      rows: [row("Gin")],
      shopping: [row("Campari")],
    });
    await user.click(await screen.findByRole("button", addButton));
    await screen.findByRole("link", { name: "shopping list" });
    expect(names(state.shopping)).toEqual(["campari", "sweet vermouth"]);
  });

  it("says nothing when the bar has everything", async () => {
    setup("/recipes/negroni", { rows: ["Gin", "Campari", "Sweet Vermouth"].map(row) });
    const tried = await screen.findByRole("button", { name: "Tried: Negroni" });
    await waitFor(() => expect(tried).toBeEnabled());
    expect(screen.queryByText("Not in your bar:")).not.toBeInTheDocument();
  });

  it("never counts water or ice as missing", async () => {
    setup("/recipes/mint-julep");
    const missing = (await screen.findByText("Not in your bar:")).closest("p")!;
    expect(missing).not.toHaveTextContent(/water|\bice\b/i);
  });

  it("works in the recipe panel, and shows there when saving fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const options: MockSupabaseOptions = { rows: [row("Gin")], shoppingSaveError: "Mock failure" };
    const { user, state } = setup("/suggestions?q=negroni&sort=name", options);
    await user.click(await screen.findByRole("link", { name: "Negroni" }));
    const panel = within(await screen.findByRole("dialog"));
    await user.click(await panel.findByRole("button", addButton));
    expect(await panel.findByRole("alert")).toHaveTextContent("Could not add to your shopping list.");
    expect(state.shopping).toEqual([]);

    options.shoppingSaveError = undefined;
    await user.click(panel.getByRole("button", addButton));
    await panel.findByRole("link", { name: "shopping list" });
    expect(panel.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("adding to the shopping list from what to get next", () => {
  it("adds the ingredient and suggests others instead", async () => {
    const { user, state } = setup("/bar", { rows: [row("Gin"), row("Campari")] });
    await user.click(await screen.findByRole("button", { name: /^Sweet Vermouth unlocks/i }));
    const panel = within(await screen.findByRole("dialog"));
    await user.click(await panel.findByRole("button", addButton));
    await panel.findByRole("link", { name: "shopping list" });
    expect(names(state.shopping)).toEqual(["sweet vermouth"]);

    await user.click(panel.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const next = within(screen.getByRole("region", { name: "What to get next" }));
    expect(next.getAllByRole("button")).toHaveLength(3);
    expect(next.queryByRole("button", { name: /^Sweet Vermouth unlocks/i })).not.toBeInTheDocument();
    expect((await findList()).getByRole("checkbox", { name: /Sweet Vermouth/i })).toBeInTheDocument();
  });
});

describe("the shopping list on My bar", () => {
  it("moves what is ticked off to the bar, and can undo that", async () => {
    const { user, state } = setup("/bar", { shopping: [row("Campari")] });
    expect(await screen.findByRole("heading", { name: "Your bar is empty" })).toBeInTheDocument();
    await user.click((await findList()).getByRole("checkbox", { name: "Campari" }));

    expect(await screen.findByText("Campari is now in your bar.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Shopping list" })).toHaveFocus();
    expect(screen.getByRole("button", { name: "Remove Campari" })).toBeInTheDocument();
    expect(names(state.rows)).toEqual(["campari"]);
    expect(state.shopping).toEqual([]);

    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(await screen.findByRole("checkbox", { name: "Campari" })).not.toBeChecked();
    expect(state.rows).toEqual([]);
    expect(names(state.shopping)).toEqual(["campari"]);
  });

  it("removes something without adding it to the bar", async () => {
    const { user, state } = setup("/bar", { rows: [row("Gin")], shopping: [row("Campari")] });
    await user.click(
      await screen.findByRole("button", { name: "Remove Campari from your shopping list" }),
    );
    await waitFor(() => expect(queryList()).not.toBeInTheDocument());
    expect(state.shopping).toEqual([]);
    expect(names(state.rows)).toEqual(["gin"]);
  });

  it("loses what is added to the bar in another way", async () => {
    const { user } = setup("/bar", { rows: [row("Gin")], shopping: [row("Campari")] });
    await findList();
    await user.type(screen.getByRole("combobox", { name: "Add an ingredient" }), "Campari");
    await user.click(screen.getByRole("option", { name: "Campari" }));
    await user.click(screen.getByRole("button", { name: "Add" }));
    await waitFor(() => expect(queryList()).not.toBeInTheDocument());
  });

  it("leaves out what the bar has under a brand that was merged", async () => {
    setup("/bar", { rows: [row("Cointreau")], shopping: [row("Triple Sec"), row("Campari")] });
    expect((await findList()).getAllByRole("checkbox")).toHaveLength(1);
  });

  it("stays away while there is nothing on it", async () => {
    setup("/bar", { rows: [row("Gin")] });
    await screen.findByRole("list", { name: "Your bar ingredients" });
    expect(queryList()).not.toBeInTheDocument();
  });

  it("keeps something on the list when it can't be moved", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { user, state } = setup("/bar", { shopping: [row("Campari")], insertError: "Mock failure" });
    await user.click((await findList()).getByRole("checkbox", { name: "Campari" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not add the ingredient.");
    expect(screen.getByRole("checkbox", { name: "Campari" })).not.toBeChecked();
    expect(names(state.shopping)).toEqual(["campari"]);
  });

  it("doesn't get in the way of the bar when it can't be loaded", async () => {
    const options = { rows: [row("Gin")], shoppingListError: "Mock failure" };
    const { user, state } = setup("/bar", options);
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load your shopping list.");
    await user.type(screen.getByRole("combobox", { name: "Add an ingredient" }), "Campari");
    await user.click(screen.getByRole("option", { name: "Campari" }));
    await user.click(screen.getByRole("button", { name: "Add" }));
    expect(await screen.findByRole("button", { name: "Remove Campari" })).toBeInTheDocument();
    expect(names(state.rows)).toEqual(["campari", "gin"]);

    cleanup();
    setup("/recipes/negroni", options);
    const tried = await screen.findByRole("button", { name: "Tried: Negroni" });
    await waitFor(() => expect(tried).toBeEnabled());
    expect(screen.queryByRole("button", addButton)).not.toBeInTheDocument();
  });

  it("stays in the browser for a guest, also next to a bar from before there were lists", async () => {
    const gin = { id: "gin", name: "Gin", normalized_name: "gin" };
    updateGuestRecord(() => ({ active: true, ingredients: [gin] }));
    const { user } = setup("/recipes/negroni", { session: null });
    await user.click(await screen.findByRole("button", addButton));
    await user.click(await screen.findByRole("link", { name: "shopping list" }));
    expect(names(readGuestRecord().shopping)).toEqual(["campari", "sweet vermouth"]);

    await user.click((await findList()).getByRole("checkbox", { name: "Campari" }));
    await screen.findByText("Campari is now in your bar.");
    expect(names(readGuestRecord().ingredients)).toEqual(["campari", "gin"]);
    expect(names(readGuestRecord().shopping)).toEqual(["sweet vermouth"]);
    expect(fetch).not.toHaveBeenCalled();
  });
});
