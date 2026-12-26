import { isAlwaysAvailable } from "./alwaysAvailable";
import { ingredientCatalog } from "./ingredients";
import { getAcceptedNames, toBarNames, type MatchableRecipe } from "./matching";
import { getDrinkId } from "./versions";

export interface NextIngredient {
  value: string;
  label: string;
  // The cocktails that would become ready to make, one version of each.
  recipeIds: ReadonlySet<string>;
}

// Every ingredient that would, on its own, make more cocktails ready, best
// first. Uses the same names as matching, so the number is what someone gets
// after adding it. An empty bar gets none: almost nothing has one ingredient.
export function findNextIngredients(
  catalog: { recipes: MatchableRecipe[] },
  barIngredients: string[],
): NextIngredient[] {
  const bar = toBarNames(barIngredients);
  if (bar.size === 0) return [];

  const missingByRecipe = catalog.recipes.map((recipe) => ({
    recipe,
    drink: getDrinkId(recipe),
    missing: recipe.ingredients
      .filter(({ normalizedName, optional }) => !optional && !isAlwaysAvailable(normalizedName))
      .map(getAcceptedNames)
      .filter((names) => !names.some((name) => bar.has(name))),
  }));
  // Another version of a drink they can make already is nothing new.
  const ready = new Set(missingByRecipe.flatMap(({ drink, missing }) => (missing.length === 0 ? [drink] : [])));

  // By drink, so that each counts once however many versions it has.
  const unlockedByName = new Map<string, Map<string, string>>();
  const missingByName = new Map<string, Set<string>>();
  for (const { recipe, drink, missing } of missingByRecipe) {
    if (ready.has(drink)) continue;
    for (const name of new Set(missing.flat())) {
      missingByName.set(name, (missingByName.get(name) ?? new Set()).add(drink));
      // One ingredient can fill several places, such as two kinds of rum.
      if (!missing.every((names) => names.includes(name))) continue;
      const unlocked = unlockedByName.get(name) ?? new Map<string, string>();
      // The drink's first recipe is the one to show, when it is among them.
      if (!unlocked.has(drink) || recipe.id === drink) unlocked.set(drink, recipe.id);
      unlockedByName.set(name, unlocked);
    }
  }

  return ingredientCatalog.ingredients
    .flatMap(({ name, normalizedName }) => {
      const unlocked = unlockedByName.get(normalizedName);
      if (!unlocked) return [];
      const recipeIds = new Set(unlocked.values());
      return [{ value: normalizedName, label: name, recipeIds }];
    })
    .sort(
      (a, b) =>
        b.recipeIds.size - a.recipeIds.size ||
        // Then the one that more of the other cocktails also need.
        missingByName.get(b.value)!.size - missingByName.get(a.value)!.size ||
        a.label.localeCompare(b.label),
    );
}
