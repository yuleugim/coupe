import type { RecipeMatch } from "./matching";
import { isWellKnown } from "./pages";
import type { RecipeMarksById } from "./recipeMarks";

// How often to pick a cocktail that isn't marked as tried, while there are both.
const untriedShare = 0.75;

// What was picked since the app opened, oldest first, so nothing comes back early.
const pickedBefore = new Set<string>();

// The cocktails to pick from: those that are ready to make. When none is, those
// that miss the least, or well-known ones when the bar has nothing for any.
export function getPickPool(matches: RecipeMatch[]): RecipeMatch[] {
  const ready = matches.filter((match) => match.ready);
  if (ready.length > 0) return ready;

  const usingBar = matches.filter(({ usedCount }) => usedCount > 0);
  if (usingBar.length > 0) {
    const fewest = Math.min(...usingBar.map(({ missingRequired }) => missingRequired.length));
    // One more than the fewest, or there would often be a single cocktail.
    return usingBar.filter(({ missingRequired }) => missingRequired.length <= fewest + 1);
  }

  const wellKnown = matches.filter(({ recipe }) => isWellKnown(recipe));
  return wellKnown.length > 0 ? wellKnown : matches;
}

export function pickDrink(
  matches: RecipeMatch[],
  marks: RecipeMarksById,
  before: Set<string> = pickedBefore,
  random: () => number = Math.random,
): RecipeMatch | undefined {
  const pool = getPickPool(matches);
  let left = pool.filter(({ recipe }) => !before.has(recipe.id));
  if (left.length === 0) {
    // Every one had its turn, so start over, but not with the one just picked.
    const last = [...before].at(-1);
    for (const { recipe } of pool) before.delete(recipe.id);
    left = pool.length > 1 ? pool.filter(({ recipe }) => recipe.id !== last) : pool;
  }

  const untried = left.filter(({ recipe }) => !marks.get(recipe.id)?.tried);
  const tried = left.filter(({ recipe }) => marks.get(recipe.id)?.tried);
  const pickUntried = tried.length === 0 || (untried.length > 0 && random() < untriedShare);
  const group = pickUntried ? untried : tried;
  const match = group[Math.floor(random() * group.length)];
  if (match) before.add(match.recipe.id);
  return match;
}
