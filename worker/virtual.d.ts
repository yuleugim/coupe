declare module "virtual:saveable-items" {
  // Pairs of normalized name and display name.
  export const ingredients: [string, string][];
  // The same pairs for brands that were merged into another ingredient.
  export const formerIngredients: [string, string][];
  export const recipeIds: string[];
}

declare module "virtual:recipe-index" {
  import type { IndexedRecipe } from "./recipeIndex";

  export const recipes: IndexedRecipe[];
}
