// Reads the files in data/ and checks them for mistakes.
const fs = require("node:fs");
const path = require("node:path");
const { isSameSpelling, normalize } = require("./ingredient-names.cjs");
const { noteNames } = require("./tasting-notes.cjs");

const defaultDataDir = path.resolve(__dirname, "../data");

const methods = [
  "Shake", "Stir", "Build", "Blend", "Flash blend", "Swizzle", "Muddle", "Layer",
  "Throw", "Freeze", "Carbonate"
];
// How Indexotica says a drink is served, and the ice that is for its drawing.
const iceByServing = {
  "Up, without ice": null,
  Warm: null,
  "Over ice cubes": "cubes",
  "Over one large ice cube": "large",
  "Over crushed ice": "crushed",
  "Blended with ice": "blended"
};
const iceKinds = ["cubes", "large", "crushed", "blended"];

const isText = (value) => typeof value === "string" && value.trim() !== "";
const isTextList = (value) => Array.isArray(value) && value.length > 0 && value.every(isText);
const isTrue = (value) => value === true;
const isWebUrl = (value) =>
  isText(value) && URL.canParse(value) && /^https?:$/.test(new URL(value).protocol);

const isDate = (value) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

// What each part of a file may have. A field that says nothing is left out.
const recipeFields = {
  name: isText,
  version: isText,
  versionOf: isText,
  sameAs: isText,
  description: isText,
  ingredients: (value) => Array.isArray(value) && value.length > 0,
  method: (value) => methods.includes(value),
  steps: isTextList,
  glass: isText,
  servedOn: (value) => Object.hasOwn(iceByServing, value),
  ice: (value) => iceKinds.includes(value),
  servings: (value) => Number.isInteger(value) && value > 1,
  garnish: isText,
  tastingNotes: (value) =>
    isTextList(value) &&
    value.every((note) => noteNames.includes(note)) &&
    new Set(value).size === value.length,
  tags: isTextList,
  attributions: Array.isArray,
  references: Array.isArray,
  source: (value) => typeof value === "object" && value !== null,
  changedByCoupe: isDate
};
const ingredientFields = {
  name: isText,
  variant: isText,
  sourceName: isText,
  amount: (value) => typeof value === "number" && value > 0,
  unit: isText,
  optional: isTrue,
  note: isText,
  substitutes: isTextList,
  aliases: isTextList
};
const attributionFields = { role: isText, name: isText, location: isText, url: isWebUrl };
const referenceFields = { type: isText, title: isText, detail: isText, url: isWebUrl };
const sourceFields = {
  id: isText,
  file: isText,
  generatedSteps: isTrue,
  checkedWith: (value) => ["Book", "Video"].includes(value),
  rewrittenSteps: isTrue,
  sourcedSteps: isTrue
};
const listedIngredientFields = { name: isText, otherNames: isTextList, formerNames: isTextList };

function checkFields(value, fields, required, report) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    report("must be an object");
    return false;
  }
  for (const [key, entry] of Object.entries(value)) {
    if (!Object.hasOwn(fields, key)) report(`has an unknown field "${key}"`);
    else if (!fields[key](entry)) report(`has an invalid "${key}": ${JSON.stringify(entry)}`);
  }
  for (const key of required) {
    if (!Object.hasOwn(value, key)) report(`has no "${key}"`);
  }
  return true;
}

// Every ingredient a recipe may use, and what may not be written as one.
function checkIngredientList(list, report) {
  const byName = new Map();
  const replacedBy = new Map();
  for (const entry of list) {
    if (!checkFields(entry, listedIngredientFields, ["name"], (problem) => report(`"${entry?.name}" ${problem}`))) continue;
    if (byName.has(normalize(entry.name))) report(`"${entry.name}" is listed twice`);
    byName.set(normalize(entry.name), entry);
  }
  for (const { name, formerNames = [] } of byName.values()) {
    for (const former of formerNames.map(normalize)) {
      if (byName.has(former)) report(`"${former}" is an ingredient and a former name of "${name}"`);
      if (replacedBy.has(former)) report(`"${former}" is a former name of two ingredients`);
      replacedBy.set(former, name);
    }
  }
  return { byName, replacedBy };
}

