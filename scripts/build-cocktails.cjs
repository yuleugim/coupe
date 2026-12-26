#!/usr/bin/env node

const fs = require("node:fs");
const path = require("node:path");
const { buildIndexoticaRecipes, indexoticaSource } = require("./build-indexotica.cjs");
const { buildIngredientRecipes } = require("./build-ingredient-recipes.cjs");
const { barAssistant, indexotica } = require("./data-sources.cjs");
const { fetchSource } = require("./fetch-sources.cjs");
const { addGlassAndIce } = require("./ice.cjs");
const { addTastingNotes } = require("./tasting-notes.cjs");
const { movedPages, removedPages } = require("./iba-pages.json");
const { addFormerNames, mergeIngredients, setAsideOtherNames } = require("./merge-ingredients.cjs");

const defaultOutputDir = path.resolve(__dirname, "../src/data");
const unspecified = "Not specified";

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function normalize(value) {
  return String(value).trim().toLowerCase().replace(/\s+/g, " ");
}

function isWebUrl(value) {
  return URL.canParse(value) && /^https?:$/.test(new URL(value).protocol);
}

function option(name) {
  const index = process.argv.indexOf(name);
  if (index === -1) return null;
  if (index + 1 >= process.argv.length) {
    throw new Error(`${name} requires a path`);
  }
  return process.argv[index + 1];
}

function loadRecords(dir) {
  if (!fs.existsSync(dir)) {
    throw new Error(`Bar Assistant data folder not found: ${dir}`);
  }
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(dir, entry.name, "data.json"))
    .filter((file) => fs.existsSync(file))
    .map(readJson);
}

function directSourceUrl(id) {
  return `https://github.com/bar-assistant/data/blob/v5/data/cocktails/${encodeURIComponent(id)}/data.json`;
}

// Where the recipe was published. Bar Assistant's source is a link or free text.
function buildReferences({ source }) {
  const text = typeof source === "string" ? source.trim() : "";
  // Bar Assistant's own placeholder for a recipe that was typed in.
  if (!text || text === "Raw text input") return [];
  if (!isWebUrl(text)) return [{ type: "Source", title: text, detail: null, url: null }];
  const site = new URL(text).hostname.replace(/^www\./, "");
  return [
    {
      type: site === "youtube.com" ? "Video" : "Website",
      title: site === "iba-world.com" ? "IBA" : site,
      detail: null,
      // A page that is gone still gets the credit, without a link.
      url: removedPages.includes(text) ? null : (movedPages[text] ?? text)
    }
  ];
}

// Who made the drink.
function buildAttributions({ author, origin_bar: bar }) {
  return [
    ["Created by", author],
    ["Bar", bar]
  ]
    .filter(([, name]) => typeof name === "string" && name.trim())
    .map(([role, name]) => ({ role, name: name.trim(), location: null, url: null }));
}

// A few descriptions use Markdown bold, which the app would show as asterisks.
function cleanDescription(description) {
  if (typeof description !== "string") return null;
  return description.replace(/\r\n/g, "\n").replaceAll("**", "").trim() || null;
}

function parseSteps(instructions) {
  const steps = instructions
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.replace(/^\d+[.)]\s*/, "").replace(/^[-*]\s*/, ""));
  return steps.length > 0 ? steps : [instructions.trim()];
}

function ingredientName(definitions, id, fallbackName) {
  const definition = definitions.get(id);
  return definition?.name || fallbackName || id;
}

