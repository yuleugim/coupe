import type { MatchableIngredient, MatchableRecipe } from "../src/lib/matching";
import type { Cocktail } from "../src/lib/recipes";

export interface IndexedIngredient extends MatchableIngredient {
  // Only for simple syrup, where it can give the strength.
  note?: string;
}

export interface IndexedRecipe extends MatchableRecipe {
  ingredients: IndexedIngredient[];
}

export function toIndexedRecipe({ id, name, ingredients }: Cocktail): IndexedRecipe {
  return {
    id,
    name,
    ingredients: ingredients.map(({ normalizedName, optional, substitutes, note }) => ({
      normalizedName,
      optional,
      ...(substitutes?.length && { substitutes }),
      ...(normalizedName === "simple syrup" && note && { note }),
    })),
  };
}