function checkIngredient(ingredient, { byName, replacedBy }, report) {
  if (!checkFields(ingredient, ingredientFields, ["name"], report)) return;
  const { name, variant, sourceName, amount, unit } = ingredient;
  if ((amount === undefined) !== (unit === undefined)) report(`needs both "amount" and "unit", or neither`);
  if (variant && sourceName) report(`can't have both "variant" and "sourceName"`);
  if (!isText(name)) return;

  const listed = byName.get(normalize(name));
  const replacement = replacedBy.get(normalize(name));
  if (replacement) {
    report(`is listed as "${replacement}": use that as the name, and "${name}" as the "variant"`);
  } else if (!listed) {
    report("isn't in data/ingredients.json. Check the spelling, or add it there if it is new");
  } else if (listed.name !== name) {
    report(`is written "${listed.name}" in data/ingredients.json`);
  }
  // A variant is shown as "Recipe specifies", which is for a type or a brand.
  const isOtherName =
    isText(variant) &&
    (isSameSpelling(name, variant) ||
      listed?.otherNames?.some((other) => normalize(other) === normalize(variant)));
  if (isOtherName) report(`"${variant}" is the same product, so it goes in "sourceName", not "variant"`);
}

function checkRecipe(recipe, ingredientList, sources, report) {
  if (!checkFields(recipe, recipeFields, ["name", "ingredients", "source"], report)) return;
  if (recipe.servedOn && recipe.ice) report(`can't have both "servedOn" and "ice"`);
  const stepNotes = ["generatedSteps", "rewrittenSteps", "sourcedSteps"].filter((key) => recipe.source?.[key]);
  if (!recipe.steps) {
    // Then the page sends people to the video instead.
    if (!recipe.references?.some?.((entry) => entry?.type === "Video" && entry.url)) {
      report(`has no "steps", and no video to watch instead`);
    }
    if (stepNotes.length > 0) report(`has "${stepNotes[0]}" but no "steps"`);
  }
  const { generatedSteps, sourcedSteps, checkedWith } = recipe.source ?? {};
  const hasReference = (type) => recipe.references?.some?.((entry) => entry?.type === type);
  // A method and a glass alone don't say how a drink is made.
  if (generatedSteps && !checkedWith) {
    report(`has "generatedSteps" but no "checkedWith". Check the steps with the recipe's book or video first, or leave out "steps"`);
  }
  if (checkedWith && !generatedSteps) report(`has "checkedWith" but no "generatedSteps"`);
  if (checkedWith && !hasReference(checkedWith)) report(`has no ${checkedWith} in "references" to check the steps with`);
  if (sourcedSteps && !["Book", "Video", "Website"].some(hasReference)) {
    report(`has "sourcedSteps" but no book, video, or website in "references"`);
  }
  if (stepNotes.length > 1) report(`can't have both "${stepNotes[0]}" and "${stepNotes[1]}"`);

  const each = (key, check) => {
    if (!Array.isArray(recipe[key])) return;
    recipe[key].forEach((entry, index) => check(entry, (problem) =>
      report(`${key} ${index + 1}${entry?.name ? ` (${entry.name})` : ""} ${problem}`)));
  };
  each("ingredients", (entry, say) => checkIngredient(entry, ingredientList, say));
  each("attributions", (entry, say) => checkFields(entry, attributionFields, ["role", "name"], say));
  each("references", (entry, say) => checkFields(entry, referenceFields, ["type", "title"], say));

  checkFields(recipe.source, sourceFields, ["id", "file"], (problem) => report(`source ${problem}`));
  if (!sources.some(({ id }) => id === recipe.source?.id)) {
    report(`source "${recipe.source?.id}" isn't in data/sources.json`);
  }
}

