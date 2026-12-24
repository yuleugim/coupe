const fs = require("node:fs");
const path = require("node:path");
const { findGarnish } = require("./indexotica-garnish.cjs");
const nameTable = require("./indexotica-names.json");

const source = {
  id: "indexotica",
  name: "Indexotica",
  url: "https://github.com/sboudrias/cocktails/tree/main/packages/data/data/recipes",
  license: "AGPL-3.0",
  licenseUrl: "https://github.com/sboudrias/cocktails/blob/main/LICENSE",
  copyright: "Copyright (c) Simon Boudrias and Indexotica contributors",
  attribution:
    "Recipe data from Indexotica; the book, video or website behind each recipe is credited on it.",
  reuseNote:
    "AGPL-3.0 data, modified for Coupe: ingredients are matched to Coupe's names, and steps for book recipes are generated.",
  licenseNoticeFile: "LICENSE"
};

const methods = {
  built: "Build",
  shaken: "Shake",
  stirred: "Stir",
  blended: "Blend",
  "flash blended": "Flash blend",
  swizzled: "Swizzle"
};

// Coupe's existing glass names where there is one.
const glasses = {
  "old fashioned": "Lowball",
  collins: "Collins",
  highball: "Highball",
  snifter: "Snifter",
  coupe: "Coupe",
  martini: "Cocktail",
  "nick & nora": "Nick and Nora",
  irish: "Glass mug",
  hurricane: "Hurricane",
  julep: "Julep",
  mule: "Copper mug",
  tiki: "Tiki",
  punch: "Punch",
  flute: "Champagne",
  "footed pilsner": "Pilsner",
  goblet: "Goblet",
  "wine glass": "Wine"
};

const servedOn = {
  up: "Up, without ice",
  "ice cubes": "Over ice cubes",
  "big rock": "Over one large ice cube",
  "crushed ice": "Over crushed ice",
  blended: "Blended with ice"
};

const credits = {
  "recipe author": "Created by",
  "adapted by": "Adapted by",
  bar: "Bar",
  book: "Book"
};

const glassPhrases = {
  Champagne: "a flute",
  Cocktail: "a cocktail glass",
  "Copper mug": "a copper mug",
  "Glass mug": "a glass mug",
  Punch: "a punch bowl or cups",
  Tiki: "a tiki mug",
  Julep: "a julep cup",
  Goblet: "a goblet",
  Snifter: "a snifter",
  Coupe: "a coupe"
};

const drinkTypes = new Set([
  "beer", "bitter", "category", "juice", "liqueur", "soda", "spirit", "syrup", "tincture", "wine"
]);

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function compareText(a, b) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function listJson(dir) {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) => {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) return listJson(file);
      return entry.name.endsWith(".json") ? [file] : [];
    })
    .sort(compareText);
}

function normalize(value) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function fold(value) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

// "Corpse Reviver #2" and "Corpse Reviver No. 2" are the same drink, and so are
// "Zombie" and "Zombie (1930)".
function recipeKey(name) {
  return fold(name.replace(/\([^)]*\)/g, " "))
    .split(" ")
    .filter((word) => !["the", "cocktail", "no", "classic"].includes(word))
    .join("");
}

