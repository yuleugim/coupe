import { ingredientCatalog } from "./ingredients";
import { getAcceptedNames, toBarNames, type MatchableRecipe } from "./matching";

export interface NextIngredient {
  value: string;
  label: string;
  // The cocktails that would become ready to make.
  recipeIds: ReadonlySet<string>;
}

// Everyone has these, so nobody needs to be told to get them.
export const neverSuggested: ReadonlySet<string> = new Set(["water", "crushed ice"]);

// Every ingredient that would, on its own, make more cocktails ready, best
// first. Uses the same names as matching, so the number is what someone gets
// after adding it. An empty bar gets none: almost nothing has one ingredient.
export function findNextIngredients(
  catalog: { recipes: MatchableRecipe[] },
  barIngredients: string[],
): NextIngredient[] {
  const bar = toBarNames(barIngredients);
  if (bar.size === 0) return [];

  const recipeIdsByName = new Map<string, Set<string>>();
  const timesMissing = new Map<string, number>();

  for (const recipe of catalog.recipes) {
    const missing = recipe.ingredients
      .filter(({ optional }) => !optional)
      .map(getAcceptedNames)
      .filter((names) => !names.some((name) => bar.has(name)));
    if (missing.length === 0) continue;

    for (const name of new Set(missing.flat())) {
      timesMissing.set(name, (timesMissing.get(name) ?? 0) + 1);
      // One ingredient can fill several places, such as two kinds of rum.
      if (!missing.every((names) => names.includes(name))) continue;
      const recipeIds = recipeIdsByName.get(name) ?? new Set();
      recipeIdsByName.set(name, recipeIds.add(recipe.id));
    }
  }

  return ingredientCatalog.ingredients
    .flatMap(({ name, normalizedName }) => {
      const recipeIds = recipeIdsByName.get(normalizedName);
      if (!recipeIds || neverSuggested.has(normalizedName)) return [];
      return [{ value: normalizedName, label: name, recipeIds }];
    })
    .sort(
      (a, b) =>
        b.recipeIds.size - a.recipeIds.size ||
        // Then the one that more of the other cocktails also need.
        timesMissing.get(b.value)! - timesMissing.get(a.value)! ||
        a.label.localeCompare(b.label),
    );
}
