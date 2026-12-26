import { resolve } from "node:path";
import { build, type Rolldown } from "vite";
import { describe, expect, it } from "vitest";
import { recipes as indexedRecipes } from "virtual:recipe-index";
import { isAlwaysAvailable } from "../src/lib/alwaysAvailable";
import { toCanonicalName } from "../src/lib/matching";
import { cocktails, ingredientCatalog } from "../src/lib/recipes";
import { toAgentRecipe } from "../worker/agentRecipe";
import { findCocktails } from "../worker/findCocktails";
import { suggestNextIngredients } from "../worker/nextIngredients";
import { broadWords, otherNames, toWord, unclearWords } from "../worker/ingredientWords";
import { readIngredients } from "../worker/readIngredients";

const search = (ingredients: string[], maxMissing = 0, limit = 5_000) =>
  findCocktails({ ingredients, maxMissing, limit });
const findIn = (ingredients: string[], id: string) =>
  search(ingredients).cocktails.find((cocktail) => cocktail.id === id);
const countedAs = (said: string) => readIngredients([said]).understood[0]?.counted_as;

describe("reading loosely worded ingredients", () => {
  it("only lists names that the catalog has", () => {
    const names = new Set(ingredientCatalog.ingredients.map((item) => item.normalizedName));
    const listed = [
      ...Object.values(broadWords).flat(),
      ...Object.values(otherNames),
      ...Object.values(unclearWords).flat(),
    ];
    expect(listed.filter((name) => !names.has(name))).toEqual([]);
  });

  it("has every listed word in the form it is looked up by", () => {
    const words = [broadWords, otherNames, unclearWords].flatMap(Object.keys);
    expect(words.filter((word) => toWord(word) !== word)).toEqual([]);
  });

  it.each(Object.entries(broadWords))("reads %s as its common types", (word, names) => {
    expect(countedAs(word)).toEqual(names);
  });

  it.each(Object.entries(otherNames))("reads %s as %s", (word, name) => {
    expect(countedAs(word)).toEqual([name]);
  });

  it("reads every catalog name that isn't a broad word as itself", () => {
    const special = { ...broadWords, ...unclearWords };
    const misread = ingredientCatalog.ingredients
      .map(({ normalizedName }) => normalizedName)
      .filter((name) => !Object.hasOwn(special, toWord(name)) && !isAlwaysAvailable(name))
      .filter((name) => countedAs(name)?.join() !== name);
    expect(misread).toEqual([]);
  });

  it("takes water and ice for granted, but not other waters", () => {
    const { everyone_has, understood, not_recognized, bar } = readIngredients([
      "Hot water",
      "ice cubes",
      "ice",
      "crushed ice",
      "sparkling water",
      "coconut water",
    ]);
    expect(everyone_has).toEqual(["Hot water", "ice cubes", "ice", "crushed ice"]);
    expect(understood.flatMap(({ counted_as }) => counted_as)).toEqual(["club soda", "coconut water"]);
    expect(not_recognized).toEqual([]);
    expect([...bar.keys()]).toEqual(["club soda", "coconut water"]);
    expect(findIn(["bourbon", "honey syrup"], "hot-toddy")?.missing).toEqual([]);
  });

  it("ignores case, accents, plurals, freshness, and the spelling of whiskey", () => {
    expect(countedAs("  LIMES ")).toEqual(broadWords.lime);
    expect(countedAs("fresh lime juice")).toEqual(["lime juice"]);
    expect(countedAs("Kahlúa")).toEqual(["coffee liqueur"]);
    expect(countedAs("whisky")).toEqual(broadWords.whiskey);
    expect(countedAs("St. Germain")).toEqual(["elderflower liqueur"]);
  });

  it("keeps a specific word specific", () => {
    expect(countedAs("Jamaican rum")).toEqual(["jamaican rum"]);
    expect(countedAs("rum")).not.toContain("overproof rum");
    expect(countedAs("whiskey")).not.toContain("islay scotch whiskey");
  });

  it("reads a merged brand as the ingredient it is a version of", () => {
    const misread = ingredientCatalog.ingredients.flatMap(({ normalizedName, formerNames = [] }) =>
      formerNames.filter((name) => countedAs(name)?.join() !== normalizedName),
    );
    expect(misread).toEqual([]);
  });

  it("asks which vermouth instead of guessing", () => {
    const { bar, unclear, understood } = readIngredients(["vermouth"]);
    expect(unclear).toEqual([{ said: "vermouth", could_be: unclearWords.vermouth }]);
    expect(understood).toEqual([]);
    expect(bar.size).toBe(0);
  });

  it("reports words it doesn't know, including names of object properties", () => {
    const words = ["motor oil", "constructor", "__proto__", ""];
    expect(readIngredients(words).not_recognized).toEqual(words);
  });
});

