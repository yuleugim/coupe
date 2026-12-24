import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { isAlwaysAvailable } from "../src/lib/alwaysAvailable";
import { readGuestRecord, updateGuestRecord } from "../src/lib/guestStorage";
import { rankCocktails } from "../src/lib/matching";
import { cocktailCatalog, cocktails, ingredientCatalog } from "../src/lib/recipes";
import { createMockSupabase, makeBarRow, mockSession, setMockClient } from "./helpers/mockSupabase";

vi.mock("../src/lib/supabase", async () => {
  const { mockSupabase } = await import("./helpers/mockSupabase");
  return {
    supabase: mockSupabase,
    isSupabaseConfigured: true,
    requireSupabase: () => mockSupabase,
  };
});

const rows = ["Bourbon whiskey", "Honey syrup", "Water"].map((name, index) =>
  makeBarRow({ id: `row-${index}`, name, normalized_name: name.toLowerCase() }),
);

function open(path: string, session: typeof mockSession | null) {
  const mock = createMockSupabase({ session, rows: session ? structuredClone(rows) : [] });
  setMockClient(mock.client);
  window.history.replaceState({}, "", path);
  render(<App />);
  return mock;
}

async function findBarItems() {
  const list = await screen.findByRole("list", { name: "Your bar ingredients" });
  return within(list).getAllByRole("listitem").map((item) => item.firstChild?.textContent);
}

describe("water and ice", () => {
  // Fails when new recipe data brings another kind, so that someone decides.
  it("covers every plain water and ice in the catalog, and nothing else", () => {
    const names = ingredientCatalog.ingredients
      .map(({ normalizedName }) => normalizedName)
      .filter((name) => /\b(water|ice|cubes?)$/.test(name));
    expect(names.filter(isAlwaysAvailable)).toEqual(["crushed ice", "water"]);
    expect(names.filter((name) => !isAlwaysAvailable(name))).toEqual([
      "coconut water",
      "orange blossom water",
      "orange flower water",
      "rose water",
      "tomato water",
    ]);
  });

  it("never counts as missing in any recipe", () => {
    const missing = rankCocktails(cocktailCatalog, []).flatMap(
      ({ missingRequired, missingOptional }) => [...missingRequired, ...missingOptional],
    );
    expect(missing.filter(isAlwaysAvailable)).toEqual([]);
    expect(missing).toContain("club soda");
    expect(missing).toContain("coconut water");
  });

  it("is still listed in the recipe", async () => {
    open("/recipes/hot-toddy", null);
    const water = cocktails
      .find(({ id }) => id === "hot-toddy")!
      .ingredients.find(({ normalizedName }) => normalizedName === "water")!;
    expect(await screen.findByText(water.name)).toBeInTheDocument();
  });

  it("isn't offered when adding to a bar", async () => {
    const user = userEvent.setup();
    open("/bar", mockSession);
    await user.type(await screen.findByRole("combobox", { name: "Add an ingredient" }), "water");
    expect(screen.getByRole("option", { name: "Coconut water" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Water" })).not.toBeInTheDocument();
  });

  it("stays hidden in bars that already had it, without changing them", async () => {
    const { state } = open("/bar", mockSession);
    expect(await findBarItems()).toEqual(["Bourbon whiskey", "Honey syrup"]);
    expect(state.rows).toHaveLength(3);

    cleanup();
    updateGuestRecord(() => ({
      active: true,
      ingredients: rows.map(({ id, name, normalized_name }) => ({ id, name, normalized_name })),
    }));
    open("/bar", null);
    expect(await findBarItems()).toEqual(["Bourbon whiskey", "Honey syrup"]);
    expect(readGuestRecord().ingredients).toHaveLength(3);
  });

  it("doesn't stop a guest's bar from moving to an account", async () => {
    updateGuestRecord(() => ({
      active: true,
      ingredients: rows.map(({ id, name, normalized_name }) => ({ id, name, normalized_name })),
    }));
    const mock = createMockSupabase({ session: mockSession, rows: [] });
    setMockClient(mock.client);
    window.history.replaceState({}, "", "/bar");
    render(<App />);
    expect(await findBarItems()).toEqual(["Bourbon Whiskey", "Honey Syrup"]);
    expect(mock.state.rows).toHaveLength(2);
    expect(readGuestRecord().ingredients).toEqual([]);
  });
});