function buildIngredient(definitions, ingredient) {
  const definition = definitions.get(ingredient._id);
  if (!definition) {
    throw new Error(`Missing ingredient definition: ${ingredient._id}`);
  }

  const name = ingredient.name || definition.name;
  const optional = ingredient.optional === true;
  let amount = ingredient.amount;
  let unit = ingredient.units;
  let note = ingredient.note ?? null;

  if (typeof amount !== "number" || amount <= 0) {
    if (amount !== null || unit != null) {
      const sourceAmount = amount == null ? "not specified" : String(amount);
      const sourceUnit = unit ? ` ${unit}` : "";
      const amountNote = `Source amount was ${sourceAmount}${sourceUnit}; treated as unspecified.`;
      note = note ? `${note}; ${amountNote}` : amountNote;
    }
    amount = null;
    unit = null;
  } else if (!unit) {
    unit = definition.units || null;
  }

  if (amount !== null && !unit) {
    throw new Error(`Missing unit for ${ingredient._id} in ${ingredient.name || definition.name}`);
  }

  const aliases = [];
  if (ingredient._id !== normalize(name)) aliases.push(ingredient._id);
  if (Array.isArray(definition.aliases)) {
    for (const alias of definition.aliases) {
      if (typeof alias === "string" && alias.trim()) aliases.push(normalize(alias));
    }
  }

  const substitutes = (Array.isArray(ingredient.substitutes) ? ingredient.substitutes : [])
    .map((substitute) => normalize(ingredientName(definitions, substitute._id, substitute.name)))
    .filter(Boolean);

  const result = {
    name,
    normalizedName: normalize(name),
    aliases: [...new Set(aliases)],
    amount,
    unit,
    required: !optional,
    optional,
    // Upstream ingredient records do not identify garnish ingredients. The
    // recipe-level garnish text is retained separately.
    garnish: false,
    note
  };
  if (substitutes.length > 0) result.substitutes = substitutes;
  return result;
}

function buildRecipe(definitions, recipe) {
  const directUrl = directSourceUrl(recipe._id);
  const ingredients = [...(recipe.ingredients || [])]
    .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
    .map((ingredient) => buildIngredient(definitions, ingredient));

  const description = cleanDescription(recipe.description);
  return {
    id: recipe._id,
    name: recipe.name,
    ...(description && { description }),
    ingredients,
    method: recipe.method || unspecified,
    steps: parseSteps(recipe.instructions),
    glass: recipe.glass || unspecified,
    garnish: recipe.garnish || unspecified,
    tags: Array.isArray(recipe.tags) ? recipe.tags : [],
    attributions: buildAttributions(recipe),
    references: buildReferences(recipe),
    source: {
      id: "bar-assistant-data",
      name: "Bar Assistant data",
      url: directUrl,
      attribution: "Recipe data from Bar Assistant (MIT).",
      reuseNote: "Seeded from the v5 data; images omitted."
    }
  };
}

const barAssistantSource = {
  id: "bar-assistant-data",
  name: "Bar Assistant data",
  url: "https://github.com/bar-assistant/data/tree/v5/data/cocktails",
  license: "MIT",
  licenseUrl: "https://github.com/bar-assistant/data/blob/v5/LICENSE",
  copyright: "Copyright (c) 2026 Bar Assistant",
  attribution: "Recipe data from Bar Assistant; original recipe sources are linked by each recipe.",
  reuseNote: "MIT-licensed JSON seed; images omitted.",
  licenseNoticeFile: "bar-assistant-LICENSE.txt"
};

function compareText(a, b) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

// The app saves an ingredient's label, so the label must normalize to its key.
// Among labels that do, take the most common one, then the first alphabetically.
function chooseName(normalizedName, nameCounts) {
  const candidates = [...nameCounts]
    .filter(([name]) => normalize(name) === normalizedName)
    .sort(([nameA, countA], [nameB, countB]) => countB - countA || compareText(nameA, nameB));
  if (candidates.length === 0) {
    throw new Error(`No display name matches ingredient: ${normalizedName}`);
  }
  return candidates[0][0];
}

