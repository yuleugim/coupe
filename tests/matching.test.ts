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

  it("does not need a garnish for a Negroni to be ready", () => {
    const negroni = rankCocktails(catalog, ["gin", "campari", "sweet vermouth"]).find(
      (match) => match.recipe.id === "negroni",
    );

    expect(negroni).toMatchObject({ ready: true, missingRequired: [] });
  });
});
