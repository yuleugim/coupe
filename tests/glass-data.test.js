import { describe, expect, it } from "vitest";
import { addGlass, deductions, findGlass } from "../scripts/glass.cjs";
import cocktailsFile from "../src/data/cocktails.json";
import { glassIcons } from "../src/components/RecipeIcon";

const { recipes } = cocktailsFile;
const find = (id) => recipes.find((recipe) => recipe.id === id);

describe("the glass a recipe's steps name", () => {
  const read = (steps, ice) => findGlass({ steps: [steps].flat(), ice });

  it.each([
    ["Strain into a chilled rocks glass.", "Lowball"],
    ["Pre-chill an Old-fashioned glass.", "Lowball"],
    ["Strain into an ice-filled tumbler glass.", "Lowball"],
    ["Coat the rim of a tall glass with celery salt.", "Highball"],
    ["Pour into a thin tall tumbler.", "Highball"],
    ["Strain into a Martini glass.", "Cocktail"],
    ["Double-strain into Nick & Nora glass.", "Nick and Nora"],
    ["Pour into a tiki mug.", "Tiki"],
    ["To a tempered mug, add the batter.", "Glass mug"],
  ])("reads %j as %s", (steps, glass) => {
    expect(read(steps)).toBe(glass);
  });

  it("doesn't take what the drink is mixed in for its glass", () => {
    expect(read("Stir in a mixing glass. Strain into a chilled glass.")).toBeNull();
    expect(read("Shake in a cocktail shaker. Strain into the glass.")).toBeNull();
  });

  it("leaves out how to make a side or an ingredient", () => {
    expect(read(["Strain into the glass.", "### Prairie Oyster", "Serve in a tall glass."])).toBeNull();
    expect(read(["Strain into the glass.", "Ginger SyrupHeat the sugar in a mug."])).toBeNull();
  });

  it("uses the first of two, unless the ice points to the other", () => {
    expect(read("Strain into a coupe or cocktail glass.")).toBe("Coupe");
    expect(read("Strain into a coupe or rocks glass over a large ice cube.", "large")).toBe("Lowball");
  });
});

describe("glasses in the catalog", () => {
  it("keeps the glass a source gives", () => {
    expect(addGlass({ glass: "Highball", steps: ["Strain into a coupe."] }).glass).toBe("Highball");
  });

  it.each([
    ["sawyer", "Lowball", undefined],
    ["fitzgerald", "Lowball", "cubes"],
    ["first-frost", "Lowball", "large"],
    ["maria-mole", "Cocktail", undefined],
    ["electric-current-fizz", "Highball", undefined],
    // Deduced
    ["scorpion-reef", "Collins", "crushed"],
    ["el-abuelo", "Lowball", "large"],
    ["amaro-daiquiri", "Coupe", undefined],
    ["charles-dickens-punch", "Punch", undefined],
    // Without a clue
    ["shaken-hands", "Not specified", undefined],
    ["the-flatliner", "Not specified", undefined],
  ])("has %s in %s with ice %s", (id, glass, ice) => {
    expect([find(id).glass, find(id).ice]).toEqual([glass, ice]);
  });

  it("only has glasses that Coupe can draw", () => {
    const glasses = new Set(recipes.map(({ glass }) => glass));
    glasses.delete("Not specified");
    expect([...glasses].filter((glass) => !glassIcons[glass])).toEqual([]);
  });

  it.each(deductions.map((deduction, index) => [index, deduction]))(
    "deduces what at least 7 in 10 similar recipes have (%i)",
    (_, { glass, applies }) => {
      const tall = ["Collins", "Highball", "Pilsner"];
      const accepted = glass === "Collins" ? tall : [glass];
      const similar = recipes.filter((recipe) => recipe.glass !== "Not specified" && applies(recipe));
      expect(similar.filter((recipe) => accepted.includes(recipe.glass)).length / similar.length).toBeGreaterThanOrEqual(0.7);
    },
  );
});
