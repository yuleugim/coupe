import { ingredients } from "virtual:saveable-items";
import { sendToDatabase, type SaveConfig } from "./database";
import { isAlwaysAvailable } from "../src/lib/alwaysAvailable";
import { toCanonicalName } from "../src/lib/matching";
import { broadWords, toWord } from "./ingredientWords";
import { findNames, findUnclear, singularForms } from "./readIngredients";

interface SavedIngredient {
  id: string;
  name: string;
  normalized_name: string;
}

interface Question {
  said: string;
  could_be: string[];
  // Which of those they already have. Only for adding.
  already_in_bar?: string[];
}

const labels = new Map(ingredients);
const label = (normalizedName: string) => labels.get(normalizedName) ?? normalizedName;
const columns = "id,name,normalized_name";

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

// What someone may mean when they remove something. "Rum" also covers a spiced
// rum in their bar, although searches don't count that as a common rum.
function readForRemoving(
  said: string,
  exactNames: boolean,
  bar: SavedIngredient[],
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
  const asSaid = bar.filter(({ normalized_name }) => words.includes(toWord(normalized_name)));
  if (asSaid.length > 0 && !isBroad) return asSaid;

  return bar.filter(
    ({ normalized_name }) =>
      names.includes(toCanonicalName(normalized_name)) ||
      words.includes(toWord(normalized_name)) ||
      (isBroad && isKindOf(normalized_name, words)),
  );
}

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
  private get ingredients(): SavedIngredient[] {
    return this.saved.filter(({ normalized_name }) => !isAlwaysAvailable(normalized_name));
  }

  get names(): string[] {
    return this.ingredients.map(({ name }) => name);
  }

  get normalizedNames(): string[] {
    return this.ingredients.map(({ normalized_name }) => normalized_name);
  }

  async add(items: string[], exactNames: boolean) {
    const owned = new Set(this.normalizedNames.map(toCanonicalName));
    const toAdd = new Set<string>();
    const alreadySaved = new Set<string>();
    const ask: Question[] = [];
    const notRecognized: string[] = [];
    const everyoneHas: string[] = [];

    for (const said of items) {
      if (singularForms(toWord(said)).some(isAlwaysAvailable)) {
        everyoneHas.push(said);
        continue;
      }
      const names = readForAdding(said, exactNames);
      if (names.length === 0) notRecognized.push(said);
      else if (names.length > 1) ask.push(this.askWhich(said, names));
      else if (owned.has(names[0])) alreadySaved.add(label(names[0]));
      else toAdd.add(names[0]);
    }

    const added = toAdd.size === 0 ? [] : await this.change({
      method: "POST",
      path: `bar_ingredients?on_conflict=user_id,normalized_name&select=${columns}`,
      prefer: "resolution=ignore-duplicates,return=representation",
      body: [...toAdd].map((name) => ({ name: label(name), normalized_name: name })),
    });
    return {
      added,
      already_in_bar: [...alreadySaved],
      ask_the_person: ask,
      not_recognized: notRecognized,
      everyone_has: everyoneHas,
    };
  }

  async remove(items: string[], exactNames: boolean) {
    const toRemove = new Set<string>();
    const ask: Question[] = [];
    const notInBar: string[] = [];

    for (const said of items) {
      const matches = readForRemoving(said, exactNames, this.saved);
      if (matches.length === 0) notInBar.push(said);
      else if (matches.length > 1) ask.push({ said, could_be: matches.map(({ name }) => name) });
      else toRemove.add(matches[0].id);
    }

    const removed = toRemove.size === 0 ? [] : await this.change({
      method: "DELETE",
      path: `bar_ingredients?id=in.(${[...toRemove].join(",")})&select=${columns}`,
      prefer: "return=representation",
    });
    return { removed, ask_the_person: ask, not_in_bar: notInBar };
  }

  // The common types, plus less common ones that they have.
  private askWhich(said: string, names: string[]): Question {
    const words = singularForms(toWord(said));
    const owned = this.normalizedNames.filter(
      (name) => names.includes(toCanonicalName(name)) || isKindOf(name, words),
    );
    return {
      said,
      could_be: [...new Set([...names, ...owned])].map(label),
      already_in_bar: owned.map(label),
    };
  }

  // Returns the names that the database says it changed.
  private async change(request: Parameters<typeof sendToDatabase>[0]): Promise<string[]> {
    const response = await sendToDatabase(request, this.token, this.config);
    return ((await response.json()) as SavedIngredient[]).map(({ name }) => name).sort();
  }
}
