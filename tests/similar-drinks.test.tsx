import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { recipes as indexedRecipes } from "virtual:recipe-index";
import App from "../src/App";
import { isAlwaysAvailable } from "../src/lib/alwaysAvailable";
import { updateGuestRecord } from "../src/lib/guestStorage";
import { findKind } from "../src/lib/ingredientKinds";
import { cocktails, getRecipeById } from "../src/lib/recipes";
import { createSimilarSearch } from "../src/lib/similarDrinks";
import { findSimilar, findSimilarForBar } from "../worker/findCocktails";
import { createMockSupabase, setMockClient } from "./helpers/mockSupabase";

vi.mock("../src/lib/supabase", async () => {
  const { mockSupabase } = await import("./helpers/mockSupabase");
  return {
    supabase: mockSupabase,
    isSupabaseConfigured: true,
    requireSupabase: () => mockSupabase,
  };
});

const findIds = createSimilarSearch(indexedRecipes);
const mainIngredients = (id: string) =>
  getRecipeById(id)!
    .ingredients.filter((item) => !item.optional && !isAlwaysAvailable(item.normalizedName))
    .map(({ normalizedName }) => normalizedName);

describe("what an ingredient does in a drink", () => {
  it.each([
    ["bourbon whiskey", "rye whiskey"],
    ["blended scotch whisky", "japanese whiskey"],
    ["campari", "aperol"],
    ["triple sec", "orange curaçao"],
    ["lemon juice", "lime juice"],
    ["champagne", "prosecco"],
    ["simple syrup", "honey syrup"],
    ["orgeat syrup", "amaro lazzaroni"],
  ])("takes %s and %s as one kind", (a, b) => {
    expect(findKind(a)).toBeDefined();
    expect(findKind(a)).toEqual(findKind(b));
  });

  it.each([
    ["gin", "bourbon whiskey"],
    ["mezcal", "tequila blanco"],
    ["scotch whiskey", "islay scotch whiskey"],
    ["sweet vermouth", "dry vermouth"],
  ])("takes %s and %s as different kinds with the same role", (a, b) => {
    expect(findKind(a)!.role).toBe(findKind(b)!.role);
    expect(findKind(a)!.kind).not.toBe(findKind(b)!.kind);
  });

  it("isn't misled by words inside a name", () => {
    expect(findKind("orange bitters")?.kind).toBe("bitters");
    expect(findKind("coffee liqueur")?.kind).toBe("coffee");
    expect(findKind("coconut rum")?.kind).toBe("rum");
    expect(findKind("cream sherry")?.kind).toBe("fortified wine");
    expect(findKind("sloe gin")?.kind).toBe("fruit liqueur");
    expect(findKind("non-alcoholic whiskey")).toBeUndefined();
  });

  it("knows every ingredient that is in ten recipes or more", () => {
    const counts = new Map<string, number>();
    for (const { id } of cocktails) {
      for (const name of new Set(mainIngredients(id))) counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    const unknown = [...counts].filter(([name, count]) => count >= 10 && !findKind(name));
    // It only thickens a drink, so it is like nothing else.
    expect(unknown.map(([name]) => name)).toEqual(["xanthan gum"]);
  });
});

describe("finding similar drinks", () => {
  it.each([
    ["negroni", ["boulevardier", "americano", "cardinale"]],
    ["mai-tai", ["indexotica-s-o-s-mai-tai"]],
    ["margarita", ["tommys-margarita", "sidecar"]],
    ["espresso-martini", ["black-russian"]],
  ])("finds well-known relatives of %s", (id, expected) => {
    const known = expected.filter((other) => getRecipeById(other));
    expect(known.length).toBeGreaterThan(0);
    expect(findIds(id)).toEqual(expect.arrayContaining(known));
  });

  it("lists other drinks only, and one for each set of ingredients", () => {
    for (const { id, name } of cocktails.filter((_, index) => index % 10 === 0)) {
      const ids = findIds(id);
      expect(ids.length).toBeLessThanOrEqual(20);
      expect(ids).not.toContain(id);
      expect(ids.map((other) => getRecipeById(other)!.name.toLowerCase())).not.toContain(name.toLowerCase());
      const sets = ids.map((other) => [...new Set(mainIngredients(other))].sort().join());
      expect(new Set(sets).size).toBe(sets.length);
    }
    expect(findIds("nothing")).toEqual([]);
  });

  it("has a few for nearly every drink", () => {
    const sample = cocktails.filter((_, index) => index % 10 === 0);
    const few = sample.filter(({ id }) => findIds(id).length < 6);
    expect(few.length).toBeLessThan(sample.length * 0.05);
  });

  it("compares by main ingredients, tasting notes, and amounts", () => {
    const drink = (id: string, names: string[], notes: string[], small: string[] = []) => ({
      id,
      name: id,
      notes,
      ingredients: names.map((normalizedName) => ({
        normalizedName,
        optional: false,
        ...(small.includes(normalizedName) && { small: true }),
      })),
    });
    const search = createSimilarSearch([
      drink("asked", ["gin", "campari", "sweet vermouth"], ["Bitter"]),
      drink("a dash more", ["gin", "campari", "sweet vermouth", "absinthe"], ["Bitter"], ["absinthe"]),
      drink("a measure more", ["gin", "campari", "sweet vermouth", "pastis"], ["Bitter"]),
      drink("and other notes", ["gin", "campari", "sweet vermouth", "sambuca"], ["Sweet"]),
      drink("nothing but the notes", ["club soda", "coffee"], ["Bitter"]),
    ]);
    expect(search("asked")).toEqual(["a dash more", "a measure more", "and other notes"]);
  });

  // The comparison keeps track of ingredients in the 32 bits of a number.
  it("has no recipe with more than 32 ingredients", () => {
    expect(Math.max(...cocktails.map(({ ingredients }) => ingredients.length))).toBeLessThanOrEqual(32);
  });
});

describe("similar drinks for agents", () => {
  it("gives the closest first when nobody said what they have", () => {
    const { similar_to, can_make, cocktails: found } = findSimilar("negroni", undefined, 20);
    expect(similar_to).toMatchObject({ id: "negroni", ingredients: ["gin", "campari", "sweet vermouth"] });
    expect(can_make).toBeUndefined();
    expect(found.map(({ id }) => id)).toEqual(findIds("negroni"));
    expect(found[0]).not.toHaveProperty("missing");
    expect(found[0]).toMatchObject({ ingredients: expect.any(Array), estimated_notes: expect.any(Array) });
  });

  it("puts those the person can make first, each part closest first", () => {
    const has = ["bourbon", "campari", "sweet vermouth", "soda water"];
    const result = findSimilar("negroni", has, 20);
    const ready = result.cocktails.filter((item) => "missing" in item && item.missing.length === 0);
    expect(result.can_make).toBe(ready.length);
    expect(ready.map(({ id }) => id)).toEqual(expect.arrayContaining(["boulevardier", "americano"]));
    expect(result.cocktails.slice(0, ready.length)).toEqual(ready);

    const order = findIds("negroni");
    const places = (items: { id: string }[]) => items.map(({ id }) => order.indexOf(id));
    const sorted = (numbers: number[]) => [...numbers].sort((a, b) => a - b);
    expect(places(ready)).toEqual(sorted(places(ready)));
    const rest = result.cocktails.slice(ready.length);
    expect(places(rest)).toEqual(sorted(places(rest)));
  });

  it("says how it read the list, and has people make syrup from sugar", () => {
    const result = findSimilar("margarita", ["tequila", "lime", "sugar", "triple sec", "motor oil"], 20);
    expect(result).toMatchObject({ not_recognized: ["motor oil"] });
    const withSyrup = result.cocktails.filter(
      (item) => "missing" in item && item.missing.length === 0 && item.ingredients.includes("simple syrup"),
    );
    expect(withSyrup.length).toBeGreaterThan(0);
    for (const item of withSyrup) {
      expect(item).toMatchObject({ make_first: [{ item: "simple syrup", from: "sugar" }] });
    }
  });

  it("uses a saved bar", () => {
    const saved = ["Bourbon Whiskey", "Campari", "Sweet Vermouth"].map((name) => ({
      name,
      normalized_name: name.toLowerCase(),
    }));
    expect(findSimilarForBar("negroni", saved).cocktails[0]).toMatchObject({
      id: "boulevardier",
      uses: ["Bourbon Whiskey", "Campari", "Sweet Vermouth"],
      missing: [],
    });
  });
});

describe("similar drinks on a recipe page", () => {
  function setup(path: string, bar: string[] = []) {
    updateGuestRecord(() => ({
      active: true,
      ingredients: bar.map((name) => ({ id: name, name, normalized_name: name.toLowerCase() })),
    }));
    setMockClient(createMockSupabase({ session: null }).client);
    window.history.replaceState({}, "", path);
    render(<App />);
    return userEvent.setup();
  }
  const findSection = async () => within(await screen.findByRole("region", { name: "Similar drinks" }));

  it("shows the three closest", async () => {
    setup("/recipes/negroni");
    const section = await findSection();
    const names = section.getAllByRole("heading", { level: 3 }).map(({ textContent }) => textContent);
    expect(names).toEqual(findIds("negroni").slice(0, 3).map((id) => getRecipeById(id)!.name));
  });

  it("puts those that are ready to make first", async () => {
    setup("/recipes/negroni", ["Bourbon Whiskey", "Campari", "Sweet Vermouth"]);
    const [first, second] = (await findSection()).getAllByRole("article");
    expect(within(first).getByRole("link", { name: "Boulevardier" })).toBeInTheDocument();
    expect(within(first).getByText("Ready to make")).toBeInTheDocument();
    expect(within(second).queryByText("Ready to make")).not.toBeInTheDocument();
  });

  it("goes from drink to drink, and back to the list in one step", async () => {
    const user = setup("/suggestions?q=boulevardier");
    await user.click(await screen.findByRole("link", { name: "Boulevardier" }));
    const panel = within(await screen.findByRole("dialog"));
    // The panel stays short.
    expect(panel.queryByRole("heading", { name: "Similar drinks" })).not.toBeInTheDocument();
    await user.click(panel.getByRole("link", { name: "Full recipe and credits" }));

    for (const name of ["Negroni", findIds("negroni").map((id) => getRecipeById(id)!.name)[0]]) {
      const link = (await findSection()).getByRole("link", { name });
      expect(link).not.toHaveAttribute("aria-haspopup");
      await user.click(link);
      await screen.findByRole("heading", { name, level: 1 });
    }

    await user.click(screen.getByRole("link", { name: "← Back to suggestions" }));
    await screen.findByRole("list", { name: "Cocktail suggestions" });
    await waitFor(() => expect(window.location.search).toBe("?q=boulevardier"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
