import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildCatalogs, writeCatalogs } from "../scripts/build-cocktails.cjs";
import { compareCatalogs, formatReport } from "../scripts/compare-catalogs.cjs";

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
      note: "Listed as Test Bottle No. 5",
    });
    expect(melon.name).toBe("Melon liqueur");
    expect(seltzer).toMatchObject({ name: "Club soda", amount: null, unit: null });
    expect(ingredients.ingredients.find(({ name }) => name === "Gin").aliases).toEqual([
      "dry gin",
      "test bottle no. 5",
    ]);
  });

  it("writes its own steps for book recipes and credits the book", () => {
    const { steps, source: credit } = find("indexotica-melon-fizz");
    expect(steps).toEqual([
      "Shake everything except the Club soda with ice.",
      "Strain into a highball glass over ice.",
      "Top with the Club soda.",
    ]);
    expect(credit.attribution).toContain("Test Book, page 12; created by Test Author");
  });

  it("keeps Indexotica's own steps for videos and links to the video", () => {
    const { steps, source: credit } = find("indexotica-channel-drink");
    expect(steps).toEqual(["Stir and strain."]);
    expect(credit.recipeUrl).toBe("https://www.youtube.com/watch?v=abc123");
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
