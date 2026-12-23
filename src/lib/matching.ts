import {
  ingredientCatalog,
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

const canonicalNameByAlias = new Map(
  ingredientCatalog.ingredients.flatMap(({ normalizedName, aliases }) =>
    [normalizedName, ...aliases].map((name): [string, string] => [name, normalizedName]),
  ),
);

// Names outside the catalog are kept as they are.
function toCanonicalName(value: string): string {
  const name = normalizeIngredientName(value);
  return canonicalNameByAlias.get(name) ?? name;
}

// A substitute only applies to the recipe that lists it: gin can stand in for
// tequila in an Old Salt, but not in a Margarita.
function isAvailable(ingredient: CocktailIngredient, bar: ReadonlySet<string>): boolean {
  return (
    bar.has(ingredient.normalizedName) ||
    (ingredient.substitutes ?? []).some((substitute) => bar.has(toCanonicalName(substitute)))
  );
}

function evaluateRecipe(recipe: Cocktail, bar: ReadonlySet<string>): RecipeMatch {
  const missingRequired: string[] = [];
  const missingOptional: string[] = [];

  for (const ingredient of recipe.ingredients) {
    if (isAvailable(ingredient, bar)) continue;

    // A recipe can list one ingredient twice, such as two brands of rum.
    const missing = ingredient.optional ? missingOptional : missingRequired;
    if (!missing.includes(ingredient.normalizedName)) missing.push(ingredient.normalizedName);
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
  const bar = new Set(barIngredients.map(toCanonicalName).filter(Boolean));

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
