import { describe, expect, it } from "vitest";
import { rankCocktails } from "../src/lib/matching";
import { cocktailCatalog } from "../src/lib/recipes";
import { parseSort, searchMatches, sortMatches } from "../src/lib/suggestions";

const matches = rankCocktails(cocktailCatalog, ["gin", "campari", "sweet vermouth"]);
const search = (query: string) => searchMatches(matches, query).map(({ recipe }) => recipe);

describe("suggestion search and sorting", () => {
  it("finds cocktails by the start of a word in their name", () => {
    expect(search("margar").map((recipe) => recipe.id)).toContain("margarita");
  });

  it("does not return ginger drinks for gin", () => {
    const results = search("gin");
    expect(results.length).toBeGreaterThan(0);
    for (const recipe of results) {
      const text = [recipe.name, ...recipe.ingredients.map(({ name }) => name)].join(" ");
      expect(text).toMatch(/\bgins?\b/i);
    }
    const gingerOnly = search("ginger").filter(
      (recipe) =>
        !/\bgins?\b/i.test(recipe.name) &&
        !recipe.ingredients.some(({ name }) => /\bgins?\b/i.test(name)),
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
});
