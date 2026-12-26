import { isAlwaysAvailable } from "./alwaysAvailable";
import { ingredientCatalog, normalizeIngredientName } from "./ingredients";
import type { Cocktail, CocktailIngredient } from "./recipes";

// What matching reads from a recipe, so the endpoint can use a smaller list.
export type MatchableIngredient = Pick<
  CocktailIngredient,
  "normalizedName" | "optional" | "substitutes"
>;
export type MatchableRecipe = Pick<Cocktail, "id" | "name" | "version" | "versionOf" | "sameAs"> & {
  ingredients: MatchableIngredient[];
};

export interface RecipeMatch<Recipe extends MatchableRecipe = Cocktail> {
  recipe: Recipe;
  ready: boolean;
  // How many different things from the bar it uses, optional ones included.
  usedCount: number;
  missingRequired: string[];
  missingOptional: string[];
}

const canonicalNameByAlias = new Map(
  ingredientCatalog.ingredients.flatMap(({ normalizedName, aliases }) =>
    [normalizedName, ...aliases].map((name): [string, string] => [name, normalizedName]),
  ),
);

// Names outside the catalog are kept as they are.
export function toCanonicalName(value: string): string {
  const name = normalizeIngredientName(value);
  return canonicalNameByAlias.get(name) ?? name;
}

// Leaves out water and ice, which some bars still hold from before Coupe took
// them for granted.
export function toBarNames(barIngredients: string[]): Set<string> {
  return new Set(
    barIngredients.map(toCanonicalName).filter((name) => name && !isAlwaysAvailable(name)),
  );
}

// A substitute only applies to the recipe that lists it: gin can stand in for
// tequila in an Old Salt, but not in a Margarita.
export function getAcceptedNames({ normalizedName, substitutes = [] }: MatchableIngredient): string[] {
  return [normalizedName, ...substitutes.map(toCanonicalName)];
}

function findInBar(ingredient: MatchableIngredient, bar: ReadonlySet<string>): string | undefined {
  return getAcceptedNames(ingredient).find((name) => bar.has(name));
}

function evaluateRecipe<Recipe extends MatchableRecipe>(
  recipe: Recipe,
  bar: ReadonlySet<string>,
): RecipeMatch<Recipe> {
  const missingRequired: string[] = [];
  const missingOptional: string[] = [];
  const used = new Set<string>();

  for (const ingredient of recipe.ingredients) {
    // Neither missing nor something from the bar, so it doesn't change the order.
    if (isAlwaysAvailable(ingredient.normalizedName)) continue;
    const owned = findInBar(ingredient, bar);
    if (owned !== undefined) {
      used.add(owned);
      continue;
    }

    // A recipe can list one ingredient twice, such as two brands of rum.
    const missing = ingredient.optional ? missingOptional : missingRequired;
    if (!missing.includes(ingredient.normalizedName)) missing.push(ingredient.normalizedName);
  }

  return {
    recipe,
    ready: missingRequired.length === 0,
    usedCount: used.size,
    missingRequired,
    missingOptional,
  };
}

function compareText(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function rankCocktails<Recipe extends MatchableRecipe>(
  catalog: { recipes: Recipe[] },
  barIngredients: string[],
): RecipeMatch<Recipe>[] {
  const bar = toBarNames(barIngredients);

  return catalog.recipes
    .map((recipe) => evaluateRecipe(recipe, bar))
    .sort((a, b) => {
      if (a.ready !== b.ready) return a.ready ? -1 : 1;
      // Before the number missing, or a small bar gets short recipes that use nothing in it.
      const usesBar = a.usedCount > 0;
      if (usesBar !== b.usedCount > 0) return usesBar ? -1 : 1;
      if (a.missingRequired.length !== b.missingRequired.length) {
        return a.missingRequired.length - b.missingRequired.length;
      }
      if (a.usedCount !== b.usedCount) return b.usedCount - a.usedCount;
      const byName = compareText(a.recipe.name, b.recipe.name);
      if (byName !== 0) return byName;
      return compareText(a.recipe.id, b.recipe.id);
    });
}
