import { isAlwaysAvailable } from "../src/lib/alwaysAvailable";
import { ingredientCatalog } from "../src/lib/ingredients";
import { getAcceptedNames } from "../src/lib/matching";
import { filterWords, madeWith, otherThings, toWord } from "./ingredientWords";
import { findNames, lookUp, singularForms } from "./readIngredients";
import type { IndexedRecipe } from "./recipeIndex";

// As the tools take them from an agent.
export interface FilterRequest {
  tasting_notes?: string[];
  must_include?: string[];
  leave_out?: string[];
}

interface FilterWord {
  said: string;
  names: Set<string>;
}

export interface SearchFilters {
  tastingNotes: string[];
  mustInclude: FilterWord[];
  leaveOut: FilterWord[];
}

export interface FilteredRecipe {
  recipe: IndexedRecipe;
  // What to do differently, such as leaving out an optional egg white.
  notes: string[];
}

// With spaces around them, so that "gin" isn't found in "ginger".
const wordsByName = ingredientCatalog.ingredients
  .filter(({ normalizedName }) => !isAlwaysAvailable(normalizedName))
  .map(({ normalizedName }): [string, string] => [normalizedName, ` ${toWord(normalizedName)} `]);

// Dashes of these don't make a drink one "with orange", and a non-alcoholic rum
// isn't what someone who wants rum means. When left out, both count.
const onlyWhenLeftOut = / (bitters|tincture|extract|non alcoholic|sloe) /;

function findNamesWith(word: string, leavingOut: boolean): string[] {
  const others = lookUp(otherThings, word) ?? [];
  const isSpecific = onlyWhenLeftOut.test(` ${word} `);
  return wordsByName
    .filter(
      ([name, words]) =>
        words.includes(` ${word} `) &&
        !others.includes(name) &&
        (leavingOut || isSpecific || !onlyWhenLeftOut.test(words)),
    )
    .map(([name]) => name);
}

// Reads "lemon or lime" as either one, if Coupe knows both.
function readChoice(said: string, leavingOut: boolean): Set<string> {
  const choices = said.split(/\s+or\s+/i).map((word) => readWord(word, leavingOut));
  if (choices.some((names) => names.size === 0)) return new Set();
  return new Set(choices.flatMap((names) => [...names]));
}

const withWhatIsMadeWith = (names: string[]) =>
  new Set([...names, ...names.flatMap((name) => lookUp(madeWith, name) ?? [])]);

// For the site, where people pick an exact ingredient, or a group by its word.
export function readPicked(
  name: string,
  groupWord: string | undefined,
  leavingOut: boolean,
): FilterWord {
  if (groupWord) return { said: name, names: readWord(groupWord, leavingOut) };
  return { said: name, names: leavingOut ? withWhatIsMadeWith([name]) : new Set([name]) };
}

// Every ingredient that a word covers, or an empty set for a word Coupe doesn't know.
function readWord(said: string, leavingOut: boolean): Set<string> {
  const forms = singularForms(toWord(said)).filter(Boolean);
  if (forms.some(isAlwaysAvailable)) return new Set();
  for (const form of forms) {
    const names = [
      ...(findNames([form]) ?? []),
      ...(lookUp(filterWords, form) ?? []),
      ...findNamesWith(form, leavingOut),
    ];
    if (names.length > 0) return leavingOut ? withWhatIsMadeWith(names) : new Set(names);
  }
  return new Set();
}

// Returns undefined when nothing is asked for, and a message when a word can't
// be used. Ignoring that word would give drinks with something the person
// doesn't want, so the agent has to search again.
export function readFilters({
  tasting_notes: tastingNotes = [],
  must_include: mustInclude = [],
  leave_out: leaveOut = [],
}: FilterRequest): SearchFilters | string | undefined {
  if (tastingNotes.length + mustInclude.length + leaveOut.length === 0) return undefined;
  const read = (words: string[], leavingOut: boolean) =>
    words.map((said) => ({ said, names: readChoice(said, leavingOut) }));
  const filters = {
    tastingNotes: [...new Set(tastingNotes)],
    mustInclude: read(mustInclude, false),
    leaveOut: read(leaveOut, true),
  };

  const unknown = [...filters.mustInclude, ...filters.leaveOut]
    .filter(({ names }) => names.size === 0)
    .map(({ said }) => `"${said}"`);
  if (unknown.length === 0) return filters;
  return `Nothing was searched, because must_include or leave_out has words that Coupe can't filter by: ${unknown.join(", ")}. They take ingredients other than water and ice. Try a more common name. If you search without the word instead, tell the person, and check the recipes yourself.`;
}

