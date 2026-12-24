import type { RecipeMatch } from "./matching";
import { noMarks, type RecipeMarksById } from "./recipeMarks";
import type { Cocktail } from "./recipes";

export const sortOptions = [
  { value: "match", label: "Best match" },
  { value: "name", label: "Name (A–Z)" },
  { value: "name-desc", label: "Name (Z–A)" },
] as const;

export type SuggestionSort = (typeof sortOptions)[number]["value"];

export function parseSort(value: string | null): SuggestionSort {
  return sortOptions.find((option) => option.value === value)?.value ?? "match";
}

// Drawing thousands of cards at once makes the page slow, so show some at a time.
export const pageSize = 60;

export interface SuggestionView {
  query: string;
  sort: SuggestionSort;
  favoritesOnly: boolean;
  untriedOnly: boolean;
  // Shows what this ingredient, which isn't in the bar, would make possible.
  nextIngredient: string | null;
  // How many cocktails are drawn, so going back finds the same list.
  shown: number;
}

export function parseView(search: string): SuggestionView {
  const params = new URLSearchParams(search);
  const shown = Number(params.get("shown"));
  return {
    query: params.get("q") ?? "",
    sort: parseSort(params.get("sort")),
    favoritesOnly: params.get("favorites") === "1",
    untriedOnly: params.get("untried") === "1",
    nextIngredient: params.get("next") || null,
    shown: Number.isInteger(shown) && shown > pageSize ? shown : pageSize,
  };
}

export function toSearchString(view: SuggestionView): string {
  const params = new URLSearchParams();
  const query = view.query.trim();
  if (query) params.set("q", query);
  if (view.sort !== "match") params.set("sort", view.sort);
  if (view.favoritesOnly) params.set("favorites", "1");
  if (view.untriedOnly) params.set("untried", "1");
  if (view.nextIngredient) params.set("next", view.nextIngredient);
  if (view.shown > pageSize) params.set("shown", String(view.shown));
  const search = params.toString();
  return search ? `?${search}` : "";
}

// Ignores case, accents, and punctuation, so "creme" finds "Crème" and
// "st germain" finds "St-Germain".
function toWords(text: string): string[] {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’]/g, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

interface SearchWords {
  name: string[];
  ingredients: string[];
}

const wordsByRecipe = new WeakMap<Cocktail, SearchWords>();

function getSearchWords(recipe: Cocktail): SearchWords {
  let words = wordsByRecipe.get(recipe);
  if (!words) {
    words = {
      name: toWords(recipe.name),
      ingredients: recipe.ingredients.flatMap(({ name, aliases }) =>
        [name, ...aliases].flatMap(toWords),
      ),
    };
    wordsByRecipe.set(recipe, words);
  }
  return words;
}

function isWholeWord(word: string, term: string): boolean {
  return word === term || word === `${term}s`;
}

// Every search word must match the cocktail's name or one of its ingredients.
// A word matches from its start, so results appear while typing. Once it is a
// complete ingredient word, it only matches that word: "gin" leaves out ginger.
export function searchMatches(matches: RecipeMatch[], query: string): RecipeMatch[] {
  const terms = toWords(query);
  if (terms.length === 0) return matches;

  const entries = matches.map((match) => ({ match, words: getSearchWords(match.recipe) }));
  return terms
    .reduce((remaining, term) => {
      const isIngredientWord = entries.some(({ words }) =>
        words.ingredients.some((word) => isWholeWord(word, term)),
      );
      return remaining.filter(({ words }) =>
        [...words.name, ...words.ingredients].some((word) =>
          isIngredientWord ? isWholeWord(word, term) : word.startsWith(term),
        ),
      );
    }, entries)
    .map(({ match }) => match);
}

// With both filters on, a recipe has to pass both.
export function filterMatches(
  matches: RecipeMatch[],
  marks: RecipeMarksById,
  { favoritesOnly, untriedOnly }: Pick<SuggestionView, "favoritesOnly" | "untriedOnly">,
): RecipeMatch[] {
  if (!favoritesOnly && !untriedOnly) return matches;
  return matches.filter(({ recipe }) => {
    const { tried, favorite } = marks.get(recipe.id) ?? noMarks;
    return (!favoritesOnly || favorite) && (!untriedOnly || !tried);
  });
}

// Expects matches in rankCocktails order, which is the "match" order.
export function sortMatches(matches: RecipeMatch[], sort: SuggestionSort): RecipeMatch[] {
  if (sort === "match") return matches;
  const direction = sort === "name" ? 1 : -1;
  return [...matches].sort((a, b) => direction * a.recipe.name.localeCompare(b.recipe.name));
}
