import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { rankCocktails, type MatchableRecipe } from "../src/lib/matching";
import { recipePage } from "../src/lib/pages";
import { describeDifference } from "../src/lib/recipeDifference";
import { cocktails, getOtherVersions, getRecipeById } from "../src/lib/recipes";
import { onePerDrink } from "../src/lib/versions";
import { toAgentRecipe } from "../worker/agentRecipe";
import { createMockSupabase, makeBarRow, mockSession, setMockClient } from "./helpers/mockSupabase";

vi.mock("../src/lib/supabase", async () => {
  const { mockSupabase } = await import("./helpers/mockSupabase");
  return { supabase: mockSupabase, isSupabaseConfigured: true, requireSupabase: () => mockSupabase };
});

const make = (id: string, names: string[], extra: Partial<MatchableRecipe> = {}): MatchableRecipe => ({
  id,
  name: id,
  ingredients: names.map((normalizedName) => ({ normalizedName, optional: false })),
  ...extra,
});
const pick = (recipes: MatchableRecipe[], bar: string[]) =>
  onePerDrink(rankCocktails({ recipes }, bar)).map(({ recipe }) => recipe.id);

function setup(path: string, bar: string[] = []) {
  setMockClient(createMockSupabase({ session: mockSession, rows: bar.map((name) => makeBarRow({ id: name, name, normalized_name: name })) }).client);
  window.history.replaceState(null, "", path);
  render(<App />);
}

describe("one version for each drink", () => {
  const first = make("first", ["gin", "campari"]);
  const second = make("second", ["gin", "lime juice", "mint"], { versionOf: "first" });

  it("prefers what the bar can make, then what misses the least, then the first recipe", () => {
    expect(pick([second, first], [])).toEqual(["first"]);
    expect(pick([second, first], ["gin", "lime juice", "mint"])).toEqual(["second"]);
    expect(pick([second, first], ["gin", "lime juice"])).toEqual(["first"]);
    expect(pick([second, make("first", ["gin", "campari", "salt", "tea"])], ["gin", "mint"])).toEqual(["second"]);
  });

  it("never prefers a copy", () => {
    expect(pick([make("copy", ["gin"], { versionOf: "first", sameAs: "first" }), make("first", ["gin"])], ["gin"])).toEqual(["first"]);
  });
});

describe("what differs between versions", () => {
  const recipe = (...ingredients: [string, number][]) => ({
    ingredients: ingredients.map(([name, amount]) => ({
      name, normalizedName: name.toLowerCase(), amount, unit: "oz", optional: false,
    })),
  });

  it("names what is added, left out, or swapped", () => {
    const sour = recipe(["Gin", 2], ["Lemon juice", 1]);
    expect(describeDifference(sour, recipe(["Gin", 2], ["Lime juice", 1]))).toBe("Lime juice instead of lemon juice.");
    expect(describeDifference(sour, recipe(["Gin", 2], ["Lemon juice", 1], ["Campari", 1]))).toBe("Adds Campari.");
    expect(describeDifference(sour, recipe(["Gin", 2]))).toBe("Leaves out lemon juice.");
  });

  it("compares the amounts when the ingredients are the same", () => {
    expect(describeDifference(recipe(["Gin", 1], ["Campari", 1]), recipe(["Gin", 60], ["Campari", 20]))).toBe(
      "More gin, less Campari.",
    );
    // When the rest barely changes, the one amount that does is enough.
    const rest: [string, number][] = [["Lemon juice", 1], ["Cream", 1], ["Soda", 1], ["Milk", 1], ["Campari", 1]];
    expect(describeDifference(recipe(["Gin", 1], ...rest), recipe(["Gin", 0.8], ...rest))).toBe("Less gin.");
  });

  it("has something to say about every version in the catalog", () => {
    for (const recipe of cocktails) {
      for (const other of getOtherVersions(recipe)) {
        const difference = describeDifference(recipe, other);
        expect(difference, `${recipe.id} and ${other.id}`).toMatch(/^\p{Lu}.*\.$/u);
        expect(difference, `${recipe.id} and ${other.id}`).not.toContain("Nearly the same");
      }
    }
  });
});

describe("versions on the site", () => {
  it("shows one card, whose panel and page lead to the other versions", async () => {
    const user = userEvent.setup();
    setup("/suggestions?q=mai-tai");

    const link = await screen.findByRole("link", { name: "Mai-Tai" });
    expect(screen.getAllByRole("link", { name: "Mai-Tai" })).toHaveLength(1);
    const others = getOtherVersions(getRecipeById("mai-tai")!);
    expect(within(link.closest("article")!).getByText(/^IBA/)).toHaveTextContent(`IBA · ${others.length} other versions`);

    await user.click(link);
    const panel = await screen.findByRole("dialog");
    const versions = within(panel).getByRole("region", { name: "Other versions" });
    expect(within(versions).getAllByRole("link").map(({ textContent }) => textContent)).toEqual(
      others.map(({ version }) => version),
    );
    await user.click(within(versions).getByRole("link", { name: "Smuggler's Cove" }));
    expect(window.location.pathname).toBe("/suggestions");
    expect(within(screen.getByRole("dialog")).getByText("Smuggler's Cove", { selector: ".version-line strong" })).toBeInTheDocument();
  });

  it("goes from page to page, and says which are ready", async () => {
    const user = userEvent.setup();
    const smugglers = getRecipeById("mai-tai-smugglers-cove")!;
    setup("/recipes/mai-tai", smugglers.ingredients.map(({ normalizedName }) => normalizedName));

    const versions = await screen.findByRole("region", { name: "Other versions" });
    const link = within(versions).getByRole("link", { name: "Smuggler's Cove" });
    expect(await within(link.closest("li")!).findByText("Ready to make")).toBeInTheDocument();
    await user.click(link);
    expect(window.location.pathname).toBe("/recipes/mai-tai-smugglers-cove");
    expect(screen.getByRole("link", { name: "IBA" })).toHaveAttribute("href", "/recipes/mai-tai");
  });

  it("keeps the address of a copy, but shows and lists it nowhere", () => {
    const copy = getRecipeById("hurricane-2")!;
    expect(copy.sameAs).toBe("hurricane");
    expect(getOtherVersions(getRecipeById("hurricane")!).map(({ id }) => id)).not.toContain("hurricane-2");
    expect(getOtherVersions(copy).map(({ id }) => id)).not.toContain("hurricane");
    expect(recipePage(copy).listed).toBe(false);
  });

  it("gives every page of a drink its own title", () => {
    expect(recipePage(getRecipeById("mai-tai")!).title).toBe("Mai-Tai recipe | Coupe");
    expect(recipePage(getRecipeById("mai-tai-smugglers-cove")!).title).toContain("Mai-Tai, Smuggler's Cove");
  });
});

it("tells agents about the other versions", () => {
  const recipe = getRecipeById("jack-rose")!;
  expect(toAgentRecipe(recipe, [recipe, ...getOtherVersions(recipe)])).toMatchObject({
    version: "Tuxedo No. 2",
    other_versions: expect.arrayContaining([
      { id: "jack-rose-death-and-co", version: "Death & Co", difference: "Adds lime juice." },
    ]),
  });
  expect(JSON.parse(JSON.stringify(toAgentRecipe(getRecipeById("negroni")!)))).not.toHaveProperty("other_versions");
});
