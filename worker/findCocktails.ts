import { recipes } from "virtual:recipe-index";
import { rankCocktails, toCanonicalName } from "../src/lib/matching";
import { recipeUrl } from "./agentRecipe";
import { readIngredients, type OwnedIngredient } from "./readIngredients";
import type { IndexedIngredient, IndexedRecipe } from "./recipeIndex";
import { makeSimpleSyrup, type MakeFirst } from "./simpleSyrup";

export interface CocktailSearch {
  ingredients: string[];
  maxMissing: number;
  limit: number;
}

interface LooseMatch {
  ingredient: IndexedIngredient;
  name: string;
  owned: OwnedIngredient;
}

// Everything in the bar that can fill an ingredient's place in this recipe.
function findOwned(ingredient: IndexedIngredient, bar: ReadonlyMap<string, OwnedIngredient>) {
  return [ingredient.normalizedName, ...(ingredient.substitutes ?? []).map(toCanonicalName)]
    .filter((name) => ingredient.normalizedName !== "simple syrup" || name !== "sugar")
    .flatMap((name) => {
      const owned = bar.get(name);
      return owned ? [{ ingredient, name, owned }] : [];
    });
}

// Finds the ingredients that only a broad word covers. Sugar never counts as an
// exact match for simple syrup, even where the recipe allows it, so the person
// is always told to make the syrup.
function findLooseMatches(
  recipe: IndexedRecipe,
  bar: ReadonlyMap<string, OwnedIngredient>,
): LooseMatch[] {
  return recipe.ingredients.flatMap((ingredient) => {
    if (ingredient.optional) return [];
    const matches = findOwned(ingredient, bar);
    if (matches.length === 0 || matches.some(({ owned }) => owned.exact)) return [];
    return [matches[0]];
  });
}

const needsSyrup = ({ name }: LooseMatch) => name === "simple syrup";

function getMakeFirst(matches: LooseMatch[]): MakeFirst[] {
  const syrup = matches.find(needsSyrup);
  return syrup ? [makeSimpleSyrup({ note: syrup.ingredient.note ?? null })] : [];
}

// One note for each thing the person said, such as "Calls for light rum and
// dark rum; they said rum."
function getNotes(matches: LooseMatch[]): string[] {
  const namesBySaid = new Map<string, Set<string>>();
  for (const { name, owned } of matches.filter((match) => !needsSyrup(match))) {
    namesBySaid.set(owned.said, (namesBySaid.get(owned.said) ?? new Set()).add(name));
  }
  return [...namesBySaid].map(
    ([said, names]) => `Calls for ${[...names].join(" and ")}; they said ${said}.`,
  );
}

function searchBar(bar: ReadonlyMap<string, OwnedIngredient>, maxMissing: number, limit: number) {
  const matches = rankCocktails({ recipes }, [...bar.keys()]).filter(
    ({ missingRequired }) => missingRequired.length <= maxMissing,
  );
  const ready = matches.filter((match) => match.ready);

  return {
    can_make: ready.length,
    can_make_after_making_syrup: ready.filter(({ recipe }) =>
      findLooseMatches(recipe, bar).some(needsSyrup),
    ).length,
    nearly: matches.length - ready.length,
    cocktails: matches.slice(0, limit).map(({ recipe, missingRequired }) => {
      const looseMatches = findLooseMatches(recipe, bar);
      return {
        id: recipe.id,
        name: recipe.name,
        url: recipeUrl(recipe.id),
        missing: missingRequired,
        make_first: getMakeFirst(looseMatches),
        notes: getNotes(looseMatches),
      };
    }),
  };
}

export function findCocktails({ ingredients, maxMissing, limit }: CocktailSearch) {
  const { bar, ...reading } = readIngredients(ingredients);
  return { ...reading, ...searchBar(bar, maxMissing, limit) };
}

// Saved ingredients are exact, so they match as they do on the site. The one
// addition is that sugar can become simple syrup.
export function findCocktailsForBar(names: string[], maxMissing: number, limit: number) {
  const bar = new Map(names.map((name) => [name, { said: name, exact: true }]));
  if (bar.has("sugar") && !bar.has("simple syrup")) {
    bar.set("simple syrup", { said: "sugar", exact: false });
  }
  return searchBar(bar, maxMissing, limit);
}
