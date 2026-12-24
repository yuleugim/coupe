import type { MatchableRecipe } from "../src/lib/matching";
import type { Cocktail } from "../src/lib/recipes";

export type IndexedRecipe = MatchableRecipe;

export function toIndexedRecipe({ id, name, ingredients }: Cocktail): IndexedRecipe {
  return {
    id,
    name,
    ingredients: ingredients.map(({ normalizedName, optional, substitutes }) => ({
      normalizedName,
      optional,
      ...(substitutes?.length && { substitutes }),
    })),
  };
}
