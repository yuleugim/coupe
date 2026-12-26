#!/usr/bin/env node

// Lists what changed in the two sources since they were last reviewed. It only reads:
// anything worth having is copied into data/ by hand.
const fs = require("node:fs");
const path = require("node:path");
const { isDeepStrictEqual } = require("node:util");
const { checkUpstream, fetchCommit, keepOnly, latestCommit } = require("./fetch-upstream.cjs");
const { readData } = require("./recipe-files.cjs");

const cacheDir = path.resolve(__dirname, "../.cache");
const longestValue = 300;

// Where each source keeps its recipes, and the id a recipe has in Coupe.
const layouts = {
  "bar-assistant-data": {
    cache: "bar-assistant",
    sparsePaths: ["/LICENSE", "/data/cocktails/*/data.json"],
    folder: "data/cocktails",
    isRecipe: (file) => /^data\/cocktails\/[^/]+\/data\.json$/.test(file),
    toId: (file) => file.split("/").at(-2)
  },
  indexotica: {
    cache: "indexotica",
    sparsePaths: ["/LICENSE", "/packages/data/data/recipes/"],
    folder: "packages/data/data/recipes",
    isRecipe: (file) => file.endsWith(".json") && !path.posix.basename(file).startsWith("_"),
    toId: (file) => `indexotica-${path.posix.basename(file, ".json")}`
  }
};

// The same drink can be written "Corpse Reviver #2" and "Corpse Reviver No. 2", or
// "Zombie" and "Zombie (1930)".
function recipeKey(name) {
  return name
    .replace(/\([^)]*\)/g, " ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’]/g, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word && !["the", "cocktail", "no", "classic"].includes(word))
    .join("");
}

function readRecipes(dir, { folder, isRecipe }) {
  return new Map(
    fs
      .readdirSync(path.join(dir, folder), { recursive: true })
      .map((name) => `${folder}/${name.split(path.sep).join("/")}`)
      .filter(isRecipe)
      .sort()
      .map((file) => [file, JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"))])
  );
}

const show = (value) => {
  const text = JSON.stringify(value);
  return text.length > longestValue ? `${text.slice(0, longestValue)}…` : text;
};

function describeChanges(before, after) {
  const lines = [];
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const [from, to] = [before[key], after[key]];
    if (isDeepStrictEqual(from, to)) continue;
    // Only the ingredients or steps that differ, not the whole list.
    const [oldItems, newItems] = [from, to].map((value) =>
      Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]
    );
    const missingFrom = (items) => (item) => !items.some((other) => isDeepStrictEqual(item, other));
    const removed = oldItems.filter(missingFrom(newItems));
    const added = newItems.filter(missingFrom(oldItems));
    if (removed.length + added.length === 0) lines.push(`${key}: another order`);
    for (const item of removed) lines.push(`${key} - ${show(item)}`);
    for (const item of added) lines.push(`${key} + ${show(item)}`);
  }
  return lines;
}

// `before` and `after` hold a source's recipes by file; `ours` are Coupe's.
function compareUpstream(before, after, ours, layout) {
  const oursByFile = new Map(ours.map((recipe) => [recipe.source.file, recipe]));
  const oursByName = new Map(ours.map((recipe) => [recipeKey(recipe.name), recipe.id]));
  const result = { added: [], changed: [], moved: [], removed: [], notInCoupe: 0 };

  const gone = [...before.keys()].filter((file) => !after.has(file));
  const movedFrom = new Map();
  for (const file of after.keys()) {
    if (before.has(file)) continue;
    const old = gone.find((candidate) => layout.toId(candidate) === layout.toId(file));
    if (old) movedFrom.set(file, old);
  }

  for (const [file, recipe] of after) {
    const oldFile = movedFrom.get(file) ?? file;
    const old = before.get(oldFile);
    const own = oursByFile.get(oldFile);
    if (!old) {
      result.added.push({ file, name: recipe.name, existing: oursByName.get(recipeKey(recipe.name)) ?? null });
      continue;
    }
    if (own && oldFile !== file) result.moved.push({ id: own.id, from: oldFile, to: file });
    if (isDeepStrictEqual(old, recipe)) continue;
    if (own) {
      result.changed.push({ id: own.id, file, edited: Boolean(own.changedByCoupe), lines: describeChanges(old, recipe) });
    } else {
      result.notInCoupe += 1;
    }
  }
  const movedFiles = new Set(movedFrom.values());
  for (const file of gone) {
    const own = oursByFile.get(file);
    if (own && !movedFiles.has(file)) result.removed.push({ id: own.id, file });
  }
  return result;
}