// Steps of these recipes can't be a copy, so they must say what Coupe wrote them from.
function checkNoOriginalSteps(ids, recipes, problems) {
  const byId = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  for (const id of ids) {
    const recipe = byId.get(id);
    if (!recipe) {
      problems.push(`no-original-steps.json: "${id}" isn't a recipe`);
    } else if (recipe.steps && !recipe.source?.sourcedSteps && !recipe.source?.checkedWith) {
      problems.push(`recipes/${id}.json: the original has no steps, so check them with the recipe's book or video, or leave them out`);
    }
  }
}

// Recipes of one drink point to its first recipe, and each needs its own name to tell it apart.
function checkVersions(recipes, problems) {
  const byId = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const names = new Map();
  for (const { id, version, versionOf, sameAs } of recipes) {
    const report = (problem) => problems.push(`recipes/${id}.json: ${problem}`);
    if (sameAs) {
      if (version || versionOf) report(`can't have "sameAs" with "version" or "versionOf"`);
      if (!byId.has(sameAs) || byId.get(sameAs).sameAs) report(`"sameAs" must be the id of the recipe to show instead`);
      continue;
    }
    if (versionOf) {
      const first = byId.get(versionOf);
      if (!first || first.versionOf || first.sameAs) report(`"versionOf" must be the id of the drink's first recipe`);
      else if (!first.version) report(`"${versionOf}" needs a "version" too`);
      if (!version) report(`needs a "version", such as the book it is from`);
    }
    if (!version) continue;
    const key = `${versionOf ?? id} ${version.toLowerCase()}`;
    if (names.has(key)) report(`has the same "version" as ${names.get(key)}`);
    names.set(key, id);
  }
}

// Throws one error that lists every mistake, so they can be fixed in one go.
function readData(dataDir = defaultDataDir) {
  const problems = [];
  const read = (file) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(dataDir, file), "utf8"));
    } catch (error) {
      problems.push(`${file}: ${error.message}`);
      return null;
    }
  };

  const sources = read("sources.json") ?? [];
  const ingredients = read("ingredients.json") ?? [];
  const ingredientRecipes = read("ingredient-recipes.json");
  const noOriginalSteps = read("no-original-steps.json") ?? [];
  const ingredientList = checkIngredientList(ingredients, (problem) =>
    problems.push(`ingredients.json: ${problem}`)
  );

  const recipes = [];
  const usedNames = new Set();
  for (const name of fs.readdirSync(path.join(dataDir, "recipes")).sort()) {
    const file = `recipes/${name}`;
    const report = (problem) => problems.push(`${file}: ${problem}`);
    // The file name is the recipe's id, which links and saved favorites use.
    const id = name.replace(/\.json$/, "");
    if (!/^[a-z0-9-]+\.json$/.test(name)) {
      report("must be named with lowercase letters, digits, and hyphens, and end in .json");
      continue;
    }
    const recipe = read(file);
    if (recipe === null) continue;
    checkRecipe(recipe, ingredientList, sources, report);
    recipes.push({ id, ...recipe });
    for (const ingredient of recipe.ingredients ?? []) usedNames.add(ingredient?.name);
  }
  checkVersions(recipes, problems);
  checkNoOriginalSteps(noOriginalSteps, recipes, problems);
  for (const { name } of ingredientList.byName.values()) {
    if (!usedNames.has(name)) problems.push(`ingredients.json: no recipe uses "${name}"`);
  }

  if (problems.length > 0) {
    throw new Error(`${problems.length} problem(s) in data/:\n${problems.map((problem) => `- ${problem}`).join("\n")}`);
  }
  return { ingredientRecipes, ingredients, recipes, sources };
}

module.exports = { defaultDataDir, iceByServing, iceKinds, methods, readData };
