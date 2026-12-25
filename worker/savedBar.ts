import { ingredients } from "virtual:saveable-items";
import { sendToDatabase, type SaveConfig } from "./database";
import { isAlwaysAvailable } from "../src/lib/alwaysAvailable";
import { toCanonicalName } from "../src/lib/matching";
import { broadWords, toWord } from "./ingredientWords";
import { findNames, findUnclear, singularForms } from "./readIngredients";

export interface SavedIngredient {
  id: string;
  name: string;
  normalized_name: string;
}

interface Question {
  said: string;
  could_be: string[];
}

const labels = new Map(ingredients);
export const label = (normalizedName: string) => labels.get(normalizedName) ?? normalizedName;
export const columns = "id,name,normalized_name";

// "Sugar" is saved as sugar. Searches already offer to make syrup from it.
const savedAsSaid = new Set(["sugar"]);

function readExactName(said: string): string[] {
  const word = toWord(said);
  const name = [...labels.keys()].find((option) => toWord(option) === word);
  return name ? [name] : [];
}

// What someone may mean when they add something. More than one name means that
// the agent has to ask.
function readForAdding(said: string, exactNames: boolean): string[] {
  if (exactNames) return readExactName(said);
  const words = singularForms(toWord(said));
  const asSaid = words.find((word) => savedAsSaid.has(word));
  if (asSaid) return [asSaid];
  return findUnclear(words) ?? findNames(words) ?? [];
}

// Whether a word names the kind of thing it is: "rum" for spiced rum, but not
// "whiskey" for whiskey barrel-aged bitters.
function isKindOf(normalizedName: string, words: string[]): boolean {
  const name = ` ${toWord(normalizedName)}`.replace(/( scotch) whiskey$/, "$1");
  return words.some((word) => name.endsWith(` ${word}`));
}

// What someone may mean among what they saved. "Rum" also covers a spiced rum in
// their bar, although searches don't count that as a common rum.
function readSavedName(
  said: string,
  exactNames: boolean,
  saved: SavedIngredient[],
): SavedIngredient[] {
  const words = singularForms(toWord(said));
  const names = exactNames
    ? readExactName(said)
    : (findUnclear(words) ?? findNames(words) ?? []);
  const isBroad =
    !exactNames &&
    (names.length > 1 || words.some((word) => Object.hasOwn(broadWords, word)));

  // The name they said, even if it is a brand that has since been merged or an
  // ingredient that is no longer in the catalog.
  const asSaid = saved.filter(({ normalized_name }) => words.includes(toWord(normalized_name)));
  if (asSaid.length > 0 && !isBroad) return asSaid;

  return saved.filter(
    ({ normalized_name }) =>
      names.includes(toCanonicalName(normalized_name)) ||
      words.includes(toWord(normalized_name)) ||
      (isBroad && isKindOf(normalized_name, words)),
  );
}

// Sorts what someone wants to add by how clear it is.
export function readAdditions(items: string[], exactNames: boolean) {
  // Normalized names.
  const clear = new Set<string>();
  const unclear: { said: string; names: string[] }[] = [];
  const notRecognized: string[] = [];
  const everyoneHas: string[] = [];

  for (const said of items) {
    if (singularForms(toWord(said)).some(isAlwaysAvailable)) {
      everyoneHas.push(said);
      continue;
    }
    const names = readForAdding(said, exactNames);
    if (names.length === 0) notRecognized.push(said);
    else if (names.length > 1) unclear.push({ said, names });
    else clear.add(names[0]);
  }
  return { clear: [...clear], unclear, notRecognized, everyoneHas };
}

// Finds what someone means among what they saved.
export function readSaved(items: string[], exactNames: boolean, saved: SavedIngredient[]) {
  const found = new Map<string, SavedIngredient>();
  const ask: Question[] = [];
  const notFound: string[] = [];

  for (const said of items) {
    const matches = readSavedName(said, exactNames, saved);
    if (matches.length === 0) notFound.push(said);
    else if (matches.length > 1) ask.push({ said, could_be: matches.map(({ name }) => name) });
    else found.set(matches[0].id, matches[0]);
  }
  return { found: [...found.values()], ask, notFound };
}

