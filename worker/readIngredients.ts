import { isAlwaysAvailable } from "../src/lib/alwaysAvailable";
import { ingredientCatalog } from "../src/lib/ingredients";
import { broadWords, otherNames, toWord, unclearWords } from "./ingredientWords";

export interface OwnedIngredient {
  said: string;
  // False when a broad word covers it: "rum" for a recipe's light rum.
  exact: boolean;
}

export interface IngredientReading {
  understood: { said: string; counted_as: string[] }[];
  unclear: { said: string; could_be: string[] }[];
  not_recognized: string[];
  // Water and ice, which every search takes for granted.
  everyone_has: string[];
  // Normalized ingredient names, as the matching uses them.
  bar: Map<string, OwnedIngredient>;
}

// An ingredient's own name wins over another ingredient's alias.
const nameByWord = new Map<string, string>();
for (const { normalizedName } of ingredientCatalog.ingredients) {
  nameByWord.set(toWord(normalizedName), normalizedName);
}
for (const { normalizedName, aliases } of ingredientCatalog.ingredients) {
  for (const alias of aliases) {
    const word = toWord(alias);
    if (!nameByWord.has(word)) nameByWord.set(word, normalizedName);
  }
}

export function lookUp<T>(entries: Record<string, T>, word: string): T | undefined {
  return Object.hasOwn(entries, word) ? entries[word] : undefined;
}

export function singularForms(word: string): string[] {
  return [word, word.replace(/ies$/, "y"), word.replace(/s$/, ""), word.replace(/es$/, "")];
}

export function findNames(words: string[]): string[] | undefined {
  for (const word of words) {
    const broad = lookUp(broadWords, word);
    if (broad) return broad;
    const name = lookUp(otherNames, word) ?? nameByWord.get(word);
    if (name) return [name];
  }
  return undefined;
}

export function findUnclear(words: string[]): string[] | undefined {
  return words.map((word) => lookUp(unclearWords, word)).find(Boolean);
}

// Says how every ingredient was read, so an agent can correct a misreading or
// ask the person instead of guessing.
export function readIngredients(ingredients: string[]): IngredientReading {
  const reading: IngredientReading = {
    understood: [],
    unclear: [],
    not_recognized: [],
    everyone_has: [],
    bar: new Map(),
  };

  for (const said of ingredients) {
    const words = singularForms(toWord(said));
    if (words.some(isAlwaysAvailable)) {
      reading.everyone_has.push(said);
      continue;
    }

    const options = findUnclear(words);
    if (options) {
      reading.unclear.push({ said, could_be: options });
      continue;
    }

    const names = findNames(words);
    if (!names) {
      reading.not_recognized.push(said);
      continue;
    }

    reading.understood.push({ said, counted_as: names });
    for (const name of names) {
      const exact = names.length === 1 || words.includes(toWord(name));
      if (exact || !reading.bar.has(name)) reading.bar.set(name, { said, exact });
    }
  }
  return reading;
}