function formatUpstream({ added, changed, moved, removed, notInCoupe }, fileUrl) {
  const link = (file) => fileUrl + file.split("/").map(encodeURIComponent).join("/");
  const section = (title, items, describe) =>
    items.length === 0 ? [] : [`\n${title}: ${items.length}`, ...items.flatMap(describe)];
  const isNew = ({ existing }) => !existing;
  const lines = [
    ...section("Changed recipes that Coupe has", changed, ({ id, file, edited, lines: changes }) => [
      `  data/recipes/${id}.json${edited ? " (also changed by Coupe)" : ""}`,
      `    ${link(file)}`,
      ...changes.map((line) => `    ${line}`)
    ]),
    ...section("New recipes", added.filter(isNew), ({ name, file }) => [`  ${name}: ${link(file)}`]),
    ...section("New versions of drinks that Coupe has", added.filter((item) => !isNew(item)), ({ name, file, existing }) => [
      `  ${name} (data/recipes/${existing}.json): ${link(file)}`
    ]),
    ...section(`Moved, so "file" under "source" needs the new path`, moved, ({ id, to }) => [
      `  data/recipes/${id}.json: ${to}`
    ]),
    ...section("Removed there, so Coupe's link to the source is dead", removed, ({ id }) => [
      `  data/recipes/${id}.json`
    ])
  ];
  if (notInCoupe > 0) lines.push(`\nChanged recipes that Coupe doesn't have: ${notInCoupe}`);
  return lines.length > 0 ? lines.join("\n") : "\nNo recipe changed.";
}

const readLicense = (dir) =>
  fs.readFileSync(path.join(dir, "LICENSE"), "utf8").replace(/\r\n/g, "\n").trim();

function main() {
  const { recipes, sources } = readData();
  for (const { id, name, fileUrl, upstream } of sources) {
    checkUpstream(upstream);
    const layout = layouts[id];
    const { repository, reviewedUpTo } = upstream;
    const latest = latestCommit(upstream);
    if (latest === reviewedUpTo) {
      console.log(`${name}: nothing new since ${reviewedUpTo.slice(0, 7)}.\n`);
      continue;
    }

    console.log(`${name}: ${repository}/compare/${reviewedUpTo.slice(0, 7)}...${latest.slice(0, 7)}`);
    const cacheRoot = path.join(cacheDir, layout.cache);
    const [before, after] = [reviewedUpTo, latest].map((commit) =>
      fetchCommit({ repository, commit, cacheRoot, sparsePaths: layout.sparsePaths })
    );
    keepOnly(cacheRoot, [reviewedUpTo, latest]);
    if (readLicense(before) !== readLicense(after)) {
      console.log("\nIts license changed. Read it before you copy anything.");
    }
    const changes = compareUpstream(readRecipes(before, layout), readRecipes(after, layout), recipes, layout);
    console.log(formatUpstream(changes, fileUrl));
    console.log(
      `\nWhen you are done with these suggestions, set reviewedUpTo in data/sources.json to\n${latest}\n`
    );
  }
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`Could not check the sources: ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { compareUpstream, formatUpstream, layouts, readRecipes, recipeKey };