function capitalize(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function asList(value) {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function joinNames(names) {
  const unique = [...new Set(names)];
  if (unique.length < 2) return unique.join("");
  return `${unique.slice(0, -1).join(", ")} and ${unique.at(-1)}`;
}

// Turns bottles into the kind of ingredient people keep, using Indexotica's own
// categories: "Rittenhouse Rye" is in "Whiskey (rye)", which is "Rye whiskey".
function createNameResolver(dataDir, knownIngredients) {
  const known = new Map();
  for (const { name, normalizedName, aliases } of knownIngredients) {
    known.set(fold(normalizedName), name);
    for (const alias of aliases) {
      if (!known.has(fold(alias))) known.set(fold(alias), name);
    }
  }
  const readAll = (folder) =>
    new Map(
      listJson(path.join(dataDir, folder)).map((file) => {
        const record = readJson(file);
        return [record.name, record];
      })
    );
  const bottles = readAll("ingredients");
  const categories = readAll("categories");
  const toKnown = (name) => known.get(fold(name)) ?? name;

  function resolve(name, type) {
    if (Object.hasOwn(nameTable.ingredients, name)) return toKnown(nameTable.ingredients[name]);
    if (known.has(fold(name))) return known.get(fold(name));

    const own = type === "category" ? [name] : (bottles.get(name)?.categories ?? []);
    const queue = [...own];
    const seen = new Set();
    while (queue.length > 0) {
      const category = queue.shift();
      if (seen.has(category)) continue;
      seen.add(category);
      for (const table of [nameTable.categories, nameTable.ingredients]) {
        if (Object.hasOwn(table, category)) return toKnown(table[category]);
      }
      if (known.has(fold(category))) return known.get(fold(category));
      queue.push(...(categories.get(category)?.parents ?? []));
    }
    return capitalize((own[0] ?? name).replace(/^Brandy \((.+)\)$/, "$1 brandy"));
  }

  // Names that differ only in capitals or accents share the first spelling.
  const spellings = new Map();
  return (name, type) => {
    const resolved = resolve(name, type);
    if (!spellings.has(fold(resolved))) spellings.set(fold(resolved), resolved);
    return spellings.get(fold(resolved));
  };
}

function isFizzy(raw, { normalizedName }) {
  return (
    raw.type === "soda" ||
    raw.type === "beer" ||
    /sparkling|champagne|prosecco|club soda|^tonic$|ginger (ale|beer)|^cola$|^dry apple cider$|^beer$/.test(
      normalizedName
    )
  );
}

function applicationOf(ingredient) {
  return asList(ingredient.technique).find(({ technique }) => technique === "application")?.method;
}

function describeTechnique(technique) {
  switch (technique.technique) {
    case "application":
      return { top: "To top", float: "Floated on top", rinse: "To rinse the glass" }[technique.method];
    case "infusion":
      return `Infused with ${technique.agent}`;
    case "fat-wash":
      return `Fat-washed with ${technique.fat}`;
    case "milk-wash":
      return `Milk-washed with ${technique.milk_type.toLowerCase()}`;
    case "gelification":
      return `Set with ${technique.agent}`;
    case "acid-adjustment":
      return "Acid-adjusted";
    case "clarification":
      return "Clarified";
    case "temperature":
      return capitalize(technique.method);
    case "maturity":
      return capitalize(technique.state);
    case "cut":
      return capitalize(technique.type);
    case "muddled":
      return "Muddled";
    default:
      throw new Error(`Unknown Indexotica technique: ${technique.technique}`);
  }
}

// Indexotica writes "1 unit" when a drink ingredient has no measurement.
function convertQuantity(ingredient) {
  const { amount, unit, maximum, modifier } = ingredient.quantity;
  const notes = [];
  if (maximum) notes.push(`${amount} to ${maximum}`);
  if (modifier) notes.push(capitalize(modifier));
  if (unit !== "unit") return { amount, unit, notes };
  if (amount === 1 && (drinkTypes.has(ingredient.type) || applicationOf(ingredient))) {
    return { amount: null, unit: null, notes };
  }

  const cut = asList(ingredient.technique).find(({ technique }) => technique === "cut")?.type;
  const cutUnits = { sliced: "slice", wheeled: "wheel", wedged: "wedge", peeled: "peel", disc: "disc" };
  if (/\bleaves$/i.test(ingredient.name)) return { amount, unit: "leaves", notes };
  if (/\bcube$/i.test(ingredient.name)) return { amount, unit: "cube", notes };
  return { amount, unit: cutUnits[cut] ?? "whole", notes };
}

function buildIngredient(ingredient, resolveName) {
  const name = resolveName(ingredient.name, ingredient.type);
  const normalizedName = normalize(name);
  const originalName = normalize(ingredient.name);
  const { amount, unit, notes } = convertQuantity(ingredient);
  if (ingredient.brix) notes.push(`${ingredient.brix} brix`);
  notes.push(...asList(ingredient.technique).map(describeTechnique));

  const optional = ingredient.optional === true;
  return {
    name,
    normalizedName,
    // What the recipe itself calls for, such as a bottle.
    ...(fold(ingredient.name) !== fold(name) && { variant: ingredient.name }),
    aliases: originalName === normalizedName ? [] : [originalName],
    amount,
    unit,
    required: !optional,
    optional,
    garnish: false,
    note: notes.length > 0 ? notes.join("; ") : null
  };
}

// Written from the structured fields, never from a book's own wording.
function generateSteps(recipe, ingredients, glass) {
  // Nothing fizzy goes into a shaker, a mixing glass, or a blender.
  const topsUp = !["built", "other"].includes(recipe.preparation);
  const roles = recipe.ingredients.map(
    (raw, index) =>
      applicationOf(raw) ?? (topsUp && isFizzy(raw, ingredients[index]) ? "top" : "mix")
  );
  const namesFor = (...wanted) =>
    joinNames(ingredients.filter((_, index) => wanted.includes(roles[index])).map(({ name }) => name));
  const muddled = joinNames(
    ingredients
      .filter((_, index) =>
        asList(recipe.ingredients[index].technique).some(({ technique }) => technique === "muddled")
      )
      .map(({ name }) => name)
  );
  const rinse = namesFor("rinse");
  const top = namesFor("top");
  const float = namesFor("float");
  const heldBack = namesFor("rinse", "top", "float");
  const what = heldBack ? `everything except the ${heldBack}` : "all the ingredients";
  const vessel = glassPhrases[glass] ?? `a ${glass.toLowerCase()} glass`;
  const over = {
    "big rock": " over one large ice cube",
    "crushed ice": " over crushed ice",
    "ice cubes": " over ice"
  }[recipe.served_on] ?? "";

  const steps = [];
  if (rinse) steps.push(`Rinse ${vessel} with the ${rinse}.`);
  if (muddled) steps.push(`Muddle the ${muddled}.`);
  switch (recipe.preparation) {
    case "shaken":
      steps.push(`Shake ${what} with ice.`, `Strain into ${vessel}${over}.`);
      break;
    case "stirred":
      steps.push(`Stir ${what} with ice until cold.`, `Strain into ${vessel}${over}.`);
      break;
    case "blended":
      steps.push(`Blend ${what} with ice until smooth.`, `Pour into ${vessel}.`);
      break;
    case "flash blended":
      steps.push(`Flash blend ${what} with crushed ice for a few seconds.`, `Pour into ${vessel}.`);
      break;
    case "swizzled":
      steps.push(`Add ${what} to ${vessel} with crushed ice.`, "Swizzle until the outside is frosty.");
      break;
    case "built":
      steps.push(`Combine ${what} in ${vessel}${over}.`);
      break;
    default:
      steps.push(`Combine ${what}.`, `Serve in ${vessel}${over}.`);
  }
  if (top) steps.push(`Top with the ${top}.`);
  if (float) steps.push(`Float the ${float} on top.`);
  return steps;
}

function httpsUrl(value) {
  return typeof value === "string" && value.startsWith("https://") ? value : null;
}

// Who made the drink.
function buildAttributions(recipe) {
  return (recipe.attributions ?? []).map(({ relation, source: name, location, url }) => {
    if (!credits[relation]) throw new Error(`Unknown Indexotica attribution: ${relation}`);
    return { role: credits[relation], name, location: location ?? null, url: httpsUrl(url) };
  });
}

// Where the recipe was published.
function buildReference(ref, collectionNames) {
  switch (ref.type) {
    case "book":
      return { type: "Book", title: ref.title, detail: `page ${ref.page}`, url: null };
    case "youtube": {
      const start = ref.start ? `&t=${ref.start}s` : "";
      return {
        type: "Video",
        title: collectionNames.get(ref.channel) ?? ref.channel,
        detail: null,
        url: `https://www.youtube.com/watch?v=${encodeURIComponent(ref.videoId)}${start}`
      };
    }
    case "website":
      return { type: "Website", title: ref.name, detail: null, url: httpsUrl(ref.url) };
    case "podcast":
      return { type: "Podcast", title: ref.episodeTitle, detail: null, url: httpsUrl(ref.episodeLink) };
    default:
      throw new Error(`Unknown Indexotica reference: ${ref.type}`);
  }
}

// A recipe without references still sits in the folder of a book, channel or podcast.
function buildReferences({ recipe, collection, kind, collectionNames }) {
  if (!recipe.refs?.length) {
    const type = { book: "Book", podcast: "Podcast", "youtube-channel": "Video" }[kind];
    if (!type) throw new Error(`Unknown Indexotica collection: ${kind}`);
    return [{ type, title: collection.name, detail: null, url: null }];
  }
  return recipe.refs.map((ref) => buildReference(ref, collectionNames));
}

function buildRecipe(entry, resolveName) {
  const { recipe, relativePath, kind } = entry;
  const ingredients = recipe.ingredients.map((raw) => buildIngredient(raw, resolveName));
  const glass = glasses[recipe.glassware];
  if (!glass) throw new Error(`Unknown Indexotica glass: ${recipe.glassware}`);
  const served = servedOn[recipe.served_on];
  if (!served) throw new Error(`Unknown Indexotica serving style: ${recipe.served_on}`);

  const written = (recipe.instructions ?? []).map((step) => step.trim()).filter(Boolean);
  const generated = kind === "book" || written.length === 0;
  const url = `https://github.com/sboudrias/cocktails/blob/main/packages/data/data/recipes/${relativePath
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
  const slug = path.posix.basename(relativePath, ".json");
  const garnish = findGarnish(written, slug);
  return {
    id: `indexotica-${slug}`,
    name: recipe.name,
    ingredients,
    method: methods[recipe.preparation] ?? "Not specified",
    steps: generated ? generateSteps(recipe, ingredients, glass) : written,
    glass,
    servedOn: served,
    // The amounts are for this many drinks.
    ...(recipe.servings > 1 && { servings: recipe.servings }),
    garnish: garnish ?? "Not specified",
    tags: [],
    attributions: buildAttributions(recipe),
    references: buildReferences(entry),
    source: {
      id: source.id,
      name: source.name,
      url,
      attribution: "Recipe data from Indexotica (AGPL-3.0).",
      reuseNote: generated
        ? `Steps were generated from the listed method and glass.${
            garnish ? "" : " The source doesn't name a garnish."
          }`
        : "Ingredient names were matched to Coupe's."
    }
  };
}

// Keeps one version of each drink: the plain name first, then the version with
// the most references, then the first by path.
function chooseVersions(entries) {
  const chosen = new Map();
  const isBetter = (a, b) => {
    const plain = (entry) => (entry.recipe.name.includes("(") ? 0 : 1);
    const refs = (entry) => entry.recipe.refs?.length ?? 0;
    return (
      plain(b) - plain(a) || refs(b) - refs(a) || compareText(a.relativePath, b.relativePath)
    ) < 0;
  };
  for (const entry of entries) {
    const key = recipeKey(entry.recipe.name);
    if (!chosen.has(key) || isBetter(entry, chosen.get(key))) chosen.set(key, entry);
  }
  return [...chosen.values()];
}

function loadEntries(recipesDir) {
  const collections = new Map();
  const collectionNames = new Map();
  return listJson(recipesDir)
    .filter((file) => !path.basename(file).startsWith("_"))
    .map((file) => {
      const relativePath = path.relative(recipesDir, file).split(path.sep).join("/");
      const [kind, slug] = relativePath.split("/");
      const folder = path.join(recipesDir, kind, slug);
      if (!collections.has(folder)) {
        collections.set(folder, readJson(path.join(folder, "_source.json")));
        collectionNames.set(slug, collections.get(folder).name);
      }
      return {
        recipe: readJson(file),
        relativePath,
        collection: collections.get(folder),
        kind,
        collectionNames
      };
    });
}

// Drinks that Coupe already has, by name, are left out.
function buildIndexoticaRecipes(sourceDir, existingRecipes, knownIngredients) {
  const dataDir = path.join(sourceDir, "packages", "data", "data");
  const resolveName = createNameResolver(dataDir, knownIngredients);
  const existing = new Set(existingRecipes.map(({ name }) => recipeKey(name)));
  return chooseVersions(loadEntries(path.join(dataDir, "recipes")))
    .filter(({ recipe }) => !existing.has(recipeKey(recipe.name)))
    .map((entry) => buildRecipe(entry, resolveName))
    .sort((a, b) => compareText(a.id, b.id));
}

module.exports = { buildIndexoticaRecipes, indexoticaSource: source, recipeKey };
