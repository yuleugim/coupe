import { recipes } from "virtual:recipe-index";
import { pickVersions } from "../src/lib/versions";
import { recipeUrl } from "./agentRecipe";
import type { IndexedRecipe } from "./recipeIndex";

const maxListed = 8;
// No name in the catalog has more words. It also limits how long a search can take.
const maxWords = 12;
const smallWords = new Set(["a", "an", "and", "of", "the"]);

interface NamedRecipe {
  recipe: IndexedRecipe;
  words: string[];
}

export type NameSearch =
  | { kind: "found"; id: string; misspelled: boolean }
  | { kind: "several" | "similar"; total: number; recipes: IndexedRecipe[] }
  | { kind: "none" };

// Ignores capitals, accents, punctuation, small words, and the ways to write "No. 2".
export function toNameWords(name: string): string[] {
  const words = name
    .replace(/№|#/g, " no ")
    .replace(/&/g, " and ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’‘`]/g, "")
    .toLowerCase()
    // Keeps initials such as "D.W.B." together.
    .replace(/(?<=\b\p{L})\.(?=\p{L}\b)/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\b(no|nr|number) (?=\d)/g, "")
    .replace(/\bwhisky\b/g, "whiskey")
    .trim()
    .split(" ")
    .filter(Boolean);
  const important = words.filter((word) => !smallWords.has(word));
  return important.length > 0 ? important : words;
}

// Without spaces, "Mai Tai", "Mai-Tai", and "maitai" are the same.
const toKey = (words: readonly string[]) => words.join("");
const toAnyOrder = (words: readonly string[]) => [...words].sort().join(" ");

function add<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const values = map.get(key);
  if (values) values.push(value);
  else map.set(key, [value]);
}

// Prepared once when the Worker starts, so that a request only has to search.
const byKey = new Map<string, NamedRecipe[]>();
// "Mai Tai, Smuggler's Cove" and "Smuggler's Cove Mai Tai", for that version only.
const byVersion = new Map<string, NamedRecipe[]>();
const byAnyOrder = new Map<string, NamedRecipe[]>();
const byWord = new Map<string, NamedRecipe[]>();
const byFirstLetter = new Map<string, string[]>();
for (const recipe of recipes) {
  const words = toNameWords(recipe.name);
  const named = { recipe, words };
  if (recipe.version && !recipe.sameAs) {
    add(byVersion, toAnyOrder([...words, ...toNameWords(recipe.version)]), named);
  }
  add(byKey, toKey(words), named);
  add(byAnyOrder, toAnyOrder(words), named);
  for (const word of new Set(words)) add(byWord, word, named);
}
for (const word of byWord.keys()) add(byFirstLetter, word[0], word);

// Counts letters that are wrong, missing, extra, or swapped with the next one.
// Stops with Infinity when there are more than allowed.
export function countMistakes(a: string, b: string, allowed: number): number {
  if (Math.abs(a.length - b.length) > allowed) return Infinity;
  let beforeLast: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      let count = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        count = Math.min(count, beforeLast[j - 2] + 1);
      }
      row.push(count);
      best = Math.min(best, count);
    }
    if (best > allowed) return Infinity;
    beforeLast = last;
    last = row;
  }
  return last[b.length] <= allowed ? last[b.length] : Infinity;
}

// In a short word, one other letter usually makes another word. "French 95" is not a
// misspelled "French 75" either.
const allowedMistakes = (word: string) =>
  word.length < 5 || /\d/.test(word) ? 0 : word.length < 9 ? 1 : 2;

// People rarely get the first letter wrong, and "Ramble" is not a misspelled "Bramble".
// Two mistakes have to include a missing or extra letter, because "Godmother" is not a
// misspelled "Godfather".
function isMisspelled(word: string, meant: string): boolean {
  const allowed = allowedMistakes(word.length > meant.length ? word : meant);
  if (word[0] !== meant[0]) return false;
  const mistakes = countMistakes(word, meant, allowed);
  return mistakes < 2 || (mistakes === 2 && word.length !== meant.length);
}

// The names with the fewest different letters.
function findClosest(words: readonly string[]): NamedRecipe[] {
  const key = toKey(words);
  let allowed = key.length < 5 ? 0 : key.length < 9 ? 1 : 2;
  let closest: NamedRecipe[] = [];
  if (allowed === 0) return closest;
  for (const [other, named] of byKey) {
    const mistakes = countMistakes(key, other, allowed);
    if (mistakes === Infinity) continue;
    if (mistakes < allowed) closest = [];
    allowed = mistakes;
    closest.push(...named);
  }
  return closest;
}