// The ones of a kind that someone has saved, such as every rum, including less
// common types.
export function findOwned(said: string, names: string[], saved: string[]): string[] {
  const words = singularForms(toWord(said));
  return saved.filter((name) => names.includes(toCanonicalName(name)) || isKindOf(name, words));
}

export const toNames = (rows: SavedIngredient[]) => rows.map(({ name }) => name).sort();

// One person's saved bar, as a connected agent may use it. Every change goes
// through the same catalog as changes made on the site.
export class SavedBar {
  private constructor(
    private readonly saved: SavedIngredient[],
    private readonly token: string,
    private readonly config: SaveConfig,
  ) {}

  // Throws a LoginError when the agent is not, or no longer, connected.
  static async load(token: string, config: SaveConfig): Promise<SavedBar> {
    const response = await sendToDatabase(
      { method: "GET", path: `bar_ingredients?select=${columns}&order=name` },
      token,
      config,
    );
    return new SavedBar((await response.json()) as SavedIngredient[], token, config);
  }

  // Without the water or ice that some bars still hold, as on the site.
  get ingredients(): SavedIngredient[] {
    return this.saved.filter(({ normalized_name }) => !isAlwaysAvailable(normalized_name));
  }

  get names(): string[] {
    return this.ingredients.map(({ name }) => name);
  }

  get normalizedNames(): string[] {
    return this.ingredients.map(({ normalized_name }) => normalized_name);
  }

  async add(items: string[], exactNames: boolean) {
    const { clear, unclear, notRecognized, everyoneHas } = readAdditions(items, exactNames);
    const owned = new Set(this.normalizedNames.map(toCanonicalName));
    const toAdd = clear.filter((name) => !owned.has(name));
    const added = await this.addRows(
      toAdd.map((name) => ({ name: label(name), normalized_name: name })),
    );
    return {
      added,
      already_in_bar: clear.filter((name) => owned.has(name)).map(label),
      ask_the_person: unclear.map(({ said, names }) => {
        // The common types, plus less common ones that they have.
        const inBar = findOwned(said, names, this.normalizedNames);
        return {
          said,
          could_be: [...new Set([...names, ...inBar])].map(label),
          already_in_bar: inBar.map(label),
        };
      }),
      not_recognized: notRecognized,
      everyone_has: everyoneHas,
    };
  }

  // Returns the names that the database says it added.
  async addRows(rows: Omit<SavedIngredient, "id">[]): Promise<string[]> {
    if (rows.length === 0) return [];
    const response = await sendToDatabase(
      {
        method: "POST",
        path: `bar_ingredients?on_conflict=user_id,normalized_name&select=${columns}`,
        prefer: "resolution=ignore-duplicates,return=representation",
        body: rows,
      },
      this.token,
      this.config,
    );
    return toNames((await response.json()) as SavedIngredient[]);
  }

  async remove(items: string[], exactNames: boolean) {
    const { found, ask, notFound } = readSaved(items, exactNames, this.saved);
    const removed = await removeRows("bar_ingredients", found, this.token, this.config);
    return { removed, ask_the_person: ask, not_in_bar: notFound };
  }
}

// Returns the names that the database says it removed.
export async function removeRows(
  table: "bar_ingredients" | "shopping_items",
  rows: SavedIngredient[],
  token: string,
  config: SaveConfig,
): Promise<string[]> {
  if (rows.length === 0) return [];
  const response = await sendToDatabase(
    {
      method: "DELETE",
      path: `${table}?id=in.(${rows.map(({ id }) => id).join(",")})&select=${columns}`,
      prefer: "return=representation",
    },
    token,
    config,
  );
  return toNames((await response.json()) as SavedIngredient[]);
}
