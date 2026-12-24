import { describe, expect, it } from "vitest";
import { isAlwaysAvailable } from "../src/lib/alwaysAvailable";
import { cocktails, filterIngredientOptions, ingredientOptions } from "../src/lib/recipes";

describe("ingredient search", () => {
  it("offers each recipe ingredient except water and ice once, in alphabetical order", () => {
    const values = ingredientOptions.map((option) => option.value);
    const used = new Set(
      cocktails.flatMap((recipe) =>
        recipe.ingredients.map((ingredient) => ingredient.normalizedName),
      ).filter((name) => !isAlwaysAvailable(name)),
    );

    expect(new Set(values)).toEqual(used);
    expect(values).toHaveLength(used.size);
    const labels = ingredientOptions.map((option) => option.label);
    expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b)));
  });

  it("ranks matches that come only from a substitute last", () => {
    const results = filterIngredientOptions("gin");
    const isSubstituteOnly = results.map(
      (option) => !option.names.some((name) => name.includes("gin")),
    );

    expect(results[0].label).toBe("Gin");
    expect(results.map((option) => option.label)).toContain("Tequila Blanco");
    expect(isSubstituteOnly).toEqual([...isSubstituteOnly].sort());
  });
});