// Rare words say more about which drink is meant than "sour" or "punch".
const almostTheWord = 0.98;
const getWeight = (count: number) => Math.log((recipes.length + 1) / (count + 1));

// Names that share words with the request, best first. fits is 1 when a name has them all, and
// a little less when a word is spelled differently.
function findByWords(words: readonly string[]) {
  const scores = new Map<NamedRecipe, number>();
  let total = 0;
  for (const word of words) {
    const matches = new Map<NamedRecipe, number>();
    for (const named of byWord.get(word) ?? []) matches.set(named, 1);
    const isKnown = matches.size > 0;
    for (const other of byFirstLetter.get(word[0]) ?? []) {
      // "Cosmo" also stands for "Cosmopolitan".
      const isStart = word.length >= 4 && other.startsWith(word);
      if (!isStart && (isKnown || !isMisspelled(word, other))) continue;
      for (const named of byWord.get(other)!) {
        if (!matches.has(named)) matches.set(named, almostTheWord);
      }
    }
    const weight = getWeight(matches.size);
    total += weight;
    for (const [named, match] of matches) {
      scores.set(named, (scores.get(named) ?? 0) + weight * match);
    }
  }
  return [...scores]
    .map(([named, score]) => ({ named, fits: score / total }))
    .sort(
      (a, b) =>
        b.fits - a.fits ||
        a.named.words.length - b.named.words.length ||
        a.named.recipe.name.localeCompare(b.named.recipe.name),
    );
}

// A drink's first recipe stands for all its versions.
const pickDrinks = (named: NamedRecipe[]) => pickVersions(named, ({ recipe }) => recipe);

function toList(kind: "several" | "similar", named: NamedRecipe[]): NameSearch {
  const drinks = pickDrinks(named);
  return {
    kind,
    total: drinks.length,
    recipes: drinks.slice(0, maxListed).map(({ recipe }) => recipe),
  };
}

// Finds the drink that a person means. Only the same name, or the same name with a
// small spelling mistake, counts as found. Everything else is a list to choose from.
export function findByName(name: string): NameSearch {
  let words = toNameWords(name).slice(0, maxWords);
  const find = () => byKey.get(toKey(words)) ?? byAnyOrder.get(toAnyOrder(words));
  let same = find();
  if (!same) {
    const versions = byVersion.get(toAnyOrder(words));
    if (versions?.length === 1) return { kind: "found", id: versions[0].recipe.id, misspelled: false };
  }
  // "Negroni cocktail", but not "Champagne Cocktail", which is a name.
  if (!same && words.length > 1 && /^(cocktail|drink|recipe)s?$/.test(words.at(-1)!)) {
    words = words.slice(0, -1);
    same = find();
  }
  if (words.length === 0) return { kind: "none" };
  if (same) {
    same = pickDrinks(same);
    return same.length === 1
      ? { kind: "found", id: same[0].recipe.id, misspelled: false }
      : toList("several", same);
  }

  const closest = findClosest(words);
  const misspelled = pickDrinks(
    closest.filter(
      (named) =>
        named.words.length === words.length &&
        named.words.every((word, index) => word === words[index] || isMisspelled(words[index], word)),
    ),
  );
  if (misspelled.length === 1) {
    return { kind: "found", id: misspelled[0].recipe.id, misspelled: true };
  }

  const matches = findByWords(words);
  const complete = pickDrinks(
    matches.filter(({ fits }) => fits >= almostTheWord).map(({ named }) => named),
  );
  if (complete.length > 0) return toList(complete.length > 1 ? "several" : "similar", complete);
  const similar = matches.filter(({ fits }) => fits >= 0.5).map(({ named }) => named);
  const all = [...new Set([...closest, ...similar])];
  return all.length > 0 ? toList("similar", all) : { kind: "none" };
}

// Enough to tell most drinks apart, including some with the same name.
export const describeChoice = ({ id, name, version, ingredients }: IndexedRecipe) => ({
  id,
  name,
  version,
  url: recipeUrl(id),
  ingredients: ingredients.map(({ normalizedName }) => normalizedName),
});
