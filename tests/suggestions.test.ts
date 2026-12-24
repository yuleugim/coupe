import { describe, expect, it } from "vitest";
import { rankCocktails } from "../src/lib/matching";
import { cocktailCatalog } from "../src/lib/recipes";
import {
  filterMatches,
  pageSize,
  parseSort,
  parseView,
  searchMatches,
  sortMatches,
  toSearchString,
} from "../src/lib/suggestions";

const matches = rankCocktails(cocktailCatalog, ["gin", "campari", "sweet vermouth"]);
const search = (query: string) => searchMatches(matches, query).map(({ recipe }) => recipe);

describe("suggestion search and sorting", () => {
  it("finds cocktails by the start of a word in their name", () => {
    expect(search("margar").map((recipe) => recipe.id)).toContain("margarita");
  });

  it("does not return ginger drinks for gin", () => {
    const results = search("gin");
    expect(results.length).toBeGreaterThan(0);
    const searchedText = (recipe: (typeof results)[number]) =>
      [recipe.name, ...recipe.ingredients.flatMap(({ name, aliases }) => [name, ...aliases])].join(" ");
    for (const recipe of results) expect(searchedText(recipe)).toMatch(/\bgins?\b/i);
    const gingerOnly = search("ginger").filter(
      (recipe) => !/\bgins?\b/i.test(searchedText(recipe)),
    );
    expect(gingerOnly.length).toBeGreaterThan(0);
    for (const recipe of gingerOnly) expect(results).not.toContain(recipe);
  });

  it("requires every word and keeps the ranked order", () => {
    const results = search("gin lime");
    const all = matches.map(({ recipe }) => recipe);
    expect(results.length).toBeLessThan(search("gin").length);
    expect(results).toEqual(all.filter((recipe) => results.includes(recipe)));
  });

  it("ignores case, accents, and punctuation", () => {
    expect(search("CREME de cacao")).toEqual(search("crème de cacao"));
    expect(search("creme de cacao").length).toBeGreaterThan(0);
    expect(search("st germain")).toEqual(search("St-Germain"));
  });

  it("returns everything for a blank search", () => {
    expect(searchMatches(matches, "  ")).toBe(matches);
  });

  it("sorts by name without changing the ranked list", () => {
    const names = (sorted: typeof matches) => sorted.map(({ recipe }) => recipe.name);
    const ascending = names(sortMatches(matches, "name"));

    expect(ascending).toEqual([...ascending].sort((a, b) => a.localeCompare(b)));
    expect(names(sortMatches(matches, "name-desc"))[0]).toBe(ascending.at(-1));
    expect(sortMatches(matches, "match")).toBe(matches);
    expect(matches[0].ready).toBe(true);
  });

  it("falls back to best match for an unknown sort", () => {
    expect(parseSort("oops")).toBe("match");
    expect(parseSort(null)).toBe("match");
  });

  it("filters by favorite, by not tried, and by both together", () => {
    const marks = new Map([
      ["negroni", { tried: true, favorite: true }],
      ["margarita", { tried: false, favorite: true }],
      ["americano", { tried: true, favorite: false }],
    ]);
    const filter = (favoritesOnly: boolean, untriedOnly: boolean) =>
      filterMatches(matches, marks, { favoritesOnly, untriedOnly }).map(({ recipe }) => recipe.id);

    expect(filter(true, false)).toEqual(["negroni", "margarita"]);
    expect(filter(true, true)).toEqual(["margarita"]);
    const untried = filter(false, true);
    expect(untried).toHaveLength(matches.length - 2);
    expect(untried).not.toContain("negroni");
    expect(untried).not.toContain("americano");
    expect(filter(false, false)).toHaveLength(matches.length);
  });

  it("reads back the view it writes to the URL", () => {
    const view = {
      query: "gin & lime",
      sort: "name-desc",
      favoritesOnly: true,
      untriedOnly: true,
      nextIngredient: "rye whiskey",
      shown: 120,
    } as const;

    expect(parseView(toSearchString(view))).toEqual(view);
    expect(toSearchString(parseView(""))).toBe("");
    expect(parseView("?shown=-5").shown).toBe(pageSize);
  });
});
