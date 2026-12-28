#!/usr/bin/env node

// Builds what the app reads, in src/data, from the files people edit, in data/.
const fs = require("node:fs");
const path = require("node:path");
const { compareCatalogs, formatReport } = require("./compare-catalogs.cjs");
const { normalize, usualAliases } = require("./ingredient-names.cjs");
const { iceByServing, readData } = require("./recipe-files.cjs");
const { addTastingNotes } = require("./tasting-notes.cjs");

const defaultOutputDir = path.resolve(__dirname, "../src/data");
const unspecified = "Not specified";
// What people and agents see. "Up" already means without ice, and some blended drinks use none.
const shorterServing = { "Up, without ice": "Up", "Blended with ice": "Blended" };
const fileNames = {
  cocktails: "cocktails.json",
  ingredients: "ingredients.json",
  ingredientRecipes: "ingredient-recipes.json"
};

function compareText(a, b) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function buildIngredient(ingredient, sourceId) {
  const { name, variant, sourceName, amount, unit, optional = false, note, substitutes, aliases = [] } = ingredient;
  return {
    name,
    normalizedName: normalize(name),
    ...(variant && { variant }),
    ...(sourceName && { sourceName }),
    aliases: [...new Set([...aliases, ...usualAliases(ingredient, sourceId)])],
    amount: amount ?? null,
    unit: unit ?? null,
    required: !optional,
    optional,
    garnish: false,
    note: note ?? null,
    ...(substitutes && { substitutes })
  };
}

function describeSteps({ generatedSteps, checkedWith, rewrittenSteps, sourcedSteps }) {
  if (generatedSteps) {
    return `Steps were generated from the listed method and glass, and checked with the ${checkedWith.toLowerCase()}.`;
  }
  if (rewrittenSteps) return "Steps were written by Coupe from the original instructions.";
  if (sourcedSteps) return "Steps were written by Coupe from the recipe's source.";
}

function buildSource({ source, steps, garnish, changedByCoupe }, sources) {
  const { id, name, fileUrl, recipeAttribution, recipeReuseNote } = sources.find(
    (candidate) => candidate.id === source.id
  );
  const stepsNote = steps ? describeSteps(source) : `Preparation, glass, and ice are from ${name}.`;
  return {
    id,
    name,
    url: fileUrl + source.file.split("/").map(encodeURIComponent).join("/"),
    attribution: recipeAttribution,
    reuseNote: stepsNote
      ? `${stepsNote}${garnish ? "" : " The source doesn't name a garnish."}`
      : recipeReuseNote,
    ...(changedByCoupe && { changedByCoupe })
  };
}

function buildRecipe(recipe, sources, byId) {
  const { id, name, version, sameAs, description, method, steps, glass, servedOn, servings, garnish, tags = [] } = recipe;
  const versionOf = sameAs ? (byId.get(sameAs).versionOf ?? sameAs) : recipe.versionOf;
  const ice = servedOn ? iceByServing[servedOn] : recipe.ice;
  const ingredients = recipe.ingredients.map((entry) => buildIngredient(entry, recipe.source.id));
  return {
    id,
    name,
    ...(version && { version }),
    ...(versionOf && { versionOf }),
    ...(sameAs && { sameAs }),
    ...(description && { description }),
    ingredients,
    method: method ?? unspecified,
    steps: steps ?? [],
    glass: glass ?? unspecified,
    ...(servedOn && { servedOn: shorterServing[servedOn] ?? servedOn }),
    ...(ice && { ice }),
    ...(servings && { servings }),
    garnish: garnish ?? unspecified,
    tags,
    tastingNotes: addTastingNotes(recipe.tastingNotes ?? [], ingredients),
    attributions: (recipe.attributions ?? []).map((entry) => ({
      role: entry.role,
      name: entry.name,
      location: entry.location ?? null,
      url: entry.url ?? null
    })),
    references: (recipe.references ?? []).map((entry) => ({
      type: entry.type,
      title: entry.title,
      detail: entry.detail ?? null,
      url: entry.url ?? null
    })),
    source: buildSource(recipe, sources)
  };
}

