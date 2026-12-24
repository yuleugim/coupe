import ingredientRecipesJson from "../data/ingredient-recipes.json";
import type { CocktailIngredient } from "./recipes";

// How to make an ingredient instead of buying it.
export interface IngredientRecipe {
  ingredient: string;
  // The recipe in one sentence.
  summary: string;
  // Both are empty when the summary is the whole recipe.
  parts: string[];
  steps: string[];
  notes: string[];
  allergens?: string;
  credit: { name: string; url: string | null };
  video?: string;
}

const recipeByIngredient = new Map(
  (ingredientRecipesJson.recipes as IngredientRecipe[]).map((recipe) => [recipe.ingredient, recipe]),
);

export const getIngredientRecipe = ({ normalizedName }: Pick<CocktailIngredient, "normalizedName">) =>
  recipeByIngredient.get(normalizedName);
