import { describe, expect, it } from "vitest";
import catalogJson from "../src/data/cocktails.json";
import fixturesJson from "./cocktail-validation-fixtures.json";
import { rankCocktails } from "../src/lib/matching";
import type { CocktailCatalog } from "../src/lib/recipes";

interface FixtureCheck {
  recipe: string;
  ready: boolean;
  missingRequired?: string[];
  missingOptional?: string[];
}

interface FixtureCase {
  id: string;
  bar: string[];
  checks: FixtureCheck[];
  rankingRecipes?: string[];
  ranking: string[];
}

const catalog = catalogJson as CocktailCatalog;
const fixtures = fixturesJson as { cases: FixtureCase[] };

describe("deterministic cocktail matching", () => {
  it("counts a brand saved before it was merged as the ingredient, and the other way around", () => {
    const margarita = { ...catalog, recipes: catalog.recipes.filter(({ id }) => id === "margarita") };
    const others = margarita.recipes[0].ingredients
      .map(({ normalizedName }) => normalizedName)
      .filter((name) => name !== "triple sec");
    for (const orange of ["cointreau", "triple sec"]) {
      expect(rankCocktails(margarita, [...others, orange])[0].ready).toBe(true);
    }
    expect(rankCocktails(margarita, others)[0].missingRequired).toEqual(["triple sec"]);
  });

  for (const fixture of fixtures.cases) {
    it(fixture.id, () => {
      const rankingIds = fixture.rankingRecipes ?? fixture.checks.map((check) => check.recipe);
      const scopedCatalog: CocktailCatalog = {
        ...catalog,
        recipes: catalog.recipes.filter((recipe) => rankingIds.includes(recipe.id)),
      };
      const matches = rankCocktails(scopedCatalog, fixture.bar);

      expect(matches.map((match) => match.recipe.id)).toEqual(fixture.ranking);

      for (const expected of fixture.checks) {
        const actual = matches.find((match) => match.recipe.id === expected.recipe);
        expect(actual?.ready).toBe(expected.ready);
        if (expected.missingRequired) {
          expect(actual?.missingRequired).toEqual(expected.missingRequired);
        }
        if (expected.missingOptional) {
          expect(actual?.missingOptional).toEqual(expected.missingOptional);
        }
      }
    });
  }

  it("handles an empty bar and keeps optional ingredients separate", () => {
    const scopedCatalog: CocktailCatalog = {
      ...catalog,
      recipes: catalog.recipes.filter((recipe) => ["margarita", "negroni"].includes(recipe.id)),
    };
    const matches = rankCocktails(scopedCatalog, []);
    const margarita = matches.find((match) => match.recipe.id === "margarita");

    expect(margarita?.ready).toBe(false);
    expect(margarita?.missingRequired).toEqual(["tequila blanco", "triple sec", "lime juice"]);
    expect(margarita?.missingOptional).toEqual(["agave syrup"]);
  });

  it("counts an ingredient that a recipe lists twice only once", () => {
    const negroni = catalog.recipes.find((recipe) => recipe.id === "negroni")!;
    const [gin, ...others] = negroni.ingredients;
    const recipe = { ...negroni, ingredients: [gin, gin, ...others] };
    const [match] = rankCocktails({ ...catalog, recipes: [recipe] }, []);

    expect(match.missingRequired).toEqual(["gin", "campari", "sweet vermouth"]);
  });

  it("applies a substitute only to the recipe that lists it", () => {
    const readyWith = (bar: string[], id: string) =>
      rankCocktails(catalog, bar).find((match) => match.recipe.id === id)?.ready;
    const requiredFor = (id: string) =>
      catalog.recipes
        .find((recipe) => recipe.id === id)!
        .ingredients.filter((ingredient) => ingredient.required && !ingredient.optional)
        .map((ingredient) => ingredient.normalizedName);
    const withGinForTequila = (id: string) =>
      requiredFor(id).map((name) => (name === "tequila blanco" ? "gin" : name));

    expect(readyWith(withGinForTequila("old-salt"), "old-salt")).toBe(true);
    expect(readyWith(withGinForTequila("margarita"), "margarita")).toBe(false);
    expect(readyWith(requiredFor("margarita"), "margarita")).toBe(true);
  });

  it("puts recipes that use the bar before shorter ones that don't", () => {
    const matches = rankCocktails(catalog, ["tea"]);
    const usesTea = matches.map(({ recipe }) =>
      recipe.ingredients.some((ingredient) => ingredient.normalizedName === "tea"),
    );
    const teaCount = usesTea.filter(Boolean).length;

    expect(teaCount).toBeGreaterThan(0);
    expect(usesTea.lastIndexOf(true)).toBe(teaCount - 1);
    expect(matches.map((match) => match.usedCount)).toEqual(usesTea.map(Number));
    const missing = matches.map((match) => match.missingRequired.length);
    for (const group of [missing.slice(0, teaCount), missing.slice(teaCount)]) {
      expect(group).toEqual([...group].sort((a, b) => a - b));
    }
    // Shorter recipes without tea exist, so the number missing alone would put them first.
    expect(matches[teaCount].missingRequired.length).toBeLessThan(
      matches[0].missingRequired.length,
    );
  });

  it("puts ready cocktails first, then those missing the fewest ingredients", () => {
    const matches = rankCocktails(catalog, ["gin", "campari", "sweet vermouth"]);
    const place = (id: string) => matches.findIndex((match) => match.recipe.id === id);

    expect(matches[place("negroni")]).toMatchObject({ ready: true, usedCount: 3 });
    expect(matches[0].usedCount).toBe(3);
    // Ready with one of the three, so after the Negroni but before what isn't ready.
    expect(place("indexotica-campari-shakerato")).toBeGreaterThan(place("negroni"));
    const readyCount = matches.filter((match) => match.ready).length;
    expect(matches.slice(0, readyCount).every((match) => match.ready)).toBe(true);
    const others = matches.slice(readyCount).filter((match) => match.usedCount > 0);
    expect(matches.slice(readyCount, readyCount + others.length)).toEqual(others);
    const missing = others.map((match) => match.missingRequired.length);
    expect(missing[0]).toBe(1);
    expect(missing).toEqual([...missing].sort((a, b) => a - b));
    // Ties go to the cocktail that uses more of the bar.
    const usedWithOneMissing = others
      .filter((match) => match.missingRequired.length === 1)
      .map((match) => match.usedCount);
    expect(usedWithOneMissing).toEqual([...usedWithOneMissing].sort((a, b) => b - a));
    expect(new Set(usedWithOneMissing).size).toBeGreaterThan(1);
    expect(matches).toHaveLength(catalog.recipes.length);
  });

  it("does not need a garnish for a Negroni to be ready", () => {
    const negroni = rankCocktails(catalog, ["gin", "campari", "sweet vermouth"]).find(
      (match) => match.recipe.id === "negroni",
    );

    expect(negroni).toMatchObject({ ready: true, missingRequired: [] });
  });
});
