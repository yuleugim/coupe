import ingredientsJson from "../data/ingredients.json";

// Kept apart from recipes.ts so the Worker can use it without loading several
// MB of recipes.
export interface CanonicalIngredient {
  name: string;
  normalizedName: string;
  aliases: string[];
  // Substitutes merged from every recipe. For search only: whether one is
  // acceptable depends on the recipe, so matching must not use these.
  substituteSearchTerms: string[];
  // Brands it replaced. Bars saved before that still hold them.
  formerNames?: string[];
}

export interface IngredientCatalog {
  version: number;
  ingredients: CanonicalIngredient[];
}

export const ingredientCatalog = ingredientsJson as IngredientCatalog;

export function normalizeIngredientName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}