describe("finding cocktails for agents", () => {
  const mojitoBar = ["rum", "limes", "sugar", "mint", "soda water"];

  it("finds a Mojito and says where the recipe is more specific", () => {
    expect(findIn(mojitoBar, "mojito")).toEqual({
      id: "mojito",
      name: "Mojito",
      version: "IBA",
      url: "https://coupe.migueluy.workers.dev/recipes/mojito",
      uses: ["rum", "limes", "mint", "sugar", "soda water"],
      missing: [],
      make_first: [],
      notes: ["Calls for light rum; they said rum.", "Calls for lime juice; they said limes."],
    });
  });

  it("adds no note when the person named the exact ingredient", () => {
    const mojito = findIn(["rum", "light rum", "lime juice", "sugar", "mint", "club soda"], "mojito");
    expect(mojito?.notes).toEqual([]);
  });

  it("lists missing ingredients and respects the limits", () => {
    const { can_make, nearly, cocktails: found } = search(["gin", "campari"], 1, 10);
    expect(found).toHaveLength(10);
    expect(can_make + nearly).toBeGreaterThan(10);
    expect(found.every(({ missing }) => missing.length <= 1)).toBe(true);
    expect(search(["gin", "campari"], 1).cocktails.find(({ id }) => id === "negroni")?.missing).toEqual([
      "sweet vermouth",
    ]);
  });

  it("lists cocktails that use something from the list by how little is missing", () => {
    const { can_make, cocktails: found } = search(["gin", "campari", "sweet vermouth"], 3);
    const others = found.slice(can_make);
    const unused = others.findIndex(({ uses }) => uses.length === 0);
    expect(unused).toBeGreaterThan(0);
    expect(others.slice(unused).every(({ uses }) => uses.length === 0)).toBe(true);
    for (const group of [others.slice(0, unused), others.slice(unused)]) {
      const missing = group.map((cocktail) => cocktail.missing.length);
      expect(missing).toEqual([...missing].sort((a, b) => a - b));
    }
  });
});

describe("what a cocktail uses", () => {
  it("lists each thing the person said once, and nothing that is missing", () => {
    const found = search(["rum", "lime", "lemon", "sugar", "gin", "mint", "unicorn tears"], 3).cocktails;
    for (const { id, uses, missing, make_first } of found) {
      expect(new Set(uses).size).toBe(uses.length);
      expect(uses).not.toContain("unicorn tears");
      if (make_first.length > 0) expect(uses).toContain("sugar");
      const { ingredients } = cocktails.find((recipe) => recipe.id === id)!;
      const lime = ingredients.some(({ normalizedName }) => /^lime( juice)?$/.test(normalizedName));
      if (lime) expect(uses).toContain("lime");
      expect(missing.filter((name) => uses.includes(name))).toEqual([]);
    }
  });

  it("includes optional ingredients and substitutes that the recipe allows", () => {
    const optional = cocktails.flatMap((recipe) =>
      recipe.ingredients
        .filter((item) => item.optional && countedAs(item.normalizedName)?.join() === item.normalizedName)
        .map((item) => ({ id: recipe.id, name: item.normalizedName })),
    )[0];
    expect(search([optional.name], 100).cocktails.find(({ id }) => id === optional.id)?.uses).toEqual([
      optional.name,
    ]);
    expect(search(["aperol"], 100).cocktails.every(({ uses }) => uses.length <= 1)).toBe(true);
    expect(search(["gin"], 100).cocktails.find(({ id }) => id === "old-salt")?.uses).toEqual(["gin"]);
  });
});

describe("what to get next for agents", () => {
  const suggest = (ingredients: string[], limit = 10) => suggestNextIngredients(ingredients, limit);

  it("promises what a search finds after adding the ingredient", () => {
    const has = ["gin", "campari", "sweet vermouth", "rum", "lime"];
    const ready = search(has).can_make;
    const { get_next } = suggest(has);
    expect(get_next).toHaveLength(10);
    for (const { ingredient, unlocks, such_as } of get_next) {
      // A broad word such as "whiskey" would cover more than the one suggested.
      if (countedAs(ingredient)?.length !== 1) continue;
      const after = search([...has, ingredient]);
      expect(after.can_make - ready).toBe(unlocks);
      expect(after.cocktails.map(({ id }) => id)).toEqual(expect.arrayContaining(such_as.map(({ id }) => id)));
    }
  });

  it("has people make syrup from sugar instead of buying it", () => {
    const has = ["rum", "lime", "gin", "lemon"];
    const syrup = (extra: string[]) =>
      suggest([...has, ...extra]).get_next.find(({ ingredient }) => ingredient === "Simple Syrup");
    expect(syrup(["sugar"])?.make_instead).toMatchObject({ item: "simple syrup", from: "sugar" });
    expect(syrup([])).toMatchObject({ unlocks: expect.any(Number), make_instead: undefined });
    expect(syrup(["sugar", "simple syrup"])).toBeUndefined();
  });

  it("says how it read the list, and suggests nothing from nothing", () => {
    expect(suggest(["vermouth", "motor oil", "ice"])).toMatchObject({
      unclear: [{ said: "vermouth" }],
      not_recognized: ["motor oil"],
      everyone_has: ["ice"],
      get_next: [],
    });
  });
});

