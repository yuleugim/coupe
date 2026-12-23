#!/usr/bin/env node

const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { buildCatalogs, writeCatalogs } = require("./build-cocktails.cjs");
const { compareCatalogs, formatReport } = require("./compare-catalogs.cjs");
const { fetchSource, git, latestCommit, pinPath, readPin } = require("./fetch-bar-assistant.cjs");

const root = path.resolve(__dirname, "..");
const dataDir = path.join(root, "src/data");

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

  const pin = readPin();
  const commit = latestCommit(pin);
  if (commit === pin.commit) {
    console.log(`Already up to date with Bar Assistant ${pin.branch} (${commit.slice(0, 7)}).`);
    return;
  }

  const newPin = { ...pin, commit };
  const sourceDir = fetchSource(newPin);
  const license = readText(path.join(sourceDir, "LICENSE"));
  if (license !== readText(path.join(dataDir, "bar-assistant-LICENSE.txt"))) {
    throw new Error("The Bar Assistant license has changed. Review it before updating.");
  }

  const catalogs = buildCatalogs(sourceDir);
  console.log(`Bar Assistant ${pin.commit.slice(0, 7)} -> ${commit.slice(0, 7)}\n`);
  console.log(`${formatReport(compareCatalogs(readCatalogs(dataDir), catalogs))}\n`);
  validate(catalogs);

  writeCatalogs(catalogs, dataDir);
  fs.writeFileSync(pinPath, JSON.stringify(newPin, null, 2) + "\n");
  console.log("\nUpdated src/data. Review it with git diff, run npm test, then commit or discard it.");
}

try {
  main();
} catch (error) {
  console.error(`Update stopped: ${error.message}`);
  process.exitCode = 1;
}
