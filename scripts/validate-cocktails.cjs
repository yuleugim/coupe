const fs = require("node:fs");
const path = require("node:path");

const { iceKinds } = require("./ice.cjs");
const { noteNames } = require("./tasting-notes.cjs");

const root = path.resolve(__dirname, "..");
const readJson = (relativePath) =>
  JSON.parse(fs.readFileSync(path.join(root, relativePath), "utf8"));

// An update is checked in its own folder before it replaces src/data.
const dataDirIndex = process.argv.indexOf("--data-dir");
const dataDir = dataDirIndex === -1 ? "src/data" : process.argv[dataDirIndex + 1];
const readGenerated = (name) =>
  JSON.parse(fs.readFileSync(path.resolve(root, dataDir, name), "utf8"));

const catalog = readGenerated("cocktails.json");
const ingredientCatalog = readGenerated("ingredients.json");
const ingredientRecipes = readGenerated("ingredient-recipes.json").recipes;
const fixtures = readJson("tests/cocktail-validation-fixtures.json");
const audit = readJson("src/data/cocktail-source-audit.json");
// Water and ice, which never count as missing (see src/lib/alwaysAvailable.ts).
const alwaysAvailable = new Set(readJson("src/lib/always-available.json"));
const errors = [];

function check(condition, message) {
  if (!condition) errors.push(message);
}

