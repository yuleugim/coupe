import { filterRecipes, readPicked } from "../../worker/searchFilters";
import { singularForms } from "../../worker/readIngredients";
import { toWord } from "../../worker/ingredientWords";
import { rankCocktails, toCanonicalName, type RecipeMatch } from "./matching";
import {
  cocktailCatalog,
  filterIngredientOptions,
  ingredientOptions,
  type IngredientOption,
} from "./recipes";

// What a cocktail must have and what it can't have: normalized ingredient
// names, and groups such as "any rum".
export interface IngredientFilters {
  mustInclude: string[];
  leaveOut: string[];
}

// Broad words to pick next to the exact ingredients, where a drink can call for
// one of many types. An agent's filter reads the same words the same way.
const groupWords = [
  "amaro",
  "bitters",
  "brandy",
  "citrus",
  "coffee",
  "dairy",
  "egg",
  "gin",
  "nut",
  "orange liqueur",
  "rum",
  "scotch",
  "sherry",
  "sparkling wine",
  "tequila",
  "vermouth",
  "vodka",
  "whiskey",
  "wine",
];
const groups = new Map(groupWords.map((word) => [`any ${word}`, word]));

const groupOptions: IngredientOption[] = [...groups].map(([value, word]) => ({
  value,
  label: `Any ${word}`,
  names: [value],
  searchTerms: [value],
}));

const knownValues = new Set([...groupOptions, ...ingredientOptions].map(({ value }) => value));

// Groups come first: someone who types "rum" mostly means every type.
export function findFilterOptions(query: string): IngredientOption[] {
  const words = singularForms(toWord(query));
  const found = groupOptions.filter(({ value }) =>
    words.some((word) => ` ${value}`.includes(` ${word}`)),
  );
  return [...found, ...filterIngredientOptions(query)];
}

// Leaves out names that Coupe doesn't know, and repeated ones.
export function parseIngredientFilter(values: string[]): string[] {
  return [...new Set(values.map(toCanonicalName))].filter((value) => knownValues.has(value));
}

export interface FilteredMatches {
  matches: RecipeMatch[];
  // What to do differently, by recipe, such as leaving out an optional egg white.
  hints: ReadonlyMap<string, string[]>;
}

// Filters before ranking, so that what is left out counts neither as missing
// nor as something from the bar.
export function rankWithFilters(
  barIngredients: string[],
  { mustInclude, leaveOut }: IngredientFilters,
): FilteredMatches {
  if (mustInclude.length + leaveOut.length === 0) {
    return { matches: rankCocktails(cocktailCatalog, barIngredients), hints: new Map() };
  }

  const read = (values: string[], leavingOut: boolean) =>
    values.map((value) => readPicked(value, groups.get(value), leavingOut));
  const filtered = filterRecipes(cocktailCatalog.recipes, {
    tastingNotes: [],
    mustInclude: read(mustInclude, false),
    leaveOut: read(leaveOut, true),
  });
  const originals = new Map(cocktailCatalog.recipes.map((recipe) => [recipe.id, recipe]));
  const ranked = rankCocktails({ recipes: filtered.map(({ recipe }) => recipe) }, barIngredients);
  return {
    matches: ranked.map((match) => ({ ...match, recipe: originals.get(match.recipe.id)! })),
    hints: new Map(filtered.map(({ recipe, notes }) => [recipe.id, notes])),
  };
}