// Enough to see how a word was read. "Syrup" covers more than a hundred.
const maxCountedAs = 20;

export function describeFilters({ tastingNotes, mustInclude, leaveOut }: SearchFilters) {
  const describe = (words: FilterWord[]) =>
    words.map(({ said, names }) => ({
      said,
      counted_as: [...names].slice(0, maxCountedAs),
      and_more: names.size > maxCountedAs ? names.size - maxCountedAs : undefined,
    }));
  return {
    tasting_notes: tastingNotes,
    must_include: describe(mustInclude),
    leave_out: describe(leaveOut),
  };
}

// The recipe without what is left out, or null if it can't be made that way.
function leaveOutOf(recipe: IndexedRecipe, leftOut: ReadonlySet<string>): FilteredRecipe | null {
  const notes: string[] = [];
  const ingredients: IndexedRecipe["ingredients"] = [];
  for (const ingredient of recipe.ingredients) {
    const { normalizedName: name, optional } = ingredient;
    const accepted = getAcceptedNames(ingredient);
    const allowed = accepted.filter((option) => !leftOut.has(option));
    if (allowed.length === accepted.length) {
      ingredients.push(ingredient);
    } else if (allowed.length > 0) {
      const [normalizedName, ...substitutes] = allowed;
      ingredients.push({ normalizedName, optional, substitutes });
      if (normalizedName !== name) notes.push(`Use ${allowed.join(" or ")} instead of ${name}.`);
    } else if (optional) {
      notes.push(`The ${name} is optional: leave it out.`);
    } else {
      return null;
    }
  }
  return { recipe: { ...recipe, ingredients }, notes };
}

export function filterRecipes(
  recipes: IndexedRecipe[],
  { tastingNotes, mustInclude, leaveOut }: SearchFilters,
): FilteredRecipe[] {
  const leftOut = new Set(leaveOut.flatMap(({ names }) => [...names]));
  return recipes.flatMap((recipe) => {
    const { notes = [], estimatedNotes = [] } = recipe;
    if (!tastingNotes.every((note) => notes.includes(note) || estimatedNotes.includes(note))) {
      return [];
    }
    const filtered = leaveOutOf(recipe, leftOut);
    if (!filtered) return [];

    for (const { names } of mustInclude) {
      const found = filtered.recipe.ingredients.filter((item) => names.has(item.normalizedName));
      if (found.length === 0) return [];
      if (found.every(({ optional }) => optional)) {
        filtered.notes.push(`The ${found[0].normalizedName} is optional in this recipe.`);
      }
    }
    return [filtered];
  });
}

// For a search without a bar. Cocktails whose source gives the notes come
// first, then those with the strongest ones, then those with the fewest
// ingredients.
export function rankByTaste(found: FilteredRecipe[], tastingNotes: string[]): FilteredRecipe[] {
  const rank = ({ recipe: { notes = [], estimatedNotes = [] } }: FilteredRecipe) => ({
    estimated: tastingNotes.filter((note) => !notes.includes(note)).length,
    position: tastingNotes.reduce(
      (sum, note) => sum + [...notes, ...estimatedNotes].indexOf(note),
      0,
    ),
  });
  return found
    .map((item) => ({ item, ...rank(item) }))
    .sort(
      (a, b) =>
        a.estimated - b.estimated ||
        a.position - b.position ||
        a.item.recipe.ingredients.length - b.item.recipe.ingredients.length ||
        (a.item.recipe.name < b.item.recipe.name ? -1 : 1),
    )
    .map(({ item }) => item);
}
