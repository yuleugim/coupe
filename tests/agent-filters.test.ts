import { describe, expect, it } from "vitest";
import { cocktails, ingredientCatalog, tastingNoteNames } from "../src/lib/recipes";
import { getDrinkId } from "../src/lib/versions";
import { findCocktails, findCocktailsByTaste } from "../worker/findCocktails";
import { filterWords, madeWith, otherThings, toWord } from "../worker/ingredientWords";
import { readFilters, type FilterRequest, type SearchFilters } from "../worker/searchFilters";

const byId = new Map(cocktails.map((recipe) => [recipe.id, recipe]));

function read(request: FilterRequest): SearchFilters {
  const filters = readFilters(request);
  if (typeof filters !== "object") throw new Error(filters ?? "No filters");
  return filters;
}
const search = (request: FilterRequest, limit = 5_000) => findCocktailsByTaste(read(request), limit);
const included = (word: string) => [...read({ must_include: [word] }).mustInclude[0].names];
const leftOut = (word: string) => [...read({ leave_out: [word] }).leaveOut[0].names];
const names = (id: string) => byId.get(id)!.ingredients.map((item) => item.normalizedName);
const notesOf = (id: string) => byId.get(id)!.tastingNotes.map(({ name }) => name);

describe("reading the words of a filter", () => {
  it("only lists names and words that work", () => {
    const known = new Set(ingredientCatalog.ingredients.map((item) => item.normalizedName));
    const lists = [filterWords, otherThings, madeWith];
    expect(lists.flatMap((list) => Object.values(list).flat()).filter((name) => !known.has(name))).toEqual([]);
    const words = [filterWords, otherThings].flatMap(Object.keys);
    expect(words.filter((word) => toWord(word) !== word)).toEqual([]);
  });

  it("covers every type of a broad word", () => {
    expect(included("rum")).toEqual(
      expect.arrayContaining(["light rum", "overproof rum", "rhum agricole", "spiced rum"]),
    );
    expect(included("whisky")).toContain("islay scotch whiskey");
    expect(included("pineapple")).toContain("pineapple juice");
    expect(included("vermouth")).toEqual(expect.arrayContaining(["sweet vermouth", "dry vermouth"]));
    expect(leftOut("eggs")).toEqual(expect.arrayContaining(["egg", "egg white", "egg yolk"]));
    expect(leftOut("nuts")).toEqual(expect.arrayContaining(["orgeat syrup", "amaretto", "walnut liqueur"]));
    expect(leftOut("dairy")).toEqual(expect.arrayContaining(["cream", "milk", "butter", "irish cream"]));
  });

  // A new ingredient with one of these words belongs in the group too.
  it("has every obvious nut and dairy ingredient in its group", () => {
    const found = (pattern: RegExp) =>
      ingredientCatalog.ingredients
        .map(({ normalizedName }) => normalizedName)
        .filter((name) => pattern.test(name));
    const missingFrom = (group: string, pattern: RegExp, others: string[]) =>
      found(pattern).filter((name) => !leftOut(group).includes(name) && !others.includes(name));
    expect(
      missingFrom("nuts", /almond|amaretto|cashew|hazelnut|macadamia|orgeat|peanut|pecan|pistachio|walnut/, []),
    ).toEqual([]);
    expect(
      missingFrom("dairy", /\b(butter|cream|milk|whey|yogurt)\b/, [
        ...otherThings.cream,
        ...otherThings.milk,
        "apple butter",
        "bittermens orange cream citrate bitters",
        "coconut cream",
        "pumpkin butter",
      ]),
    ).toEqual([]);
  });

  it("doesn't take one thing for another", () => {
    expect(included("gin").filter((name) => /ginger|sloe/.test(name))).toEqual([]);
    expect(included("beer")).not.toContain("ginger beer");
    expect(leftOut("cream")).not.toContain("cream of coconut");
    expect(included("orange")).not.toContain("orange bitters");
    expect(included("orange bitters")).toContain("orange bitters");
  });

  it("leaves out more than it includes, to be safe", () => {
    expect(included("egg white")).toEqual(["egg white"]);
    expect(leftOut("egg white")).toContain("egg");
    expect(leftOut("orange")).toContain("orange bitters");
    expect(leftOut("gin")).toContain("sloe gin");
  });

  it("reads or as either one", () => {
    expect(included("bourbon or rye")).toEqual(expect.arrayContaining(["bourbon whiskey", "rye whiskey"]));
  });

  it.each(["motor oil", "gin or motor oil", "ice", "", "constructor", "__proto__"])(
    "refuses the search for %j instead of ignoring it",
    (word) => {
      for (const key of ["must_include", "leave_out"]) {
        const message = readFilters({ tasting_notes: ["Smoky"], [key]: [word] });
        expect(message).toContain(`Nothing was searched`);
        expect(message).toContain(`"${word}"`);
      }
    },
  );

  it("is nothing without filters", () => {
    expect(readFilters({})).toBeUndefined();
    expect(readFilters({ tasting_notes: [], must_include: [], leave_out: [] })).toBeUndefined();
  });
});

