const fs = require("node:fs");
const path = require("node:path");
const homemade = require("./homemade-ingredients.json");

const fractions = { 0.25: "1/4", 0.5: "1/2", 0.75: "3/4" };
const units = { gram: "g", part: "part", unit: "" };

function readRecord(file, ingredient) {
  if (!fs.existsSync(file)) {
    throw new Error(`The source no longer has the recipe for ${ingredient}: ${file}`);
  }
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function describePart({ name, technique, quantity: { amount, unit } }) {
  const shownUnit = units[unit] ?? unit;
  const plural = shownUnit === "part" && amount !== 1 ? "parts" : shownUnit;
  const clarified = [technique].flat().some((entry) => entry?.technique === "clarification");
  const shownName = name.charAt(0).toLowerCase() + name.slice(1);
  return [fractions[amount] ?? amount, plural, clarified && "clarified", shownName]
    .filter(Boolean)
    .join(" ");
}

function fromIndexotica(dir, record, ingredient) {
  const relativePath = `packages/data/data/ingredients/${record}.json`;
  const { ingredients, instructions, refs = [] } = readRecord(path.join(dir, relativePath), ingredient);
  // Coupe doesn't copy the wording of books.
  const isBook = refs.some(({ type }) => type === "book");
  const video = refs.find(({ type }) => type === "youtube");
  return {
    parts: ingredients.map(describePart),
    steps: isBook ? undefined : instructions,
    credit: {
      name: "Indexotica (AGPL-3.0)",
      url: `https://github.com/sboudrias/cocktails/blob/main/${relativePath}`
    },
    ...(video && { video: `https://www.youtube.com/watch?v=${encodeURIComponent(video.videoId)}` })
  };
}

// Bar Assistant writes recipes inside descriptions, with the amounts as a list.
// Only the amounts are taken, because it doesn't say where the wording is from.
function fromBarAssistant(dir, record, ingredient) {
  const { description } = readRecord(
    path.join(dir, "data", "ingredients", record, "data.json"),
    ingredient
  );
  const parts = [...description.matchAll(/^- (.+)$/gm)].map(([, part]) =>
    part.trim().replace("ounce ounce", "ounce")
  );
  return {
    parts,
    credit: {
      name: "Bar Assistant (MIT)",
      url: `https://github.com/bar-assistant/data/blob/v5/data/ingredients/${record}/data.json`
    }
  };
}

const readers = {
  coupe: () => ({ parts: [], credit: { name: "Coupe", url: null } }),
  indexotica: fromIndexotica,
  "bar-assistant": fromBarAssistant
};

// `folders` holds the downloaded sources by id. What scripts/homemade-ingredients.json
// gives wins over the source.
function buildIngredientRecipes(folders, catalog, entries = homemade) {
  const known = new Set(catalog.ingredients.map(({ normalizedName }) => normalizedName));
  const recipes = Object.entries(entries).map(([ingredient, entry]) => {
    if (!known.has(ingredient)) {
      throw new Error(`scripts/homemade-ingredients.json names an unknown ingredient: ${ingredient}`);
    }
    const source = readers[entry.from](folders[entry.from], entry.record, ingredient);
    const parts = entry.parts ?? source.parts;
    const steps = entry.steps ?? source.steps ?? [];
    if (steps.length > 0 && parts.length === 0) {
      throw new Error(`The recipe for ${ingredient} has steps but no amounts`);
    }
    return {
      ingredient,
      summary: entry.summary,
      ...(entry.madeFrom && { madeFrom: entry.madeFrom }),
      ...(entry.richer && { richer: true }),
      // Without steps, the summary is the whole recipe.
      parts: steps.length > 0 ? parts : [],
      steps,
      notes: entry.notes ?? [],
      ...(entry.allergens && { allergens: entry.allergens }),
      credit: source.credit,
      ...(source.video && { video: source.video })
    };
  });
  return { version: 1, recipes };
}

module.exports = { buildIngredientRecipes };
