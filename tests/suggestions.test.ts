import { describe, expect, it } from "vitest";
import { rankCocktails } from "../src/lib/matching";
import { noMarks } from "../src/lib/recipeMarks";
import { cocktailCatalog } from "../src/lib/recipes";
import {
  filterMatches,
  noFilters,
  pageSize,
  parseSort,
  parseView,
  searchMatches,
  sortMatches,
  toSearchString,
  type SuggestionView,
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
      ["negroni", { ...noMarks, tried: true, favorite: true }],
      ["margarita", { ...noMarks, favorite: true }],
      ["americano", { ...noMarks, tried: true }],
    ]);
    const filter = (favoritesOnly: boolean, untriedOnly: boolean) =>
      filterMatches(matches, marks, { ...noFilters, favoritesOnly, untriedOnly }).map(({ recipe }) => recipe.id);

    expect(filter(true, false)).toEqual(["negroni", "margarita"]);
    expect(filter(true, true)).toEqual(["margarita"]);
    const untried = filter(false, true);
    expect(untried).toHaveLength(matches.length - 2);
    expect(untried).not.toContain("negroni");
    expect(untried).not.toContain("americano");
    expect(filter(false, false)).toHaveLength(matches.length);
  });

  it("filters by ready to make", () => {
    const ready = filterMatches(matches, new Map(), { ...noFilters, readyOnly: true });
    expect(ready.map(({ recipe }) => recipe.id)).toContain("negroni");
    expect(ready).toEqual(matches.filter((match) => match.ready));
    expect(ready.length).toBeLessThan(matches.length);
  });

  it("filters to cocktails with every picked note, from the source or estimated", () => {
    const filter = (...notes: string[]) => filterMatches(matches, new Map(), { ...noFilters, notes });
    const smoky = filter("Smoky");
    const estimated = smoky.map(
      ({ recipe }) => recipe.tastingNotes.find(({ name }) => name === "Smoky")!.estimated,
    );
    expect(new Set(estimated)).toEqual(new Set([true, false]));

    const both = filter("Smoky", "Fruity");
    expect(both.length).toBeGreaterThan(0);
    expect(both).toEqual(smoky.filter((match) => filter("Fruity").includes(match)));
    expect(both.length).toBeLessThan(smoky.length);
  });

  it("reads notes from the URL in any order or case, and leaves out unknown ones", () => {
    expect(parseView("?note=smoky&note=FRUITY&note=smoky&note=oops").notes).toEqual([
      "Fruity",
      "Smoky",
    ]);
  });

  it("reads back the view it writes to the URL", () => {
    const view = {
      query: "gin & lime",
      sort: "name-desc",
      readyOnly: true,
      favoritesOnly: true,
      untriedOnly: true,
      notes: ["Bitter", "Smoky"],
      mustInclude: ["any rum", "lime juice"],
      leaveOut: ["crème de cacao (dark)"],
      shown: 120,
    } satisfies SuggestionView;

    expect(parseView(toSearchString(view))).toEqual(view);
    expect(toSearchString(parseView(""))).toBe("");
    expect(parseView("?shown=-5").shown).toBe(pageSize);
  });
});
