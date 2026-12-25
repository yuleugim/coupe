import { toCanonicalName } from "../src/lib/matching";
import { sendToDatabase, type SaveConfig } from "./database";
import {
  columns,
  findOwned,
  label,
  readAdditions,
  readSaved,
  removeRows,
  toNames,
  type SavedBar,
  type SavedIngredient,
} from "./savedBar";

// One person's shopping list, as a connected agent may use it.
export class SavedShoppingList {
  private constructor(
    private readonly items: SavedIngredient[],
    private readonly bar: SavedBar,
    private readonly token: string,
    private readonly config: SaveConfig,
  ) {}

  // Throws a LoginError when the agent is not, or no longer, connected.
  static async load(bar: SavedBar, token: string, config: SaveConfig): Promise<SavedShoppingList> {
    const response = await sendToDatabase(
      { method: "GET", path: `shopping_items?select=${columns}&order=name` },
      token,
      config,
    );
    // Something can be in both under two names, from before those were merged.
    // The site doesn't show it on the list either.
    const owned = new Set(bar.normalizedNames.map(toCanonicalName));
    const items = ((await response.json()) as SavedIngredient[]).filter(
      ({ normalized_name }) => !owned.has(toCanonicalName(normalized_name)),
    );
    return new SavedShoppingList(items, bar, token, config);
  }

  get names(): string[] {
    return this.items.map(({ name }) => name);
  }

  async add(said: string[], exactNames: boolean) {
    const { clear, unclear, notRecognized, everyoneHas } = readAdditions(said, exactNames);
    const inBar = new Set(this.bar.normalizedNames.map(toCanonicalName));
    const listNames = this.items.map(({ normalized_name }) => normalized_name);
    const onList = new Set(listNames.map(toCanonicalName));
    const toAdd = clear.filter((name) => !inBar.has(name) && !onList.has(name));

    return {
      added: await this.addRows(toAdd),
      already_on_list: clear.filter((name) => onList.has(name)).map(label),
      already_in_bar: clear.filter((name) => inBar.has(name)).map(label),
      ask_the_person: unclear.map((word) => ({
        said: word.said,
        could_be: word.names.map(label),
        already_on_list: findOwned(word.said, word.names, listNames).map(label),
        already_in_bar: findOwned(word.said, word.names, this.bar.normalizedNames).map(label),
      })),
      not_recognized: notRecognized,
      everyone_has: everyoneHas,
    };
  }

  async remove(said: string[], exactNames: boolean) {
    const { found, ask, notFound } = readSaved(said, exactNames, this.items);
    const removed = await removeRows("shopping_items", found, this.token, this.config);
    return { removed, ask_the_person: ask, not_on_list: notFound };
  }

  // Adding something to the bar takes it off the list; the database does that.
  async checkOff(said: string[], exactNames: boolean) {
    const { found, ask, notFound } = readSaved(said, exactNames, this.items);
    const moved = await this.bar.addRows(
      found.map(({ name, normalized_name }) => ({ name, normalized_name })),
    );
    return { moved_to_bar: moved, ask_the_person: ask, not_on_list: notFound };
  }

  private async addRows(names: string[]): Promise<string[]> {
    if (names.length === 0) return [];
    const response = await sendToDatabase(
      {
        method: "POST",
        path: `shopping_items?on_conflict=user_id,normalized_name&select=${columns}`,
        prefer: "resolution=ignore-duplicates,return=representation",
        body: names.map((name) => ({ name: label(name), normalized_name: name })),
      },
      this.token,
      this.config,
    );
    return toNames((await response.json()) as SavedIngredient[]);
  }
}
