import type { MatchableIngredient, MatchableRecipe } from "../src/lib/matching";
import { findKind } from "../src/lib/ingredientKinds.ts";
import type { Cocktail, CocktailIngredient } from "../src/lib/recipes";

export type IndexedRecipe = Omit<MatchableRecipe, "ingredients"> & {
  // small: only a dash or a bar spoon, which matters less when comparing drinks.
  // Not set for bitters, which always come in dashes.
  ingredients: (MatchableIngredient & { small?: boolean })[];
  // Tasting notes, strongest first. Each list is left out when it is empty.
  notes?: string[];
  estimatedNotes?: string[];
};

const smallUnits = /^(dash|drop|pinch|spray|rinse|peel)(es|s)?$/;
const spoonUnits = /^(tsp|teaspoon|barspoon)s?$/;

function isSmall({ normalizedName, amount, unit }: CocktailIngredient): boolean {
  if (unit === null || findKind(normalizedName)?.role === "bitters") return false;
  if (smallUnits.test(unit)) return true;
  if (amount === null) return false;
  return (
    (spoonUnits.test(unit) && amount < 2) ||
    (unit === "ml" && amount <= 7.5) ||
    (unit === "oz" && amount <= 0.25)
  );
}

export function toIndexedRecipe({ id, name, version, versionOf, sameAs, ingredients, tastingNotes }: Cocktail): IndexedRecipe {
  const notes = tastingNotes.filter((note) => !note.estimated).map((note) => note.name);
  const estimatedNotes = tastingNotes.filter((note) => note.estimated).map((note) => note.name);
  return {
    id,
    name,
    ...(version && { version }),
    ...(versionOf && { versionOf }),
    ...(sameAs && { sameAs }),
    ingredients: ingredients.map((ingredient) => ({
      normalizedName: ingredient.normalizedName,
      optional: ingredient.optional,
      ...(ingredient.substitutes?.length && { substitutes: ingredient.substitutes }),
      ...(isSmall(ingredient) && { small: true }),
    })),
    ...(notes.length && { notes }),
    ...(estimatedNotes.length && { estimatedNotes }),
  };
}
