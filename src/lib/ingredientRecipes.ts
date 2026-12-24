import ingredientRecipesJson from "../data/ingredient-recipes.json";
import type { CocktailIngredient } from "./recipes";
import { honeyToWater, sugarToWater } from "./syrupStrength";

// How to make an ingredient instead of buying it.
export interface IngredientRecipe {
  ingredient: string;
  // The recipe in one sentence. {strength} stands for the proportions.
  summary: string;
  // What the syrup in {strength} is made from.
  madeFrom?: string;
  // Has to be made with more sugar when a drink asks for a rich syrup.
  richer?: boolean;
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

// The recipe for one ingredient of a drink, in the strength the drink asks for.
export function getIngredientRecipe({
  normalizedName,
  note,
}: Pick<CocktailIngredient, "normalizedName" | "note">): IngredientRecipe | undefined {
  const recipe = recipeByIngredient.get(normalizedName);
  if (!recipe) return undefined;

  const { madeFrom, richer, summary, notes } = recipe;
  const strength = madeFrom === "honey" ? honeyToWater(note) : sugarToWater(note, madeFrom);
  const isRich = richer && sugarToWater(note).startsWith("2 parts");
  return {
    ...recipe,
    summary: summary.replace("{strength}", strength),
    notes: isRich ? ["This drink asks for a richer syrup, so use twice the sugar.", ...notes] : notes,
  };
}
