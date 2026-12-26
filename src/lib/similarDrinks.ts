import type { IndexedRecipe } from "../../worker/recipeIndex";
import { isAlwaysAvailable } from "./alwaysAvailable";
import { findKind, getRoleWeight } from "./ingredientKinds";
import type { RecipeMatch } from "./matching";
import { getDrinkId } from "./versions";

// How much two ingredients count as the same: the same one, two of one kind,
// and two with the same role.
const sameKind = 0.65;
const sameRole = 0.25;
const levels = [1, sameKind, sameRole];

// Ingredients say more than tasting notes: a drink has three notes at most,
// and thousands share them.
const ingredientShare = 0.8;
// By place, because the strongest note comes first.
const noteWeights = [1, 0.8, 0.6];
const smallAmount = 0.5;

// Below this, two drinks share too little to call them similar.
const leastSimilar = 0.3;
// The drinks someone can make go first, but only among the closest ones.
const closestCount = 20;

// How many a recipe page shows and an agent gets.
export const similarCount = 3;

interface Part {
  // Numbers, because comparing them is faster than comparing names.
  name: number;
  kind: number;
  role: number;
  weight: number;
}

interface Profile {
  id: string;
  drink: string;
  name: string;
  parts: Part[];
  total: number;
  notes: Map<string, number>;
  // The same for drinks with the same ingredients.
  key: string;
}

function createNumbers() {
  const numbers = new Map<string, number>();
  return (text: string) => {
    if (!numbers.has(text)) numbers.set(text, numbers.size);
    return numbers.get(text)!;
  };
}

function createProfiles(recipes: IndexedRecipe[]): Profile[] {
  const toNumber = createNumbers();
  const required = recipes.map(({ ingredients }) =>
    ingredients.filter((item) => !item.optional && !isAlwaysAvailable(item.normalizedName)),
  );
  const counts = new Map<string, number>();
  for (const items of required) {
    for (const name of new Set(items.map(({ normalizedName }) => normalizedName))) {
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }

  // Sharing Campari says more than sharing lime juice, so rare ingredients
  // count for up to about twice as much as the most common one.
  const ingredients = new Map(
    [...counts].map(([name, count]) => {
      const found = findKind(name);
      const rarity = Math.log(recipes.length / count) / Math.log(recipes.length);
      return [
        name,
        {
          name: toNumber(`name ${name}`),
          kind: toNumber(found ? `kind ${found.kind}` : `only ${name}`),
          role: toNumber(found ? `role ${found.role}` : `only ${name}`),
          weight: getRoleWeight(found?.role) * (0.55 + 0.9 * rarity),
        },
      ];
    }),
  );

  return recipes.map((recipe, index) => {
    const { id, name, notes = [], estimatedNotes = [] } = recipe;
    // A recipe can list one ingredient twice, such as two brands of rum.
    const parts = new Map<number, Part>();
    for (const { normalizedName, small } of required[index]) {
      const part = ingredients.get(normalizedName)!;
      const weight = small ? part.weight * smallAmount : part.weight;
      if (weight > (parts.get(part.name)?.weight ?? 0)) parts.set(part.name, { ...part, weight });
    }
    return {
      id,
      drink: getDrinkId(recipe),
      name,
      parts: [...parts.values()],
      total: [...parts.values()].reduce((sum, { weight }) => sum + weight, 0),
      notes: new Map([...notes, ...estimatedNotes].map((note, place) => [note, noteWeights[place] ?? 0.5])),
      key: [...parts.keys()].sort((a, b) => a - b).join(),
    };
  });
}

// From 0 to 1. Each ingredient is paired with at most one of the other drink,
// the best pairs first.
function compareIngredients(a: Profile, b: Profile): number {
  let common = 0;
  // One bit for each ingredient that has its pair.
  let pairedA = 0;
  let pairedB = 0;
  for (let level = 0; level < levels.length; level++) {
    for (let i = 0; i < a.parts.length; i++) {
      if (pairedA & (1 << i)) continue;
      const part = a.parts[i];
      let best = -1;
      for (let j = 0; j < b.parts.length; j++) {
        if (pairedB & (1 << j)) continue;
        const other = b.parts[j];
        const fits =
          level === 0
            ? part.name === other.name
            : level === 1
              ? part.kind === other.kind
              : part.role === other.role;
        if (fits && (best < 0 || other.weight > b.parts[best].weight)) best = j;
      }
      if (best < 0) continue;
      pairedA |= 1 << i;
      pairedB |= 1 << best;
      common += levels[level] * Math.min(part.weight, b.parts[best].weight);
    }
  }
  const all = a.total + b.total - common;
  return all > 0 ? common / all : 0;
}

function compareNotes(a: Profile, b: Profile): number {
  let common = 0;
  let all = 0;
  for (const [note, weight] of a.notes) {
    const other = b.notes.get(note) ?? 0;
    common += Math.min(weight, other);
    all += Math.max(weight, other);
  }
  for (const [note, weight] of b.notes) if (!a.notes.has(note)) all += weight;
  return all > 0 ? common / all : 0;
}

const compareText = (a: string, b: string) => (a === b ? 0 : a < b ? -1 : 1);

// Prepares the recipes once. After that, it takes a millisecond or two to find
// the ids of the closest drinks, closest first.
export function createSimilarSearch(recipes: IndexedRecipe[]): (id: string) => string[] {
  const profiles = createProfiles(recipes);
  const byId = new Map(profiles.map((profile) => [profile.id, profile]));

  return (id) => {
    const drink = byId.get(id);
    if (!drink) return [];
    const scored = profiles
      .flatMap((profile) => {
        // Two versions of one drink aren't similar drinks.
        if (profile.drink === drink.drink) return [];
        const fromIngredients = ingredientShare * compareIngredients(drink, profile);
        // Not even the same tasting notes would be enough.
        if (fromIngredients + 1 - ingredientShare < leastSimilar) return [];
        const score = fromIngredients + (1 - ingredientShare) * compareNotes(drink, profile);
        return score >= leastSimilar ? [{ profile, score }] : [];
      })
      .sort((a, b) => b.score - a.score || compareText(a.profile.name, b.profile.name));

    // Seven bartenders' Daiquiris have the same ingredients. One is enough, and so is
    // the closest version of each drink.
    const closest = new Map<string, string>();
    const drinks = new Set<string>();
    for (const { profile } of scored) {
      if (drinks.has(profile.drink) || closest.has(profile.key)) continue;
      drinks.add(profile.drink);
      closest.set(profile.key, profile.id);
      if (closest.size === closestCount) break;
    }
    return [...closest.values()];
  };
}

// Puts the drinks someone can make first. Both parts stay closest first.
export function orderSimilar<Match extends Pick<RecipeMatch<IndexedRecipe>, "ready" | "recipe">>(
  matches: Match[],
  ids: string[],
): Match[] {
  const place = new Map(ids.map((id, index) => [id, index]));
  return [...matches].sort(
    (a, b) =>
      Number(b.ready) - Number(a.ready) || place.get(a.recipe.id)! - place.get(b.recipe.id)!,
  );
}
