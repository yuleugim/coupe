import { describe, expect, it } from "vitest";
import { rankCocktails, type MatchableRecipe } from "../src/lib/matching";
import { findNextIngredients } from "../src/lib/nextIngredients";
import { cocktailCatalog, cocktails, ingredientOptions } from "../src/lib/recipes";

const mostUsed = (() => {
  const counts = new Map<string, number>();
  for (const { ingredients } of cocktails) {
    for (const { normalizedName, optional } of ingredients) {
      if (!optional) counts.set(normalizedName, (counts.get(normalizedName) ?? 0) + 1);
    }
  }
  return [...counts].sort((a, b) => b[1] - a[1]).map(([name]) => name);
})();

const readyIds = (bar: string[]) =>
  rankCocktails(cocktailCatalog, bar).filter(({ ready }) => ready).map(({ recipe }) => recipe.id);

const need = (name: string, substitutes?: string[], optional = false) => ({
  normalizedName: name,
  optional,
  substitutes,
});
const recipe = (id: string, ...ingredients: MatchableRecipe["ingredients"]): MatchableRecipe => ({
  id,
  name: id,
  ingredients,
});
const find = (recipes: MatchableRecipe[], bar: string[]) =>
  findNextIngredients({ recipes }, bar).map(({ value, recipeIds }) => [value, [...recipeIds]]);

describe("what to get next", () => {
  it.each([
    ["one ingredient", ["gin"]],
    ["a brand saved before it was merged", ["cointreau", "tequila blanco"]],
    ["a small bar", ["gin", "campari", "sweet vermouth"]],
    ["a medium bar", mostUsed.slice(0, 20)],
    ["a large bar", mostUsed.slice(0, 150)],
  ])("promises exactly what becomes ready after adding it, for %s", (_name, bar) => {
    const before = new Set(readyIds(bar));
    const next = findNextIngredients(cocktailCatalog, bar);
    expect(next.length).toBeGreaterThan(0);
    for (const { value, recipeIds } of next.slice(0, 12)) {
      const gained = readyIds([...bar, value]).filter((id) => !before.has(id));
      expect([...recipeIds].sort()).toEqual(gained.sort());
    }
  });

  it("doesn't miss an ingredient that would do better", () => {
    const bar = mostUsed.slice(0, 20);
    const before = readyIds(bar).length;
    const best = findNextIngredients(cocktailCatalog, bar)[0].recipeIds.size;
    for (const name of mostUsed.slice(20, 100)) {
      expect(readyIds([...bar, name]).length - before).toBeLessThanOrEqual(best);
    }
  });

  it("counts substitutes, and one ingredient that fills two places", () => {
    expect(find([recipe("a", need("gin"), need("campari", ["aperol"]))], ["gin"])).toEqual([
      ["aperol", ["a"]],
      ["campari", ["a"]],
    ]);
    expect(
      find([recipe("b", need("gin"), need("light rum", ["dark rum"]), need("dark rum"))], ["gin"]),
    ).toEqual([["dark rum", ["b"]]]);
  });

  it("leaves out cocktails that are ready, need two more, or only lack something optional", () => {
    const recipes = [
      recipe("ready", need("gin")),
      recipe("two", need("gin"), need("campari"), need("aperol")),
      recipe("optional", need("gin"), need("mint", undefined, true)),
    ];
    expect(find(recipes, ["gin"])).toEqual([]);
  });

  it("puts the ingredient that more other cocktails need first when two are equal", () => {
    const recipes = [
      recipe("a", need("gin"), need("aperol")),
      recipe("b", need("gin"), need("campari")),
      recipe("c", need("campari"), need("cola")),
    ];
    expect(find(recipes, ["gin"]).map(([value]) => value)).toEqual(["campari", "aperol"]);
  });

  it("takes water and ice for granted instead of suggesting them", () => {
    expect(find([recipe("a", need("gin"), need("water"))], ["gin"])).toEqual([]);
    expect(
      find([recipe("b", need("gin"), need("campari"), need("crushed ice"))], ["gin", "water"]),
    ).toEqual([["campari", ["b"]]]);
    expect(findNextIngredients(cocktailCatalog, ["water"])).toEqual([]);
  });

  it("suggests nothing for an empty bar or a complete one", () => {
    const names = ingredientOptions.map(({ value }) => value);
    expect(findNextIngredients(cocktailCatalog, [])).toEqual([]);
    expect(findNextIngredients(cocktailCatalog, names)).toEqual([]);
  });
});