describe("the version a recipe specifies", () => {
  it("is in the full recipe, next to the ingredient that counts for it", () => {
    const cosmopolitan = toAgentRecipe(cocktails.find(({ id }) => id === "cosmopolitan")!);
    expect(cosmopolitan.ingredients).toContainEqual(
      expect.objectContaining({ name: "Triple Sec", recipe_specifies: "Cointreau" }),
    );
  });
});

describe("another name for the same ingredient", () => {
  it("is not given as a version", () => {
    const grog = toAgentRecipe(cocktails.find(({ id }) => id === "indexotica-trader-vics-grog")!);
    const versions = grog.ingredients.filter((item) => item.recipe_specifies);
    expect(versions.map((item) => item.recipe_specifies)).toEqual(["Planteray OFTD"]);
    expect(JSON.stringify(grog)).not.toContain("sourceName");
  });

  it("gives a type of the ingredient as the version", () => {
    const suite = toAgentRecipe(cocktails.find(({ id }) => id === "indexotica-sunset-suite")!);
    expect(suite.ingredients).toContainEqual(
      expect.objectContaining({ name: "Red wine", recipe_specifies: "Pinot Noir" }),
    );
  });

  it("still counts in a bar that was saved with it", () => {
    expect(toCanonicalName("Rosemary Sprig")).toBe("rosemary");
    expect(toCanonicalName("Manguo liqueur")).toBe("mango liqueur");
    expect(toCanonicalName("Orange blossom water")).toBe("orange flower water");
    expect(toCanonicalName("Pineapple Gum Syrup")).toBe("pineapple syrup");
    // One source writes the ö as an o and a separate accent, which looks the same.
    expect(toCanonicalName("Malo\u0308rt")).toBe("mal\u00f6rt");
  });
});

describe("sugar as simple syrup", () => {
  const bar = (sweetener: string[]) => ["rum", "gin", "bourbon", "lime", "lemon", "mint", ...sweetener];

  it("tells the agent to make syrup in every drink that needs it", () => {
    const { cocktails: found, can_make_after_making_syrup: count } = search(bar(["sugar"]));
    const callsForSyrup = new Set(
      cocktails
        .filter(({ ingredients }) =>
          ingredients.some((item) => item.normalizedName === "simple syrup" && !item.optional),
        )
        .map(({ id }) => id),
    );
    const told = found.filter(({ make_first }) => make_first.length > 0).map(({ id }) => id);

    expect(told).toEqual(found.map(({ id }) => id).filter((id) => callsForSyrup.has(id)));
    expect(told).toContain("daiquiri");
    expect(count).toBe(told.length);
    expect(findIn(bar(["sugar"]), "daiquiri")?.make_first[0]).toMatchObject({
      item: "simple syrup",
      from: "sugar",
      how: expect.stringContaining("Stir sugar and water at your desired ratio"),
    });
  });

  it("says nothing about making syrup to someone who has it", () => {
    for (const sweetener of [["simple syrup"], ["sugar", "simple syrup"], ["simple syrup", "sugar"]]) {
      expect(search(bar(sweetener)).can_make_after_making_syrup).toBe(0);
    }
  });

  it("includes the instructions in every full recipe that uses simple syrup", () => {
    for (const recipe of cocktails) {
      const usesSyrup = recipe.ingredients.some((item) => item.normalizedName === "simple syrup");
      expect(Boolean(toAgentRecipe(recipe).if_they_only_have_sugar)).toBe(usesSyrup);
    }
  });
});

describe("recipe data for the Worker", () => {
  // Builds one Worker file with the project's own settings, without saving it.
  async function buildFile(file: string, ssr: boolean): Promise<Rolldown.RolldownOutput["output"]> {
    const result = await build({
      logLevel: "silent",
      build: { write: false, ssr, rolldownOptions: { input: resolve(process.cwd(), file) } },
    });
    return (result as Rolldown.RolldownOutput).output;
  }

  it("has every recipe in the search index", () => {
    expect(indexedRecipes.map(({ id }) => id)).toEqual(cocktails.map(({ id }) => id));
  });

  it("writes one file for each recipe, and only with the site", async () => {
    const recipeFiles = async (ssr: boolean) =>
      (await buildFile("worker/simpleSyrup.ts", ssr)).filter(({ fileName }) =>
        fileName.startsWith("recipe-data/"),
      );

    const files = await recipeFiles(false);
    expect(files.map(({ fileName }) => fileName).sort()).toEqual(
      cocktails.map(({ id }) => `recipe-data/${id}.json`).sort(),
    );
    const mojito = files.find(({ fileName }) => fileName === "recipe-data/mojito.json");
    expect(mojito?.type === "asset" && JSON.parse(String(mojito.source))).toMatchObject({
      name: "Mojito",
      glass: "Highball",
      source: { name: "Bar Assistant data" },
    });
    expect(await recipeFiles(true)).toEqual([]);
  });

  it("keeps the full catalog out of the Worker", async () => {
    const output = await buildFile("worker/mcp.ts", true);
    const code = output.map((file) => (file.type === "chunk" ? file.code : "")).join("");
    expect(code.length).toBeGreaterThan(100_000);
    expect(code.length).toBeLessThan(2_500_000);
  });
});
