import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { cocktails, tastingNoteNames } from "../src/lib/recipes";
import { buildCatalogs } from "../scripts/build-cocktails.cjs";
import { addTastingNotes, estimateNotes, noteNames } from "../scripts/tasting-notes.cjs";

const drink = (...parts) =>
  parts.map(([normalizedName, amount, unit, optional = false]) => ({
    normalizedName,
    amount,
    unit,
    optional,
  }));

describe("estimated tasting notes", () => {
  it("doesn't call a sour sweet, because its citrus balances the syrup", () => {
    const sour = drink(["light rum", 2, "oz"], ["lime juice", 1, "oz"], ["simple syrup", 0.75, "oz"]);
    expect(estimateNotes(sour)).toEqual(["Citrusy"]);
  });

  it("calls a drink sweet when it has a lot of sweetener for its size", () => {
    expect(estimateNotes(drink(["vodka", 1, "oz"], ["simple syrup", 1, "oz"]))).toContain("Sweet");
    expect(estimateNotes(drink(["vodka", 2, "oz"], ["simple syrup", 1, "tsp"]))).not.toContain("Sweet");
  });

  it("calls a drink boozy only when it is nearly all spirits", () => {
    const strong = [["bourbon whiskey", 2, "oz"], ["simple syrup", 1, "tsp"]];
    expect(estimateNotes(drink(...strong))).toContain("Boozy");
    expect(estimateNotes(drink(...strong, ["club soda", 4, "oz"]))).not.toContain("Boozy");
  });

  it("goes by amounts, and the same drink made for a group tastes the same", () => {
    const base = [["tequila blanco", 2, "oz"], ["lime juice", 1, "oz"]];
    expect(estimateNotes(drink(...base, ["mezcal", 1, "oz"]))).toContain("Smoky");
    expect(estimateNotes(drink(...base, ["mezcal", 1, "tsp"]))).not.toContain("Smoky");
    const batch = base.map(([name, amount, unit]) => [name, amount * 10, unit]);
    expect(estimateNotes(drink(...batch))).toEqual(estimateNotes(drink(...base)));
  });

  it("reads names by whole words and ignores accents", () => {
    expect(estimateNotes(drink(["pineapple juice", 2, "oz"]))).toEqual(["Tropical"]);
    expect(estimateNotes(drink(["malört", 2, "oz"]))[0]).toBe("Bitter");
    expect(estimateNotes(drink(["ginger beer", 4, "oz"]))).toEqual(["Spicy"]);
  });

  it("leaves out optional ingredients", () => {
    expect(estimateNotes(drink(["vodka", 2, "oz"], ["cream", 2, "oz", true]))).toEqual(["Boozy"]);
  });
});

describe("tasting notes from the source", () => {
  it("keeps them first, fills up to three, and leaves other tags alone", () => {
    const recipe = addTastingNotes({
      tags: ["IBA Cocktail", "Smokey", "Sour"],
      ingredients: drink(["mezcal", 1, "oz"], ["pineapple juice", 2, "oz"], ["campari", 1, "oz"]),
    });
    expect(recipe.tags).toEqual(["IBA Cocktail"]);
    expect(recipe.tastingNotes).toHaveLength(3);
    expect(recipe.tastingNotes.slice(0, 2)).toEqual([
      { name: "Smoky", estimated: false },
      { name: "Citrusy", estimated: false },
    ]);
    expect(recipe.tastingNotes[2].estimated).toBe(true);
  });

  it("are part of building the catalog", () => {
    const [sour] = buildCatalogs(resolve("tests/fixtures/bar-assistant")).cocktails.recipes;
    expect(sour.tags).toEqual([]);
    expect(sour.tastingNotes[0]).toEqual({ name: "Citrusy", estimated: false });
  });
});

describe("the catalog's tasting notes", () => {
  it("exist for every recipe and use only known notes", () => {
    expect(cocktails.filter(({ tastingNotes }) => tastingNotes.length === 0).map(({ name }) => name)).toEqual([]);
    const used = new Set(cocktails.flatMap(({ tastingNotes }) => tastingNotes.map(({ name }) => name)));
    expect([...used].sort()).toEqual([...noteNames].sort());
    expect(tastingNoteNames).toEqual(noteNames);
  });

  // Measured when the rule was written: 74%. A change that lowers it is worth a look.
  it("mostly agree with the source where it gives at least two", () => {
    let guessed = 0;
    let agreed = 0;
    for (const { ingredients, tastingNotes } of cocktails) {
      const given = tastingNotes.filter(({ estimated }) => !estimated).map(({ name }) => name);
      if (given.length < 2) continue;
      const guesses = estimateNotes(ingredients).filter((name) => name !== "Boozy");
      guessed += guesses.length;
      agreed += guesses.filter((name) => given.includes(name)).length;
    }
    expect(agreed / guessed).toBeGreaterThan(0.7);
  });
});

describe("tasting note colors", () => {
  const css = readFileSync(resolve("src/styles.css"), "utf8");

  // From the OKLab definition, https://bottosson.github.io/posts/oklab/
  function toLinearRgb(lightness, chroma, hue) {
    const a = chroma * Math.cos((hue * Math.PI) / 180);
    const b = chroma * Math.sin((hue * Math.PI) / 180);
    const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ].map((value) => Math.min(1, Math.max(0, value)));
  }
  const toSrgb = (value) =>
    value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055;
  const toLinear = (value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  const luminance = ([red, green, blue]) => 0.2126 * red + 0.7152 * green + 0.0722 * blue;

  // The card behind the notes. Cyberpunk's is nearly opaque over a darker page.
  it.each([
    ["light", "#f6f1eb"],
    ["dark", "#2a1d14"],
    ["cyberpunk", "#0d1421"],
  ])("are readable in %s", (theme, surface) => {
    const strength = theme === "cyberpunk" ? 1 : 0.7;
    expect(css).toContain(`--note-strength: ${strength};`);
    const blocks = [...css.matchAll(new RegExp(`\\[data-theme="${theme}"\\] \\{([\\s\\S]*?)\\n\\}`, "g"))];
    const lightness = Number(blocks.at(-1)[1].match(/--note-lightness: ([\d.]+);/)[1]);
    const card = [1, 3, 5].map((start) => parseInt(surface.slice(start, start + 2), 16) / 255);

    for (const name of noteNames) {
      const color = css.match(
        new RegExp(`\\[data-note="${name}"\\] \\{ --note-hue: ([\\d.]+); --note-chroma: ([\\d.]+); \\}`),
      );
      expect(color, `${name} has a color`).not.toBeNull();
      const text = toLinearRgb(lightness, Number(color[2]) * strength, Number(color[1]));
      const background = card.map((value, index) => toLinear(value * 0.89 + toSrgb(text[index]) * 0.11));
      const [high, low] = [luminance(text), luminance(background)].sort((x, y) => y - x);
      expect((high + 0.05) / (low + 0.05), `${name} in ${theme}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
