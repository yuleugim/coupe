const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const readJson = (relativePath) =>
  JSON.parse(fs.readFileSync(path.join(root, relativePath), "utf8"));

const catalog = readJson("src/data/cocktails.json");
const fixtures = readJson("tests/cocktail-validation-fixtures.json");
const audit = readJson("src/data/cocktail-source-audit.json");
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
  check(!Object.hasOwn(recipe, "description") && !Object.hasOwn(recipe, "images"), `description/images should be omitted: ${recipe.id}`);

  for (const [index, ingredient] of recipe.ingredients.entries()) {
    const label = `${recipe.id} ingredient ${index + 1}`;
    check(typeof ingredient.name === "string" && ingredient.name.length > 0, `${label}: name missing`);
    check(typeof ingredient.normalizedName === "string" && ingredient.normalizedName.length > 0, `${label}: normalizedName missing`);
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

  const source = recipe.source;
  check(source && sourceIds.has(source.id), `unknown source id: ${recipe.id}`);
  check(source && typeof source.name === "string" && source.name.length > 0, `source name missing: ${recipe.id}`);
  check(source && isUrl(source.url), `direct source URL missing: ${recipe.id}`);
  check(source && isUrl(source.recipeUrl), `original recipe URL missing: ${recipe.id}`);
  check(source && typeof source.attribution === "string" && source.attribution.length > 0, `recipe attribution missing: ${recipe.id}`);
  check(source && typeof source.reuseNote === "string" && source.reuseNote.length > 0, `recipe reuse note missing: ${recipe.id}`);
}

const licenseNoticePath = path.join(root, "src/data/bar-assistant-LICENSE.txt");
const licenseNotice = fs.readFileSync(licenseNoticePath, "utf8");
check(licenseNotice.includes("Copyright (c) 2026 Bar Assistant"), "Bar Assistant copyright notice missing");
check(licenseNotice.includes("Permission is hereby granted"), "Bar Assistant permission notice missing");
check(audit.sources.some((source) => source.name === "Bar Assistant data" && source.decision === "JSON seed allowed"), "Bar Assistant seed decision missing from audit");

function ingredientNames(ingredient) {
  return [ingredient.name, ingredient.normalizedName, ...ingredient.aliases]
    .map(normalize);
}

const aliasToCanonical = new Map();
for (const recipe of catalog.recipes) {
  for (const ingredient of recipe.ingredients) {
    for (const name of ingredientNames(ingredient)) {
      if (!aliasToCanonical.has(name)) aliasToCanonical.set(name, new Set());
      aliasToCanonical.get(name).add(ingredient.normalizedName);
    }
  }
}

function makeBarSet(barIngredients) {
  const bar = new Set();
  for (const ingredient of barIngredients) {
    const name = normalize(ingredient);
    const canonicalNames = aliasToCanonical.get(name);
    if (canonicalNames) {
      for (const canonicalName of canonicalNames) bar.add(canonicalName);
    } else {
      bar.add(name);
    }
  }
  return bar;
}

// Substitutes apply only to the recipe that lists them (see src/lib/matching.ts).
function isAvailable(ingredient, bar) {
  if (bar.has(ingredient.normalizedName)) return true;
  return (ingredient.substitutes || []).some((substitute) => {
    const name = normalize(substitute);
    return [...(aliasToCanonical.get(name) || [name])].some((canonicalName) => bar.has(canonicalName));
  });
}

function evaluate(recipe, bar) {
  const missingRequired = [];
  const missingOptional = [];
  for (const ingredient of recipe.ingredients) {
    const available = isAvailable(ingredient, bar);
    if (available) continue;
    if (ingredient.required && !ingredient.optional) missingRequired.push(ingredient.normalizedName);
    if (ingredient.optional) missingOptional.push(ingredient.normalizedName);
  }
  return {
    id: recipe.id,
    name: recipe.name,
    ready: missingRequired.length === 0,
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
      if (a.missingRequired.length !== b.missingRequired.length) {
        return a.missingRequired.length - b.missingRequired.length;
      }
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

console.log(`Validated ${catalog.recipes.length} recipes, ${catalog.sources.length} source, and ${fixtures.cases.length} fixture cases.`);
console.log("All schema, attribution, alias, ingredient-flag, and deterministic-ranking checks passed.");
