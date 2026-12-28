import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { build, buildCatalogs } from "../scripts/build-data.cjs";
import { methods, readData } from "../scripts/recipe-files.cjs";
import { glassIcons, preparationIcons } from "../src/components/RecipeIcon";
import cocktailsFile from "../src/data/cocktails.json";
import ingredientsFile from "../src/data/ingredients.json";
import { fizz, makeDataFolder, sour } from "./helpers/dataFolder.js";

const folders = [];
const makeFolder = (options) => {
  const dir = makeDataFolder(options);
  folders.push(dir);
  return dir;
};
afterEach(() => {
  for (const dir of folders.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

const buildFolder = (options) => buildCatalogs(readData(makeFolder(options)));

describe("building the recipe data", () => {
  it("fills in what a recipe file leaves out", () => {
    const [recipe] = buildFolder().cocktails.recipes;
    expect(recipe).toMatchObject({
      id: "test-sour",
      glass: "Not specified",
      garnish: "Not specified",
      ice: "cubes",
      tags: ["IBA Cocktail"],
      attributions: [],
      references: [],
      source: {
        name: "Bar Assistant data",
        url: "https://github.com/bar-assistant/data/blob/v5/data/cocktails/test-sour/data.json",
        attribution: "Recipe data from Bar Assistant (MIT).",
      },
    });
    expect(recipe.ingredients).toEqual([
      {
        name: "Gin", normalizedName: "gin", aliases: [], amount: 60, unit: "ml",
        required: true, optional: false, garnish: false, note: null, substitutes: ["vodka"],
      },
      {
        name: "Triple Sec", normalizedName: "triple sec", variant: "Cointreau", aliases: ["cointreau"],
        amount: 30, unit: "ml", required: true, optional: false, garnish: false, note: null,
      },
      {
        name: "Lime juice", normalizedName: "lime juice", aliases: ["lime-juice"], amount: null, unit: null,
        required: false, optional: true, garnish: false, note: null,
      },
    ]);
  });

  it("works out the ice, link, and credit of an Indexotica recipe", () => {
    const recipe = buildFolder().cocktails.recipes[1];
    expect(recipe).toMatchObject({ servedOn: "Over crushed ice", ice: "crushed", servings: 4 });
    expect(recipe.source.url).toMatch(/\/recipes\/book\/Sours%2C%20etc\/test-fizz\.json$/);
    expect(recipe.source.reuseNote).toBe(
      "Steps were generated from the listed method and glass, and checked with the book. The source doesn't name a garnish.",
    );
    expect(recipe.references).toEqual([{ type: "Book", title: "Test Book", detail: "page 12", url: null }]);
  });

  it.each([
    ["rewrittenSteps", "Steps were written by Coupe from the original instructions."],
    ["sourcedSteps", "Steps were written by Coupe from the recipe's source."],
  ])("says when Coupe wrote the steps, with %s", (key, note) => {
    const { generatedSteps, checkedWith, ...source } = fizz.source;
    const recipes = {
      "indexotica-test-fizz": { ...fizz, garnish: "Mint sprig", source: { ...source, [key]: true } },
    };
    expect(buildFolder({ recipes }).cocktails.recipes[1].source.reuseNote).toBe(note);
  });

  it("sends people to the video when a recipe has no steps", () => {
    const { steps, ...rest } = fizz;
    const { generatedSteps, checkedWith, ...source } = fizz.source;
    const video = { type: "Video", title: "Test Channel", url: "https://www.youtube.com/watch?v=test&t=75s" };
    const build = (changes) =>
      buildFolder({ recipes: { "indexotica-test-fizz": { ...rest, source, references: [video], ...changes } } });

    const recipe = build({ garnish: "Mint sprig" }).cocktails.recipes[1];
    expect(recipe.steps).toEqual([]);
    expect(recipe.source.reuseNote).toBe("Preparation, glass, and ice are from Indexotica.");
    expect(() => build({ references: fizz.references })).toThrow('has no "steps", and no video to watch instead');
    expect(() => build({ source: fizz.source })).toThrow('has "generatedSteps" but no "steps"');
  });

  it("refuses steps marked as both generated and rewritten", () => {
    const recipes = { "indexotica-test-fizz": { ...fizz, source: { ...fizz.source, rewrittenSteps: true } } };
    expect(() => buildFolder({ recipes })).toThrow('can\'t have both "generatedSteps" and "rewrittenSteps"');
  });

  it("refuses steps that weren't checked with a book or video", () => {
    const { checkedWith, ...unchecked } = fizz.source;
    const { generatedSteps, ...copied } = unchecked;
    const build = (changes, options) =>
      buildFolder({ recipes: { "indexotica-test-fizz": { ...fizz, ...changes } }, ...options });
    const noOriginalSteps = ["indexotica-test-fizz"];

    expect(() => build({ source: unchecked })).toThrow('has "generatedSteps" but no "checkedWith"');
    expect(() => build({ source: { ...fizz.source, checkedWith: "Video" } })).toThrow('has no Video in "references"');
    expect(() => build({ source: { ...copied, sourcedSteps: true }, references: undefined })).toThrow(
      'has "sourcedSteps" but no book, video, or website',
    );
    expect(() => build({ source: copied }, { noOriginalSteps })).toThrow("the original has no steps");
    expect(() => build({ source: { ...copied, rewrittenSteps: true } }, { noOriginalSteps })).toThrow(
      "the original has no steps",
    );
    expect(() => build({}, { noOriginalSteps })).not.toThrow();
  });

  it("draws no ice in a warm drink", () => {
    const recipe = buildFolder({ recipes: { "indexotica-test-fizz": { ...fizz, servedOn: "Warm" } } }).cocktails.recipes[1];
    expect(recipe.servedOn).toBe("Warm");
    expect(recipe.ice).toBeUndefined();
  });

  it("keeps the tasting notes in the file first, and estimates the rest", () => {
    const { tastingNotes } = buildFolder().cocktails.recipes[0];
    expect(tastingNotes[0]).toEqual({ name: "Savory", estimated: false });
    expect(tastingNotes.slice(1).every(({ estimated }) => estimated)).toBe(true);
  });

  it("says when Coupe changed a recipe", () => {
    const changedByCoupe = "2026-12-26";
    const [recipe, other] = buildFolder({ recipes: { "test-sour": { ...sour, changedByCoupe } } }).cocktails.recipes;
    expect(recipe.source.changedByCoupe).toBe(changedByCoupe);
    expect(other.source).not.toHaveProperty("changedByCoupe");
  });

  it("lists every name an ingredient is found by, apart from its substitutes", () => {
    expect(buildFolder().ingredients.ingredients).toEqual([
      { name: "Gin", normalizedName: "gin", aliases: ["test bottle no. 5"], substituteSearchTerms: ["vodka"] },
      { name: "Lime juice", normalizedName: "lime juice", aliases: ["fresh lime", "lime-juice"], substituteSearchTerms: [] },
      {
        name: "Triple Sec", normalizedName: "triple sec", aliases: ["cointreau"],
        substituteSearchTerms: [], formerNames: ["Cointreau"],
      },
    ]);
  });

  it("refuses one name for two ingredients", () => {
    const ingredients = [{ name: "Gin", variant: "Cointreau", amount: 1, unit: "oz" }, ...fizz.ingredients];
    expect(() => buildFolder({ recipes: { "indexotica-test-fizz": { ...fizz, ingredients } } })).toThrow(
      '"cointreau" is used for two ingredients: gin and triple sec',
    );
  });

  it("reports what changed since the last build, and leaves the files alone after a mistake", () => {
    const outputDir = path.join(makeFolder(), "built");
    const lines = [];
    const run = (recipe) =>
      build({ dataDir: makeFolder({ recipes: { "test-sour": recipe } }), outputDir, log: (line) => lines.push(line) });
    run(sour);
    run(sour);
    run({ ...sour, glass: "Coupe" });
    expect(lines).toEqual([
      "Built 2 recipes and 3 ingredients",
      "Up to date: 2 recipes and 3 ingredients",
      "Recipes changed: 1\n  - test-sour: glass",
      "Built 2 recipes and 3 ingredients",
    ]);
    const before = fs.readFileSync(path.join(outputDir, "cocktails.json"), "utf8");
    expect(() => run({ ...sour, glas: "Coupe" })).toThrow('unknown field "glas"');
    expect(fs.readFileSync(path.join(outputDir, "cocktails.json"), "utf8")).toBe(before);
  });
});

describe("the mistakes it finds in a recipe file", () => {
  const problemsWith = (recipe, id = "test-sour") => {
    try {
      readData(makeFolder({ recipes: { [id]: recipe } }));
      return "";
    } catch (error) {
      return error.message;
    }
  };
  const withIngredient = (ingredient) => ({ ...sour, ingredients: [...sour.ingredients, ingredient] });

  it("accepts a correct one", () => {
    expect(problemsWith(sour)).toBe("");
  });

  it.each([
    ["a misspelled field", { ...sour, garnsh: "Mint" }, 'has an unknown field "garnsh"'],
    ["a missing field", { ...sour, steps: undefined }, 'has no "steps"'],
    ["broken JSON", "{", "recipes/test-sour.json: "],
    ["an unknown method", { ...sour, method: "Shaken" }, 'has an invalid "method": "Shaken"'],
    ["an unknown ice", { ...sour, ice: "cube" }, 'has an invalid "ice"'],
    ["ice given twice", { ...sour, servedOn: "Over ice cubes" }, 'both "servedOn" and "ice"'],
    ["an unknown tasting note", { ...sour, tastingNotes: ["Sour"] }, 'has an invalid "tastingNotes"'],
    ["a source that isn't listed", { ...sour, source: { id: "blog", file: "x" } }, 'source "blog" isn\'t in data/sources.json'],
    ["a date written another way", { ...sour, changedByCoupe: "December 26, 2026" }, 'has an invalid "changedByCoupe"'],
    ["a link that isn't one", { ...sour, references: [{ type: "Website", title: "x", url: "x" }] }, 'references 1 has an invalid "url"'],
    ["a new ingredient", withIngredient({ name: "Lime jiuce" }), "ingredients 4 (Lime jiuce) isn't in data/ingredients.json"],
    ["other capitals", withIngredient({ name: "gin" }), 'is written "Gin"'],
    ["a brand as the ingredient", withIngredient({ name: "Cointreau" }), 'is listed as "Triple Sec"'],
    ["another name as a version", withIngredient({ name: "Lime juice", variant: "Fresh lime" }), 'goes in "sourceName"'],
    ["an amount without a unit", withIngredient({ name: "Gin", amount: 2 }), 'needs both "amount" and "unit"'],
    ["an amount of zero", withIngredient({ name: "Gin", amount: 0, unit: "oz" }), 'has an invalid "amount": 0'],
  ])("finds %s", (_, recipe, problem) => {
    expect(problemsWith(recipe)).toContain(problem);
  });

  it("finds a file name that can't be an id, and an ingredient that no recipe uses", () => {
    expect(problemsWith(sour, "Test Sour")).toContain("must be named with lowercase letters");
    const list = [{ name: "Gin" }, { name: "Lime juice" }, { name: "Triple Sec" }, { name: "Rum" }];
    expect(() => readData(makeFolder({ list }))).toThrow('no recipe uses "Rum"');
  });

  it("lists every mistake at once", () => {
    expect(problemsWith({ ...sour, method: "x", ice: "x" })).toMatch(/^2 problem\(s\)/);
  });
});

describe("Coupe's own data", () => {
  const { recipes } = cocktailsFile;
  const find = (id) => recipes.find((recipe) => recipe.id === id);

  it("passes the checks of the built catalogs", () => {
    const output = execFileSync(process.execPath, ["scripts/validate-cocktails.cjs"], { encoding: "utf8" });
    expect(output).toContain("checks passed");
  });

  it("only has glasses that Coupe can draw", () => {
    const glasses = new Set(recipes.map(({ glass }) => glass));
    glasses.delete("Not specified");
    expect([...glasses].filter((glass) => !glassIcons[glass])).toEqual([]);
  });

  it("has a preparation for every recipe, and a drawing of each", () => {
    expect(recipes.filter(({ method }) => !methods.includes(method)).map(({ id }) => id)).toEqual([]);
    expect(Object.keys(preparationIcons).sort()).toEqual([...methods].sort());
  });

  it("has the ice of well-known drinks", () => {
    const ids = ["daiquiri", "negroni", "oaxaca-old-fashioned", "bramble", "missionarys-downfall"];
    expect(ids.map((id) => find(id).ice)).toEqual([undefined, "cubes", "large", "crushed", "blended"]);
  });

  it("writes every accented letter as one character, so typing the name finds it", () => {
    const names = ingredientsFile.ingredients.flatMap(({ name, normalizedName }) => [name, normalizedName]);
    expect(names.filter((name) => name !== name.normalize("NFC"))).toEqual([]);
  });
});
