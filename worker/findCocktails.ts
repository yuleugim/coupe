import { recipes } from "virtual:recipe-index";
import {
  rankCocktails,
  toCanonicalName,
  type MatchableIngredient,
  type RecipeMatch,
} from "../src/lib/matching";
import { createSimilarSearch, orderSimilar, similarCount } from "../src/lib/similarDrinks";
import { onePerDrink, pickVersions } from "../src/lib/versions";
import { recipeUrl } from "./agentRecipe";
import { readIngredients, type OwnedIngredient } from "./readIngredients";
import type { IndexedRecipe } from "./recipeIndex";
import {
  describeFilters,
  filterRecipes,
  rankByTaste,
  type SearchFilters,
} from "./searchFilters";
import { makeSimpleSyrup, type MakeFirst } from "./simpleSyrup";

export interface CocktailSearch {
  ingredients: string[];
  maxMissing: number;
  limit: number;
  filters?: SearchFilters;
}

interface SavedName {
  name: string;
  normalized_name: string;
}

interface LooseMatch {
  name: string;
  owned: OwnedIngredient;
}

// Everything in the bar that can fill an ingredient's place in this recipe.
function findOwned(ingredient: MatchableIngredient, bar: ReadonlyMap<string, OwnedIngredient>) {
  return [ingredient.normalizedName, ...(ingredient.substitutes ?? []).map(toCanonicalName)]
    .filter((name) => ingredient.normalizedName !== "simple syrup" || name !== "sugar")
    .flatMap((name) => {
      const owned = bar.get(name);
      return owned ? [{ name, owned }] : [];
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

// What the drink uses of what the person has, optional ingredients included, in
// the words they used for it.
function getUses(recipe: IndexedRecipe, bar: ReadonlyMap<string, OwnedIngredient>): string[] {
  const said = recipe.ingredients.flatMap((ingredient) => {
    const matches = findOwned(ingredient, bar);
    const match = matches.find(({ owned }) => owned.exact) ?? matches[0];
    return match ? [match.owned.said] : [];
  });
  return [...new Set(said)];
}

const needsSyrup = ({ name }: LooseMatch) => name === "simple syrup";

function getMakeFirst(matches: LooseMatch[]): MakeFirst[] {
  return matches.some(needsSyrup) ? [makeSimpleSyrup] : [];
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

// An estimated note is Coupe's guess from the ingredients.
const describeTaste = ({ notes = [], estimatedNotes = [] }: IndexedRecipe) => ({
  tasting_notes: notes,
  estimated_notes: estimatedNotes,
});

// A cocktail as a search with a bar lists it.
function describeMatch(
  { recipe, missingRequired }: RecipeMatch<IndexedRecipe>,
  bar: ReadonlyMap<string, OwnedIngredient>,
  moreNotes: string[] = [],
) {
  const looseMatches = findLooseMatches(recipe, bar);
  return {
    id: recipe.id,
    name: recipe.name,
    version: recipe.version,
    url: recipeUrl(recipe.id),
    uses: getUses(recipe, bar),
    missing: missingRequired,
    make_first: getMakeFirst(looseMatches),
    notes: [...getNotes(looseMatches), ...moreNotes],
  };
}

const listIngredients = (recipe: IndexedRecipe) => [
  ...new Set(recipe.ingredients.map(({ normalizedName }) => normalizedName)),
];

function searchBar(
  bar: ReadonlyMap<string, OwnedIngredient>,
  maxMissing: number,
  limit: number,
  filters?: SearchFilters,
) {
  const filtered = filters && filterRecipes(recipes, filters);
  const filterNotes = new Map(filtered?.map(({ recipe, notes }) => [recipe.id, notes]));
  const searched = filtered?.map(({ recipe }) => recipe) ?? recipes;
  const matches = onePerDrink(rankCocktails({ recipes: searched }, [...bar.keys()])).filter(
    ({ missingRequired }) => missingRequired.length <= maxMissing,
  );
  const ready = matches.filter((match) => match.ready);

  return {
    ...(filters && { filters: describeFilters(filters) }),
    can_make: ready.length,
    can_make_after_making_syrup: ready.filter(({ recipe }) =>
      findLooseMatches(recipe, bar).some(needsSyrup),
    ).length,
    nearly: matches.length - ready.length,
    cocktails: matches.slice(0, limit).map((match) => ({
      ...describeMatch(match, bar, filterNotes.get(match.recipe.id)),
      ...(filters && describeTaste(match.recipe)),
    })),
  };
}

export function findCocktails({ ingredients, maxMissing, limit, filters }: CocktailSearch) {
  const { bar, ...reading } = readIngredients(ingredients);
  return { ...reading, ...searchBar(bar, maxMissing, limit, filters) };
}

// For someone who says what they feel like, but not what they have.
export function findCocktailsByTaste(filters: SearchFilters, limit: number) {
  const found = pickVersions(
    rankByTaste(filterRecipes(recipes, filters), filters.tastingNotes),
    ({ recipe }) => recipe,
  );
  return {
    filters: describeFilters(filters),
    found: found.length,
    cocktails: found.slice(0, limit).map(({ recipe, notes }) => ({
      id: recipe.id,
      name: recipe.name,
      version: recipe.version,
      url: recipeUrl(recipe.id),
      ingredients: listIngredients(recipe),
      notes,
      ...describeTaste(recipe),
    })),
  };
}

// Saved ingredients are exact, so they match as they do on the site. The one
// addition is that sugar can become simple syrup.
function readSavedBar(saved: SavedName[]): Map<string, OwnedIngredient> {
  const bar = new Map(
    saved.map(({ name, normalized_name }) => [
      // A bar can hold a brand that has since been merged.
      toCanonicalName(normalized_name),
      { said: name, exact: true },
    ]),
  );
  if (bar.has("sugar") && !bar.has("simple syrup")) {
    bar.set("simple syrup", { said: bar.get("sugar")!.said, exact: false });
  }
  return bar;
}

export function findCocktailsForBar(
  saved: SavedName[],
  maxMissing: number,
  limit: number,
  filters?: SearchFilters,
) {
  return searchBar(readSavedBar(saved), maxMissing, limit, filters);
}

// Prepared when the Worker starts, so that a request only has to compare.
const recipesById = new Map(recipes.map((recipe) => [recipe.id, recipe]));
const findSimilarIds = createSimilarSearch(recipes);

const describeDrink = (recipe: IndexedRecipe) => ({
  ingredients: listIngredients(recipe),
  ...describeTaste(recipe),
});

function searchSimilar(id: string, bar: ReadonlyMap<string, OwnedIngredient> | null, limit: number) {
  const drink = recipesById.get(id)!;
  const ids = findSimilarIds(id);
  const matches = rankCocktails(
    { recipes: ids.map((similarId) => recipesById.get(similarId)!) },
    [...(bar?.keys() ?? [])],
  );
  return {
    similar_to: { id, name: drink.name, version: drink.version, url: recipeUrl(id), ...describeDrink(drink) },
    can_make: bar ? matches.filter(({ ready }) => ready).length : undefined,
    cocktails: orderSimilar(matches, ids)
      .slice(0, limit)
      .map((match) => ({
        ...(bar
          ? describeMatch(match, bar)
          : {
              id: match.recipe.id,
              name: match.recipe.name,
              version: match.recipe.version,
              url: recipeUrl(match.recipe.id),
            }),
        ...describeDrink(match.recipe),
      })),
  };
}

export function findSimilar(id: string, ingredients?: string[], limit = similarCount) {
  if (!ingredients) return searchSimilar(id, null, limit);
  const { bar, ...reading } = readIngredients(ingredients);
  return { ...reading, ...searchSimilar(id, bar, limit) };
}

export function findSimilarForBar(id: string, saved: SavedName[], limit = similarCount) {
  return searchSimilar(id, readSavedBar(saved), limit);
}
