import type { MatchableRecipe, RecipeMatch } from "./matching";

type Version = Pick<MatchableRecipe, "id" | "name" | "version" | "versionOf" | "sameAs">;

// The same for every version of a drink.
export const getDrinkId = ({ id, versionOf }: Version) => versionOf ?? id;

// The drink's first recipe comes before its other versions, and those before copies.
const getPlace = ({ versionOf, sameAs }: Version) => (sameAs ? 2 : versionOf ? 1 : 0);

// The versions of every drink, its first recipe first, without copies.
export function groupVersions<Recipe extends Version>(recipes: Recipe[]): Map<string, Recipe[]> {
  const drinks = new Map<string, Recipe[]>();
  for (const recipe of recipes) {
    if (recipe.sameAs) continue;
    const drink = drinks.get(getDrinkId(recipe));
    if (drink) drink.push(recipe);
    else drinks.set(getDrinkId(recipe), [recipe]);
  }
  for (const versions of drinks.values()) {
    if (versions.length === 1) continue;
    versions.sort(
      (a, b) => getPlace(a) - getPlace(b) || (a.version ?? "").localeCompare(b.version ?? ""),
    );
  }
  return drinks;
}

// Keeps one recipe for each drink, in the place it has in the list.
export function pickVersions<Item>(
  items: Item[],
  getRecipe: (item: Item) => Version,
  isBetter: (item: Item, than: Item) => boolean = () => false,
): Item[] {
  const best = new Map<string, Item>();
  for (const item of items) {
    const drink = getDrinkId(getRecipe(item));
    const current = best.get(drink);
    if (
      current === undefined ||
      isBetter(item, current) ||
      (!isBetter(current, item) && getPlace(getRecipe(item)) < getPlace(getRecipe(current)))
    ) {
      best.set(drink, item);
    }
  }
  const chosen = new Set(best.values());
  return items.filter((item) => chosen.has(item));
}

function needsLess(a: RecipeMatch<MatchableRecipe>, b: RecipeMatch<MatchableRecipe>): boolean {
  // Without anything from the bar, a short recipe is no better than a long one.
  if (a.usedCount + b.usedCount === 0) return false;
  // Like the ranking, where a drink that uses something they have always comes first.
  if (a.usedCount === 0 || b.usedCount === 0) return a.usedCount > 0;
  if (a.ready !== b.ready) return a.ready;
  return a.missingRequired.length < b.missingRequired.length;
}

// One match for each drink: the version the bar can make, else the one that uses
// something from it and misses the least, else the drink's first recipe.
export const onePerDrink = <Match extends RecipeMatch<MatchableRecipe>>(matches: Match[]): Match[] =>
  pickVersions(matches, ({ recipe }) => recipe, needsLess);
