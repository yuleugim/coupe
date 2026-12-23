#!/usr/bin/env node

const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { buildCatalogs, writeCatalogs } = require("./build-cocktails.cjs");
const { compareCatalogs, formatReport } = require("./compare-catalogs.cjs");
const { dataDir, root, sources } = require("./data-sources.cjs");
const { fetchSource, git, latestCommit, readPin } = require("./fetch-sources.cjs");

function readText(file) {
  return fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n").trim();
}

function readCatalogs(dir) {
  const read = (name) => JSON.parse(fs.readFileSync(path.join(dir, name), "utf8"));
  return { cocktails: read("cocktails.json"), ingredients: read("ingredients.json") };
}

function validate(catalogs) {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "coupe-data-"));
  try {
    writeCatalogs(catalogs, tempDir);
    const result = spawnSync(
      process.execPath,
      [path.join(__dirname, "validate-cocktails.cjs"), "--data-dir", tempDir],
      { stdio: "inherit" }
    );
    if (result.status !== 0) {
      throw new Error("The new data failed validation, so nothing was changed.");
    }
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

function main() {
  if (git(["-C", root, "status", "--porcelain", "--", "src/data"]) !== "") {
    throw new Error("src/data has uncommitted changes. Commit or discard them first.");
  }

  const updates = sources.map((source) => {
    const pin = readPin(source);
    return { source, pin, newPin: { ...pin, commit: latestCommit(pin) } };
  });
  const changed = updates.filter(({ pin, newPin }) => pin.commit !== newPin.commit);
  if (changed.length === 0) {
    console.log("Already up to date with every recipe source.");
    return;
  }

  const folders = updates.map(({ source, newPin }) => fetchSource(source, newPin));
  for (const [index, { source }] of updates.entries()) {
    if (readText(path.join(folders[index], "LICENSE")) !== readText(source.licenseNotice)) {
      throw new Error(`The ${source.name} license has changed. Review it before updating.`);
    }
  }

  const catalogs = buildCatalogs(...folders);
  for (const { source, pin, newPin } of changed) {
    console.log(`${source.name} ${pin.commit.slice(0, 7)} -> ${newPin.commit.slice(0, 7)}`);
  }
  console.log(`\n${formatReport(compareCatalogs(readCatalogs(dataDir), catalogs))}\n`);
  validate(catalogs);

  writeCatalogs(catalogs, dataDir);
  for (const { source, newPin } of changed) {
    fs.writeFileSync(source.pinPath, JSON.stringify(newPin, null, 2) + "\n");
  }
  console.log("\nUpdated src/data. Review it with git diff, run npm test, then commit or discard it.");
}

try {
  main();
} catch (error) {
  console.error(`Update stopped: ${error.message}`);
  process.exitCode = 1;
}