describe("searching without a list of ingredients", () => {
  it.each(tastingNoteNames)("finds every %s cocktail", (note) => {
    const drinks = cocktails.filter(({ id }) => notesOf(id).includes(note)).map(getDrinkId);
    const { found, cocktails: results } = search({ tasting_notes: [note] });
    // One version of each.
    expect(found).toBe(new Set(drinks).size);
    expect(results.map(({ id }) => getDrinkId(byId.get(id)!)).sort()).toEqual([...new Set(drinks)].sort());
    expect(results.every(({ id }) => notesOf(id).includes(note))).toBe(true);
  });

  it("needs every note and every ingredient", () => {
    const { cocktails: results } = search({
      tasting_notes: ["Smoky", "Spicy"],
      must_include: ["mezcal", "lemon or lime"],
    });
    expect(results.length).toBeGreaterThan(0);
    for (const { id } of results) {
      expect(notesOf(id)).toEqual(expect.arrayContaining(["Smoky", "Spicy"]));
      expect(names(id).some((name) => name.includes("mezcal"))).toBe(true);
      expect(names(id).some((name) => /lemon|lime/.test(name))).toBe(true);
    }
  });

  it("puts notes from the source before estimated ones, and keeps them apart", () => {
    const { cocktails: results } = search({ tasting_notes: ["Smoky"] });
    const given = results.map(({ tasting_notes }) => tasting_notes.includes("Smoky"));
    expect(given[0]).toBe(true);
    expect(given.at(-1)).toBe(false);
    expect(given).toEqual([...given].sort((a, b) => Number(b) - Number(a)));
    for (const { id, tasting_notes, estimated_notes } of results) {
      const { tastingNotes } = byId.get(id)!;
      expect(tastingNotes.filter((note) => !note.estimated).map(({ name }) => name)).toEqual(tasting_notes);
      expect(tastingNotes.filter((note) => note.estimated).map(({ name }) => name)).toEqual(estimated_notes);
    }
  });

  it("keeps a drink whose egg white is optional, and says to leave it out", () => {
    const { cocktails: results } = search({ leave_out: ["egg white"] });
    const sour = results.find(({ id }) => id === "amaretto-sour");
    expect(names("amaretto-sour")).toContain("egg white");
    expect(sour?.ingredients).not.toContain("egg white");
    expect(sour?.notes).toEqual(["The egg white is optional: leave it out."]);

    for (const { id, notes } of results) {
      const eggs = byId.get(id)!.ingredients.filter(({ normalizedName }) => /^egg( white)?$/.test(normalizedName));
      expect(eggs.every(({ optional }) => optional)).toBe(true);
      expect(notes.length > 0).toBe(eggs.length > 0);
    }
  });

  it("offers a substitute that the recipe allows", () => {
    const { cocktails: results } = search({ leave_out: ["tequila"] });
    const oldSalt = results.find(({ id }) => id === "old-salt");
    expect(oldSalt?.notes).toEqual(["Use gin instead of tequila blanco."]);
    expect(oldSalt?.ingredients).toContain("gin");
    expect(results.map(({ id }) => id)).not.toContain("margarita");
  });

  it("can include a type and leave out another", () => {
    const { cocktails: results } = search({ must_include: ["rum"], leave_out: ["overproof rum"] });
    expect(results.map(({ id }) => id)).toContain("mojito");
    expect(results.filter(({ id }) => names(id).includes("overproof rum"))).toEqual([]);
  });
});

describe("filtering what someone can make", () => {
  const ingredients = ["mezcal", "lime", "agave syrup", "triple sec", "gin", "campari", "sweet vermouth"];
  const base = { ingredients, maxMissing: 1, limit: 5_000 };

  it("keeps the order and the rest of the answer", () => {
    const all = findCocktails(base);
    const smoky = findCocktails({ ...base, filters: read({ tasting_notes: ["Smoky"] }) });
    const ids = smoky.cocktails.map(({ id }) => id);
    expect(ids).toEqual(all.cocktails.map(({ id }) => id).filter((id) => notesOf(id).includes("Smoky")));
    expect(ids).not.toContain("negroni");
    expect(smoky.can_make).toBeGreaterThan(0);
    expect(smoky.can_make + smoky.nearly).toBe(ids.length);
    expect(smoky.understood).toEqual(all.understood);
  });

  it("changes nothing in the answer without filters", () => {
    const answer = findCocktails(base);
    expect(answer).not.toHaveProperty("filters");
    expect(Object.keys(answer.cocktails[0])).toEqual([
      "id", "name", "version", "url", "uses", "missing", "make_first", "notes",
    ]);
  });

  it("doesn't use something the person has but wants to leave out", () => {
    const { cocktails: results } = findCocktails({
      ingredients: ["gin", "tequila"],
      maxMissing: 3,
      limit: 5_000,
      filters: read({ leave_out: ["gin"] }),
    });
    expect(results.length).toBeGreaterThan(0);
    expect(results.filter(({ uses }) => uses.includes("gin"))).toEqual([]);
  });
});
