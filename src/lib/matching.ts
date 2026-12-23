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

type AliasMap = Map<string, Set<string>>;

function ingredientNames(ingredient: CocktailIngredient): string[] {
  return [
    ingredient.name,
    ingredient.normalizedName,
    ...ingredient.aliases,
  ].map(normalizeIngredientName);
}

function makeAliasMap(catalog: CocktailCatalog): AliasMap {
  const aliasToCanonical: AliasMap = new Map();

  for (const recipe of catalog.recipes) {
    for (const ingredient of recipe.ingredients) {
      for (const name of ingredientNames(ingredient)) {
        const canonicalNames = aliasToCanonical.get(name) ?? new Set<string>();
        canonicalNames.add(ingredient.normalizedName);
        aliasToCanonical.set(name, canonicalNames);
      }
    }
  }

  return aliasToCanonical;
}

function makeBarSet(
  aliasToCanonical: AliasMap,
  barIngredients: string[],
): Set<string> {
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

// A substitute only applies to the recipe that lists it: gin can stand in for
// tequila in an Old Salt, but not in a Margarita.
function isAvailable(
  ingredient: CocktailIngredient,
  bar: ReadonlySet<string>,
  aliasToCanonical: AliasMap,
): boolean {
  if (bar.has(ingredient.normalizedName)) return true;

  return (ingredient.substitutes ?? []).some((substitute) => {
    const name = normalizeIngredientName(substitute);
    const canonicalNames = aliasToCanonical.get(name) ?? [name];
    return [...canonicalNames].some((canonicalName) => bar.has(canonicalName));
  });
}

function evaluateRecipe(
  recipe: Cocktail,
  bar: ReadonlySet<string>,
  aliasToCanonical: AliasMap,
): RecipeMatch {
  const missingRequired: string[] = [];
  const missingOptional: string[] = [];

  for (const ingredient of recipe.ingredients) {
    if (isAvailable(ingredient, bar, aliasToCanonical)) continue;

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
  const aliasToCanonical = makeAliasMap(catalog);
  const bar = makeBarSet(aliasToCanonical, barIngredients);

  return catalog.recipes
    .map((recipe) => evaluateRecipe(recipe, bar, aliasToCanonical))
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
