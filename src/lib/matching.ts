import {
  normalizeIngredientName,
  type Cocktail,
  type CocktailCatalog,
  type CocktailIngredient,
} from "./recipes";

export interface RecipeMatch {
  recipe: Cocktail;
  ready: boolean;
  missingRequired: string[];
  missingOptional: string[];
}

function ingredientNames(ingredient: CocktailIngredient): string[] {
  return [
    ingredient.name,
    ingredient.normalizedName,
    ...ingredient.aliases,
    ...(ingredient.substitutes ?? []),
  ].map(normalizeIngredientName);
}

function makeBarSet(
  catalog: CocktailCatalog,
  barIngredients: string[],
): Set<string> {
  const aliasToCanonical = new Map<string, Set<string>>();

  for (const recipe of catalog.recipes) {
    for (const ingredient of recipe.ingredients) {
      for (const name of ingredientNames(ingredient)) {
        const canonicalNames = aliasToCanonical.get(name) ?? new Set<string>();
        canonicalNames.add(ingredient.normalizedName);
        aliasToCanonical.set(name, canonicalNames);
      }
    }
  }

  const bar = new Set<string>();
  for (const ingredient of barIngredients) {
    const name = normalizeIngredientName(ingredient);
    if (!name) continue;

    const canonicalNames = aliasToCanonical.get(name);
    if (canonicalNames) {
      for (const canonicalName of canonicalNames) bar.add(canonicalName);
    } else {
      bar.add(name);
    }
  }

  return bar;
}

function evaluateRecipe(recipe: Cocktail, bar: ReadonlySet<string>): RecipeMatch {
  const missingRequired: string[] = [];
  const missingOptional: string[] = [];

  for (const ingredient of recipe.ingredients) {
    if (bar.has(ingredient.normalizedName)) continue;

    if (ingredient.required && !ingredient.optional) {
      missingRequired.push(ingredient.normalizedName);
    }
    if (ingredient.optional) {
      missingOptional.push(ingredient.normalizedName);
    }
  }

  return {
    recipe,
    ready: missingRequired.length === 0,
    missingRequired,
    missingOptional,
  };
}

function compareText(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function rankCocktails(
  catalog: CocktailCatalog,
  barIngredients: string[],
): RecipeMatch[] {
  const bar = makeBarSet(catalog, barIngredients);

  return catalog.recipes
    .map((recipe) => evaluateRecipe(recipe, bar))
    .sort((a, b) => {
      if (a.ready !== b.ready) return a.ready ? -1 : 1;
      if (a.missingRequired.length !== b.missingRequired.length) {
        return a.missingRequired.length - b.missingRequired.length;
      }
      const byName = compareText(a.recipe.name, b.recipe.name);
      if (byName !== 0) return byName;
      return compareText(a.recipe.id, b.recipe.id);
    });
}
