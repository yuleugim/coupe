import { siteAddress } from "../src/lib/pages.ts";
import { describeDifference } from "../src/lib/recipeDifference.ts";
import type { Cocktail, CocktailIngredient } from "../src/lib/recipes";
import { videoForSteps } from "../src/lib/videoForSteps.ts";
import { makeSimpleSyrup } from "./simpleSyrup.ts";

export function recipeUrl(id: string): string {
  return `${siteAddress}/recipes/${id}`;
}

// Leaves out what the source doesn't give, so agents don't repeat
// "Not specified" as if it were part of the recipe.
const given = (value: string | undefined) =>
  value && value !== "Not specified" ? value : undefined;

function toAgentIngredient(ingredient: CocktailIngredient) {
  const { name, variant, amount, unit, optional, garnish, note, substitutes } = ingredient;
  return {
    name,
    recipe_specifies: variant,
    amount: amount ?? undefined,
    unit: unit ?? undefined,
    optional: optional || undefined,
    garnish: garnish || undefined,
    note: note ?? undefined,
    substitutes: substitutes?.length ? substitutes : undefined,
  };
}

// The full recipe as agents receive it, with every version of the drink to compare it to.
// JSON leaves out undefined values.
export function toAgentRecipe(recipe: Cocktail, versions: Cocktail[] = []) {
  const others = versions.filter(({ id }) => id !== recipe.id && id !== recipe.sameAs);
  const usesSyrup = recipe.ingredients.some(({ normalizedName }) => normalizedName === "simple syrup");
  return {
    id: recipe.id,
    name: recipe.name,
    version: recipe.version,
    url: recipeUrl(recipe.id),
    description: recipe.description,
    // The tool doesn't know what the person has, so this is a condition.
    if_they_only_have_sugar: usesSyrup ? { make_first: makeSimpleSyrup } : undefined,
    ingredients: recipe.ingredients.map(toAgentIngredient),
    method: given(recipe.method),
    steps: recipe.steps.length ? recipe.steps : undefined,
    steps_in_video: videoForSteps(recipe),
    glass: given(recipe.glass),
    served_on: given(recipe.servedOn),
    servings: recipe.servings,
    garnish: given(recipe.garnish),
    created_by: recipe.attributions,
    published_in: recipe.references,
    source: recipe.source,
    other_versions: others.length
      ? others.map((other) => ({
          id: other.id,
          version: other.version,
          difference: describeDifference(recipe, other),
        }))
      : undefined,
  };
}
