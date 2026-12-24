import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildCatalogs, writeCatalogs } from "../scripts/build-cocktails.cjs";
import { findGarnish } from "../scripts/indexotica-garnish.cjs";
import { compareCatalogs, formatReport } from "../scripts/compare-catalogs.cjs";
import { addFormerNames, mergeIngredients, setAsideOtherNames } from "../scripts/merge-ingredients.cjs";
import mergeTable from "../scripts/ingredient-merges.json";
import otherNames from "../scripts/ingredient-other-names.json";
import cocktailsFile from "../src/data/cocktails.json";
import ingredientsFile from "../src/data/ingredients.json";

const source = path.resolve("tests/fixtures/bar-assistant");
const indexotica = path.resolve("tests/fixtures/indexotica");
const tempDirs = [];

function makeTempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "coupe-test-"));
  tempDirs.push(dir);
  return dir;
}

function readOutput(dir) {
  return ["cocktails.json", "ingredients.json"].map((name) =>
    fs.readFileSync(path.join(dir, name), "utf8"),
  );
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("catalog generator", () => {
  it("lists each ingredient once and keeps substitutes apart from aliases", () => {
    const { ingredients } = buildCatalogs(source).ingredients;

    expect(ingredients).toEqual([
      { name: "Gin", normalizedName: "gin", aliases: [], substituteSearchTerms: [] },
      {
        name: "Lemon Juice",
        normalizedName: "lemon juice",
        aliases: ["fresh lemon juice", "lemon-juice"],
        substituteSearchTerms: [],
      },
      { name: "Tequila", normalizedName: "tequila", aliases: [], substituteSearchTerms: ["gin"] },
      { name: "Tonic", normalizedName: "tonic", aliases: [], substituteSearchTerms: [] },
    ]);
  });

  it("keeps amounts, flags and substitutes on the recipe", () => {
    const [sour, tonic] = buildCatalogs(source).cocktails.recipes;

    expect(sour.ingredients[0]).toMatchObject({
      name: "Tequila",
      amount: 60,
      unit: "ml",
      required: true,
      substitutes: ["gin"],
    });
    expect(sour.steps).toEqual(["Shake.", "Strain."]);
    expect(tonic.ingredients[2]).toMatchObject({ required: false, optional: true });
  });

  it("keeps the description, creator, and source of a recipe", () => {
    const [sour, tonic] = buildCatalogs(source).cocktails.recipes;

    expect(sour).toMatchObject({
      description: "A test drink.\n\nSecond paragraph.",
      attributions: [{ role: "Created by", name: "Test Author", location: null, url: null }],
      references: [
        { type: "Website", title: "example.com", detail: null, url: "https://www.example.com/test-sour" },
      ],
    });
    expect(tonic).toMatchObject({ attributions: [], references: [] });
    expect(tonic).not.toHaveProperty("description");
  });

  it("writes the same files whether or not earlier output exists", () => {
    const empty = makeTempDir();
    const used = makeTempDir();
    fs.writeFileSync(path.join(used, "cocktails.json"), '{"recipes":[{"id":"margarita"}]}');

    writeCatalogs(buildCatalogs(source), empty);
    writeCatalogs(buildCatalogs(source), used);

    expect(readOutput(used)).toEqual(readOutput(empty));
    expect(fs.readdirSync(used).sort()).toEqual(["cocktails.json", "ingredients.json"]);
  });
});

describe("merging brands into the ingredient they are", () => {
  const table = { "Triple Sec": ["Cointreau"], Pastis: ["Pernod"] };
  const merge = (ingredient, using = table) =>
    mergeIngredients([{ id: "drink", steps: ["Add the Cointreau."], ingredients: [ingredient] }], using)[0];
  const cointreau = { name: "Cointreau", normalizedName: "cointreau", aliases: [], amount: 30, note: "chilled" };

  it("keeps the brand as the version the recipe specifies, and the rest as it was", () => {
    expect(merge(cointreau)).toEqual({
      id: "drink",
      steps: ["Add the Cointreau."],
      ingredients: [
        {
          name: "Triple Sec",
          normalizedName: "triple sec",
          variant: "Cointreau",
          aliases: ["cointreau"],
          amount: 30,
          note: "chilled",
        },
      ],
    });
  });

  it("keeps a more exact version that the source named", () => {
    const ricard = { name: "Pernod", normalizedName: "pernod", variant: "Ricard", aliases: ["ricard"] };
    expect(merge(ricard).ingredients[0]).toMatchObject({ name: "Pastis", variant: "Ricard" });
  });

  it("names no version when the source only gave the generic name", () => {
    const pastis = { name: "Pernod", normalizedName: "pernod", variant: "Pastis", aliases: ["pastis"] };
    expect(merge(pastis).ingredients[0]).not.toHaveProperty("variant");
  });

  it("drops a substitute that is now the ingredient itself, but keeps other brands", () => {
    const substitutes = ["triple sec", "cointreau", "grand marnier"];
    expect(merge({ ...cointreau, substitutes }).ingredients[0].substitutes).toEqual(["cointreau", "grand marnier"]);
    expect(merge({ ...cointreau, substitutes: ["triple sec"] }).ingredients[0]).not.toHaveProperty("substitutes");
  });

  it("lists the former names, so saved bars keep working", () => {
    const [tripleSec] = addFormerNames([{ normalizedName: "triple sec", aliases: ["curacao"] }], table);
    expect(tripleSec).toMatchObject({ aliases: ["cointreau", "curacao"], formerNames: ["Cointreau"] });
  });

  it("refuses a table that merges a name twice or in a chain", () => {
    expect(() => merge(cointreau, { A: ["Cointreau"], B: ["cointreau"] })).toThrow("merged twice");
    expect(() => merge(cointreau, { A: ["Cointreau"], B: ["A"] })).toThrow("merged ingredient");
  });

  it("has every ingredient of the table in the catalog, without the merged names", () => {
    const names = new Map(ingredientsFile.ingredients.map((item) => [item.name, item]));
    for (const [target, formerNames] of Object.entries(mergeTable)) {
      expect(names.get(target)?.formerNames).toEqual(formerNames);
      expect(formerNames.filter((name) => names.has(name))).toEqual([]);
    }
  });
});

describe("other names for the same product", () => {
  const setAside = (name, variant) =>
    setAsideOtherNames([{ id: "drink", ingredients: [{ name, variant }] }])[0].ingredients[0];

  it.each([
    ["Passionfruit syrup", "Passion fruit syrup"],
    ["Raspberry", "raspberries"],
    ["Rye whiskey", "Whiskey (rye)"],
    ["Blended Scotch Whisky", "Whisky (blended Scotch)"],
    ["Amaro Ramazzotti", "Ramazzotti Amaro"],
    ["Angostura aromatic bitters", "Angostura bitters"],
    ["Orgeat Syrup", "Orgeat"],
    ["Orange Flower Water", "Orange blossom water"],
  ])("lists %s without %s as a version, and keeps the source's name", (name, sourceName) => {
    expect(setAside(name, sourceName)).toEqual({ name, sourceName });
  });

  it.each([
    ["Overproof Rum", "Planteray OFTD"],
    ["Passionfruit syrup", "Small Hand Foods Passion Fruit syrup"],
    ["Angostura aromatic bitters", "Aromatic bitters"],
    ["Orgeat Syrup", "Macadamia nut orgeat"],
    ["Cream", "Heavy whipping cream"],
    ["Red wine", "Pinot Noir"],
    ["Pineapple Syrup", "Pineapple Gum Syrup"],
    ["Marmalade", "Orange marmalade"],
    ["Malört", "Jeppson's Malört"],
    ["Crème de Cacao (Dark)", "Crème de Cacao"],
  ])("still shows that a recipe with %s specifies %s", (name, variant) => {
    expect(setAside(name, variant)).toEqual({ name, variant });
  });

  it("writes every accented letter as one character, so typing the name finds it", () => {
    const names = ingredientsFile.ingredients.flatMap(({ name, normalizedName }) => [name, normalizedName]);
    expect(names.filter((name) => name !== name.normalize("NFC"))).toEqual([]);
  });

  it("leaves an ingredient without a version as it was", () => {
    expect(setAside("Gin", undefined)).toEqual({ name: "Gin" });
  });

  it("uses every name in the list, so none is misspelled or out of date", () => {
    const used = new Set(
      cocktailsFile.recipes.flatMap(({ ingredients }) =>
        ingredients.filter(({ sourceName }) => sourceName).map((item) => `${item.name}: ${item.sourceName}`),
      ),
    );
    const listed = Object.entries(otherNames).flatMap(([name, others]) =>
      others.map((other) => `${name}: ${other}`),
    );
    expect(listed.filter((pair) => !used.has(pair))).toEqual([]);
  });
});

describe("Indexotica recipes", () => {
  const { cocktails, ingredients } = buildCatalogs(source, indexotica);
  const find = (id) => cocktails.recipes.find((recipe) => recipe.id === id);

  it("adds only drinks Coupe does not have, with one version of each", () => {
    expect(cocktails.recipes.map(({ id }) => id)).toEqual([
      "test-sour",
      "test-tonic",
      "indexotica-channel-drink",
      "indexotica-melon-fizz",
    ]);
    expect(cocktails.recipes.slice(0, 2)).toEqual(buildCatalogs(source).cocktails.recipes);
    expect(cocktails.sources.map(({ license }) => license)).toEqual(["MIT", "AGPL-3.0"]);
  });

  it("matches bottles to Coupe's ingredients and adds the ones it lacks", () => {
    const [bottle, , melon, seltzer] = find("indexotica-melon-fizz").ingredients;
    expect(bottle).toMatchObject({
      name: "Gin",
      normalizedName: "gin",
      aliases: ["test bottle no. 5"],
      amount: 1.5,
      unit: "oz",
      variant: "Test Bottle No. 5",
      note: null,
    });
    expect(melon.name).toBe("Melon liqueur");
    expect(seltzer).toMatchObject({ name: "Club soda", amount: null, unit: null });
    expect(ingredients.ingredients.find(({ name }) => name === "Gin").aliases).toEqual([
      "dry gin",
      "test bottle no. 5",
    ]);
  });

  it("writes its own steps for book recipes", () => {
    const { steps } = find("indexotica-melon-fizz");
    expect(steps).toEqual([
      "Shake everything except the Club soda with ice.",
      "Strain into a highball glass over ice.",
      "Top with the Club soda.",
    ]);
  });

  it("keeps the glass, serving style, servings, and garnish without the book's wording", () => {
    const recipe = find("indexotica-melon-fizz");
    expect(recipe).toMatchObject({
      method: "Shake",
      glass: "Highball",
      servedOn: "Over ice cubes",
      servings: 4,
      garnish: "Lime wheel and mint sprig",
    });
    expect(JSON.stringify(recipe)).not.toContain("Wording copied");
    expect(find("indexotica-channel-drink")).not.toHaveProperty("servings");
    expect(find("indexotica-channel-drink").garnish).toBe("Not specified");
  });

  it("lists who made a drink apart from where it was published", () => {
    const { attributions, references } = find("indexotica-melon-fizz");
    expect(attributions).toEqual([
      { role: "Created by", name: "Test Author", location: null, url: null },
      { role: "Bar", name: "Test Bar", location: "New York, NY", url: null },
    ]);
    expect(references).toEqual([
      { type: "Book", title: "Test Book", detail: "page 12", url: null },
      {
        type: "Video",
        title: "Test Channel",
        detail: null,
        url: "https://www.youtube.com/watch?v=def456&t=30s",
      },
    ]);
  });

  it("keeps Indexotica's own steps for videos and links to the video", () => {
    const { steps, references } = find("indexotica-channel-drink");
    expect(steps).toEqual(["Stir and strain."]);
    expect(references[0].url).toBe("https://www.youtube.com/watch?v=abc123");
  });
});

describe("garnish from instructions", () => {
  it.each([
    ["Garnish with the lime wedge.", "Lime wedge"],
    ["Pour into a mug and garnish with mint, an orchid, and a lime wheel.", "Mint, orchid, and lime wheel"],
    ["Garnish with 6 lime wheels and serve with a ladle and punch glasses.", "6 lime wheels"],
    ["Garnish with a pineapple fan (thin-sliced half moon).", "Pineapple fan"],
    ["Express the lemon twist over the drink, then place it in the drink.", "Lemon twist"],
    ["Express the lemon twist over the drink and discard.", "Lemon twist (expressed, then discarded)"],
    ["Garnish with a mint bouquet and dust the top of the drink with powdered sugar.", "Mint bouquet; powdered sugar"],
    ["Grate some nutmeg over the top of the drink.", "Grated nutmeg"],
    ["Lime wheel for garnish.", "Lime wheel"],
    ["Strain into a coupe. No garnish.", "None"],
    ["Shake with ice, then strain into a coupe.", null],
    ["Garnish as desired.", null],
  ])("reads %j as %j", (sentence, garnish) => {
    expect(findGarnish([sentence])).toBe(garnish);
  });
});

describe("update report", () => {
  it("finds nothing when the catalogs match", () => {
    const report = formatReport(compareCatalogs(buildCatalogs(source), buildCatalogs(source)));
    expect(report).toMatch(/^Recipes added: 0$/m);
    expect(report).not.toContain("  - ");
  });

  it("reports added, removed and changed recipes, ingredients and substitutes", () => {
    const before = buildCatalogs(source);
    const after = buildCatalogs(source);
    const [sour, tonic] = after.cocktails.recipes;
    sour.glass = "Rocks";
    delete sour.ingredients[0].substitutes;
    after.cocktails.recipes = [sour, { ...tonic, id: "new-tonic" }];
    after.ingredients.ingredients = after.ingredients.ingredients.filter(
      ({ normalizedName }) => normalizedName !== "tonic",
    );

    expect(compareCatalogs(before, after)).toEqual({
      addedRecipes: ["new-tonic"],
      removedRecipes: ["test-tonic"],
      changedRecipes: [{ id: "test-sour", fields: ["ingredients", "glass"] }],
      addedIngredients: [],
      removedIngredients: ["tonic"],
      substitutes: [{ id: "test-sour", added: [], removed: ["gin for tequila"] }],
    });
  });
});