function buildIngredientCatalog(recipes) {
  const records = new Map();
  for (const ingredient of recipes.flatMap((recipe) => recipe.ingredients)) {
    const key = ingredient.normalizedName;
    const record = records.get(key) ?? {
      nameCounts: new Map(),
      aliases: new Set(),
      substitutes: new Set()
    };
    records.set(key, record);
    record.nameCounts.set(ingredient.name, (record.nameCounts.get(ingredient.name) ?? 0) + 1);
    for (const alias of [ingredient.name, ...ingredient.aliases].map(normalize)) {
      if (alias && alias !== key) record.aliases.add(alias);
    }
    for (const substitute of ingredient.substitutes ?? []) {
      record.substitutes.add(normalize(substitute));
    }
  }

  const ingredients = [...records]
    .sort(([a], [b]) => compareText(a, b))
    .map(([normalizedName, record]) => ({
      name: chooseName(normalizedName, record.nameCounts),
      normalizedName,
      aliases: [...record.aliases].sort(compareText),
      // Merged from every recipe, so only good for search. Matching must use the
      // substitutes on the recipe being checked.
      substituteSearchTerms: [...record.substitutes].sort(compareText)
    }));
  return { version: 1, ingredients };
}

// Everything the app reads, from the folders of both sources.
function buildAll(barAssistantDir, indexoticaDir) {
  const catalogs = buildCatalogs(barAssistantDir, indexoticaDir);
  const folders = { "bar-assistant": barAssistantDir, indexotica: indexoticaDir };
  return {
    ...catalogs,
    ingredientRecipes: buildIngredientRecipes(folders, catalogs.ingredients)
  };
}

// Without an Indexotica folder, the catalogs hold only the Bar Assistant recipes.
function buildCatalogs(sourceDir, indexoticaDir = null) {
  const definitions = new Map(
    loadRecords(path.join(sourceDir, "data", "ingredients")).map((definition) => [
      definition._id,
      definition
    ])
  );
  const upstreamRecipes = loadRecords(path.join(sourceDir, "data", "cocktails"));
  upstreamRecipes.sort((a, b) => a._id.localeCompare(b._id, "en"));

  const ids = new Set();
  for (const { _id } of upstreamRecipes) {
    if (ids.has(_id)) throw new Error(`Duplicate upstream recipe id: ${_id}`);
    ids.add(_id);
  }

  const recipes = upstreamRecipes.map((recipe) => buildRecipe(definitions, recipe));
  const sources = [barAssistantSource];
  if (indexoticaDir) {
    const { ingredients } = buildIngredientCatalog(recipes);
    recipes.push(...buildIndexoticaRecipes(indexoticaDir, recipes, ingredients));
    sources.push(indexoticaSource);
  }
  const merged = setAsideOtherNames(mergeIngredients(recipes)).map(addGlassAndIce).map(addTastingNotes);
  const catalog = buildIngredientCatalog(merged);
  return {
    cocktails: { version: 1, recipes: merged, sources },
    ingredients: { ...catalog, ingredients: addFormerNames(catalog.ingredients) }
  };
}

// All files are written in full before any replaces the current version.
function writeCatalogs(catalogs, outputDir) {
  const files = [
    [path.join(outputDir, "cocktails.json"), catalogs.cocktails],
    [path.join(outputDir, "ingredients.json"), catalogs.ingredients]
  ];
  if (catalogs.ingredientRecipes) {
    files.push([path.join(outputDir, "ingredient-recipes.json"), catalogs.ingredientRecipes]);
  }
  for (const [file, data] of files) {
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(data, null, 2) + "\n");
  }
  for (const [file] of files) fs.renameSync(`${file}.tmp`, file);
}

function main() {
  const findSource = (source) =>
    option(`--${source.id}`) || process.env[source.folderVariable] || fetchSource(source);
  const outputDir = option("--output-dir") || defaultOutputDir;
  const catalogs = buildAll(findSource(barAssistant), findSource(indexotica));
  writeCatalogs(catalogs, outputDir);

  const { recipes } = catalogs.cocktails;
  const countUnspecified = (field) =>
    recipes.filter((recipe) => recipe[field] === unspecified).length;
  console.log(
    `Wrote ${recipes.length} recipes and ${catalogs.ingredients.ingredients.length} ingredients to ${outputDir}`
  );
  console.log(
    `Recipes without a listed glass: ${countUnspecified("glass")}, method: ${countUnspecified("method")}, garnish: ${countUnspecified("garnish")}`
  );
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`Could not build the catalogs: ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { buildAll, buildCatalogs, writeCatalogs };