function buildIngredientCatalog(listed, recipes) {
  const found = new Map(
    listed.map(({ name }) => [normalize(name), { aliases: new Set(), substitutes: new Set() }])
  );
  for (const { normalizedName, aliases, substitutes = [] } of recipes.flatMap((recipe) => recipe.ingredients)) {
    const record = found.get(normalizedName);
    for (const alias of aliases) record.aliases.add(alias);
    for (const substitute of substitutes) record.substitutes.add(normalize(substitute));
  }

  // A name that means two ingredients would make a bar match the wrong drinks.
  const owners = new Map([...found.keys()].map((name) => [name, name]));
  const ingredients = listed
    .map(({ name, formerNames }) => {
      const normalizedName = normalize(name);
      const { aliases, substitutes } = found.get(normalizedName);
      for (const former of formerNames ?? []) aliases.add(normalize(former));
      for (const alias of aliases) {
        const owner = owners.get(alias) ?? normalizedName;
        if (owner !== normalizedName) {
          throw new Error(`"${alias}" is used for two ingredients: ${owner} and ${normalizedName}`);
        }
        owners.set(alias, owner);
      }
      return {
        name,
        normalizedName,
        aliases: [...aliases].sort(compareText),
        // Merged from every recipe, so only good for search. Matching must use the
        // substitutes on the recipe being checked.
        substituteSearchTerms: [...substitutes].sort(compareText),
        ...(formerNames && { formerNames })
      };
    })
    .sort((a, b) => compareText(a.normalizedName, b.normalizedName));
  return { version: 1, ingredients };
}

function buildCatalogs({ ingredientRecipes, ingredients, recipes, sources }) {
  const sourceOrder = new Map(sources.map(({ id }, index) => [id, index]));
  const byId = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const built = recipes
    .map((recipe) => buildRecipe(recipe, sources, byId))
    .sort(
      (a, b) =>
        sourceOrder.get(a.source.id) - sourceOrder.get(b.source.id) || compareText(a.id, b.id)
    );
  return {
    cocktails: {
      version: 1,
      recipes: built,
      sources: sources.map(({ fileUrl, recipeAttribution, recipeReuseNote, upstream, ...shown }) => shown)
    },
    ingredients: buildIngredientCatalog(ingredients, built),
    ingredientRecipes
  };
}

function readCatalogs(dir) {
  try {
    return Object.fromEntries(
      Object.entries(fileNames).map(([key, name]) => [
        key,
        JSON.parse(fs.readFileSync(path.join(dir, name), "utf8"))
      ])
    );
  } catch {
    // Not built yet.
    return null;
  }
}

// Every file is written in full before any replaces the current version. A file that
// stays the same is left alone, so the preview doesn't reload for nothing.
function writeCatalogs(catalogs, outputDir) {
  fs.mkdirSync(outputDir, { recursive: true });
  const changed = Object.entries(fileNames)
    .map(([key, name]) => ({ file: path.join(outputDir, name), text: JSON.stringify(catalogs[key]) + "\n" }))
    .filter(({ file, text }) => !fs.existsSync(file) || fs.readFileSync(file, "utf8") !== text);
  for (const { file, text } of changed) fs.writeFileSync(`${file}.tmp`, text);
  for (const { file } of changed) fs.renameSync(`${file}.tmp`, file);
  return changed.length > 0;
}

function build({ dataDir, outputDir = defaultOutputDir, log = console.log } = {}) {
  const catalogs = buildCatalogs(readData(dataDir));
  const before = readCatalogs(outputDir);
  const changed = writeCatalogs(catalogs, outputDir);
  if (changed && before) log(formatReport(compareCatalogs(before, catalogs)));
  log(
    `${changed ? "Built" : "Up to date:"} ${catalogs.cocktails.recipes.length} recipes and ${catalogs.ingredients.ingredients.length} ingredients`
  );
}

if (require.main === module) {
  try {
    build();
  } catch (error) {
    console.error(`Could not build the recipe data: ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { build, buildCatalogs };