function normalize(value) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function isUrl(value) {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

check(Array.isArray(catalog.recipes), "recipes must be an array");
check(Array.isArray(catalog.sources), "sources must be an array");
check(Array.isArray(audit.sources), "source audit must contain an array");

const sourceIds = new Set();
for (const source of catalog.sources) {
  check(typeof source.id === "string" && source.id.length > 0, "source id is required");
  check(!sourceIds.has(source.id), `duplicate source id: ${source.id}`);
  sourceIds.add(source.id);
  check(typeof source.name === "string" && source.name.length > 0, `source name missing: ${source.id}`);
  check(isUrl(source.url), `source URL is invalid: ${source.id}`);
  check(typeof source.attribution === "string" && source.attribution.length > 0, `source attribution missing: ${source.id}`);
  check(typeof source.reuseNote === "string" && source.reuseNote.length > 0, `source reuse note missing: ${source.id}`);
}

const recipeIds = new Set();
for (const recipe of catalog.recipes) {
  check(typeof recipe.id === "string" && recipe.id.length > 0, "recipe id is required");
  check(!recipeIds.has(recipe.id), `duplicate recipe id: ${recipe.id}`);
  recipeIds.add(recipe.id);
  check(typeof recipe.name === "string" && recipe.name.length > 0, `recipe name missing: ${recipe.id}`);
  check(Array.isArray(recipe.ingredients) && recipe.ingredients.length > 0, `ingredients missing: ${recipe.id}`);
  check(typeof recipe.method === "string" && recipe.method.length > 0, `method missing: ${recipe.id}`);
  check(Array.isArray(recipe.steps) && recipe.steps.length > 0 && recipe.steps.every((step) => typeof step === "string"), `steps missing: ${recipe.id}`);
  check(typeof recipe.glass === "string" && recipe.glass.length > 0, `glass missing: ${recipe.id}`);
  check(typeof recipe.garnish === "string" && recipe.garnish.length > 0, `garnish missing: ${recipe.id}`);
  check(!Object.hasOwn(recipe, "images"), `images should be omitted: ${recipe.id}`);
  check(recipe.description === undefined || (typeof recipe.description === "string" && recipe.description.length > 0), `description must be text: ${recipe.id}`);

  for (const [index, ingredient] of recipe.ingredients.entries()) {
    const label = `${recipe.id} ingredient ${index + 1}`;
    check(typeof ingredient.name === "string" && ingredient.name.length > 0, `${label}: name missing`);
    check(typeof ingredient.normalizedName === "string" && ingredient.normalizedName.length > 0, `${label}: normalizedName missing`);
    check(ingredient.variant === undefined || (typeof ingredient.variant === "string" && ingredient.variant.length > 0), `${label}: variant must be text`);
    check(ingredient.sourceName === undefined || (typeof ingredient.sourceName === "string" && ingredient.sourceName.length > 0), `${label}: sourceName must be text`);
    check(!(ingredient.variant && ingredient.sourceName), `${label}: variant and sourceName cannot both be set`);
    check(Array.isArray(ingredient.aliases) && ingredient.aliases.every((alias) => typeof alias === "string"), `${label}: aliases must be strings`);
    for (const flag of ["required", "optional", "garnish"]) {
      check(typeof ingredient[flag] === "boolean", `${label}: ${flag} must be explicit`);
    }
    check(!(ingredient.required && ingredient.optional), `${label}: required and optional cannot both be true`);
    if (ingredient.amount === null) {
      check(ingredient.unit === null, `${label}: null amount must have a null unit`);
    } else {
      check(typeof ingredient.amount === "number" && ingredient.amount > 0, `${label}: amount must be positive`);
      check(typeof ingredient.unit === "string" && ingredient.unit.length > 0, `${label}: unit missing`);
    }
  }

  check(Array.isArray(recipe.tastingNotes), `tastingNotes must be an array: ${recipe.id}`);
  const notes = recipe.tastingNotes ?? [];
  check(notes.every(({ name, estimated }) => noteNames.includes(name) && typeof estimated === "boolean"), `unknown tasting note: ${recipe.id}`);
  check(new Set(notes.map(({ name }) => name)).size === notes.length, `duplicate tasting note: ${recipe.id}`);

  check(Array.isArray(recipe.attributions), `attributions must be an array: ${recipe.id}`);
  check(Array.isArray(recipe.references), `references must be an array: ${recipe.id}`);
  // Bar Assistant doesn't say how a drink is served, and can lack a source.
  if (recipe.source?.id === "indexotica") {
    check(typeof recipe.servedOn === "string" && recipe.servedOn.length > 0, `servedOn missing: ${recipe.id}`);
    check(recipe.references?.length > 0, `references missing: ${recipe.id}`);
  }
  check(recipe.ice === undefined || iceKinds.includes(recipe.ice), `unknown ice: ${recipe.id}`);
  check(recipe.servings === undefined || (Number.isInteger(recipe.servings) && recipe.servings > 1), `servings must be a whole number above 1: ${recipe.id}`);
  for (const { role, name, url } of recipe.attributions ?? []) {
    check(Boolean(role && name), `attribution needs a role and name: ${recipe.id}`);
    check(url === null || isUrl(url), `attribution URL is invalid: ${recipe.id}`);
  }
  for (const { type, title, url } of recipe.references ?? []) {
    check(Boolean(type && title), `reference needs a type and title: ${recipe.id}`);
    check(url === null || /^https?:\/\//.test(url), `reference URL is invalid: ${recipe.id}`);
  }

  const source = recipe.source;
  check(source && sourceIds.has(source.id), `unknown source id: ${recipe.id}`);
  check(source && typeof source.name === "string" && source.name.length > 0, `source name missing: ${recipe.id}`);
  check(source && isUrl(source.url), `direct source URL missing: ${recipe.id}`);
  check(source && typeof source.attribution === "string" && source.attribution.length > 0, `recipe attribution missing: ${recipe.id}`);
  check(source && typeof source.reuseNote === "string" && source.reuseNote.length > 0, `recipe reuse note missing: ${recipe.id}`);
}

const licenseNoticePath = path.join(root, "src/data/bar-assistant-LICENSE.txt");
const licenseNotice = fs.readFileSync(licenseNoticePath, "utf8");
check(licenseNotice.includes("Copyright (c) 2026 Bar Assistant"), "Bar Assistant copyright notice missing");
check(licenseNotice.includes("Permission is hereby granted"), "Bar Assistant permission notice missing");
check(audit.sources.some((source) => source.name === "Bar Assistant data" && source.decision === "JSON seed allowed"), "Bar Assistant seed decision missing from audit");
check(audit.sources.some((source) => source.name === "Indexotica" && source.decision === "JSON seed allowed"), "Indexotica seed decision missing from audit");
check(
  fs.readFileSync(path.join(root, "LICENSE"), "utf8").includes("GNU AFFERO GENERAL PUBLIC LICENSE"),
  "LICENSE must hold the GNU Affero General Public License that Indexotica requires"
);

for (const file of ["bar-assistant-source.json", "indexotica-source.json"]) {
  const pin = readJson(`src/data/${file}`);
  check(/^[0-9a-f]{40}$/.test(pin.commit), `${file}: commit must be a full 40-character hash`);
}

const isStringArray = (value) =>
  Array.isArray(value) && value.every((entry) => typeof entry === "string" && entry.length > 0);

check(Number.isInteger(ingredientCatalog.version), "ingredients.json: version must be an integer");
check(Array.isArray(ingredientCatalog.ingredients), "ingredients.json: ingredients must be an array");

const canonicalNames = new Set();
const canonicalNameByAlias = new Map();
for (const ingredient of ingredientCatalog.ingredients) {
  const { name, normalizedName, aliases, substituteSearchTerms, formerNames = [] } = ingredient;
  const label = `ingredient ${normalizedName}`;
  check(typeof normalizedName === "string" && normalizedName.length > 0, `${label}: normalizedName missing`);
  check(typeof name === "string" && normalize(name) === normalizedName, `${label}: name must normalize to normalizedName`);
  check(!canonicalNames.has(normalizedName), `${label}: duplicate normalizedName`);
  canonicalNames.add(normalizedName);
  check(isStringArray(aliases), `${label}: aliases must be strings`);
  check(isStringArray(formerNames) && formerNames.every((former) => aliases.includes(normalize(former))), `${label}: formerNames must also be aliases`);
  check(isStringArray(substituteSearchTerms), `${label}: substituteSearchTerms must be strings`);
  for (const alias of [normalizedName, ...aliases]) {
    const other = canonicalNameByAlias.get(alias);
    check(other === undefined || other === normalizedName, `${label}: "${alias}" also points to ${other}`);
    canonicalNameByAlias.set(alias, normalizedName);
  }
}

const recipeIngredientNames = new Set(
  catalog.recipes.flatMap((recipe) => recipe.ingredients.map((ingredient) => ingredient.normalizedName))
);
for (const name of recipeIngredientNames) {
  check(canonicalNames.has(name), `ingredients.json is missing: ${name}`);
}
for (const name of canonicalNames) {
  check(recipeIngredientNames.has(name), `ingredients.json has an ingredient no recipe uses: ${name}`);
}

const homemade = new Set();
for (const recipe of ingredientRecipes) {
  const { ingredient, summary, parts, steps, notes, credit, video } = recipe;
  const label = `ingredient recipe ${ingredient}`;
  check(canonicalNames.has(ingredient), `${label}: unknown ingredient`);
  check(!homemade.has(ingredient), `${label}: listed twice`);
  homemade.add(ingredient);
  check(typeof summary === "string" && summary.length > 0, `${label}: summary missing`);
  check([parts, steps, notes].every(isStringArray), `${label}: parts, steps, and notes must be strings`);
  check((parts.length > 0) === (steps.length > 0), `${label}: parts and steps go together`);
  // Coupe doesn't say how long anything keeps, and a source's steps might.
  const text = [summary, ...steps, ...notes].join(" ");
  check(!/\b(keeps|days|weeks?|months?|shelf life)\b/i.test(text), `${label}: gives a storage time`);
  check(Boolean(credit?.name) && (credit.url === null || isUrl(credit.url)), `${label}: credit is invalid`);
  check(video === undefined || isUrl(video), `${label}: video URL is invalid`);
}

function toCanonicalName(value) {
  const name = normalize(value);
  return canonicalNameByAlias.get(name) ?? name;
}

function makeBarSet(barIngredients) {
  return new Set(barIngredients.map(toCanonicalName).filter((name) => !alwaysAvailable.has(name)));
}

// Substitutes apply only to the recipe that lists them (see src/lib/matching.ts).
function findInBar(ingredient, bar) {
  return [ingredient.normalizedName, ...(ingredient.substitutes || []).map(toCanonicalName)]
    .find((name) => bar.has(name));
}

function evaluate(recipe, bar) {
  const missingRequired = [];
  const missingOptional = [];
  const used = new Set();
  for (const ingredient of recipe.ingredients) {
    if (alwaysAvailable.has(ingredient.normalizedName)) continue;
    const owned = findInBar(ingredient, bar);
    if (owned !== undefined) {
      used.add(owned);
      continue;
    }
    // A recipe can list one ingredient twice, such as two brands of rum.
    const missing = ingredient.optional ? missingOptional : missingRequired;
    if (!missing.includes(ingredient.normalizedName)) missing.push(ingredient.normalizedName);
  }
  return {
    id: recipe.id,
    name: recipe.name,
    ready: missingRequired.length === 0,
    usedCount: used.size,
    missingRequired,
    missingOptional
  };
}

function rank(catalogData, barIngredients) {
  const bar = makeBarSet(barIngredients);
  return catalogData.recipes
    .map((recipe) => evaluate(recipe, bar))
    .sort((a, b) => {
      if (a.ready !== b.ready) return a.ready ? -1 : 1;
      const usesBar = a.usedCount > 0;
      if (usesBar !== b.usedCount > 0) return usesBar ? -1 : 1;
      if (a.missingRequired.length !== b.missingRequired.length) {
        return a.missingRequired.length - b.missingRequired.length;
      }
      if (a.usedCount !== b.usedCount) return b.usedCount - a.usedCount;
      if (a.name !== b.name) return a.name < b.name ? -1 : 1;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
}

for (const fixture of fixtures.cases) {
  const bar = makeBarSet(fixture.bar);
  const evaluated = new Map(catalog.recipes.map((recipe) => [recipe.id, evaluate(recipe, bar)]));
  for (const expected of fixture.checks) {
    const actual = evaluated.get(expected.recipe);
    check(actual !== undefined, `${fixture.id}: unknown recipe ${expected.recipe}`);
    if (!actual) continue;
    check(actual.ready === expected.ready, `${fixture.id}: ready mismatch for ${expected.recipe}`);
    if (expected.missingRequired) {
      check(JSON.stringify(actual.missingRequired) === JSON.stringify(expected.missingRequired), `${fixture.id}: missing required mismatch for ${expected.recipe}`);
    }
    if (expected.missingOptional) {
      check(JSON.stringify(actual.missingOptional) === JSON.stringify(expected.missingOptional), `${fixture.id}: missing optional mismatch for ${expected.recipe}`);
    }
  }
  // Fixture rankings describe the recipes under test, not every recipe in the
  // expanded catalog. Keep the scope explicit so adding recipes cannot silently
  // turn a focused ranking assertion into an unrelated full-catalog comparison.
  const rankingRecipes = fixture.rankingRecipes || fixture.checks.map((expected) => expected.recipe);
  check(Array.isArray(rankingRecipes) && rankingRecipes.length > 0,
    `${fixture.id}: rankingRecipes must be a nonempty array`);
  const rankingIds = new Set(rankingRecipes);
  for (const id of rankingIds) {
    check(catalog.recipes.some((recipe) => recipe.id === id),
      `${fixture.id}: unknown ranking recipe ${id}`);
  }
  const rankingCatalog = {
    recipes: catalog.recipes.filter((recipe) => rankingIds.has(recipe.id))
  };
  const actualRanking = rank(rankingCatalog, fixture.bar).map((recipe) => recipe.id);
  check(JSON.stringify(actualRanking) === JSON.stringify(fixture.ranking), `${fixture.id}: ranking mismatch (${actualRanking.join(", ")})`);
}

if (errors.length > 0) {
  console.error(`Validation failed with ${errors.length} error(s):`);
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(`Validated ${catalog.recipes.length} recipes, ${canonicalNames.size} ingredients, ${catalog.sources.length} sources, and ${fixtures.cases.length} fixture cases.`);
console.log("All schema, attribution, alias, ingredient-flag, and deterministic-ranking checks passed.");
