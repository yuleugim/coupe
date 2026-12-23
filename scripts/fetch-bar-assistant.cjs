#!/usr/bin/env node

const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const pinPath = path.join(root, "src/data/bar-assistant-source.json");
const cacheRoot = path.join(root, ".cache", "bar-assistant");

// Only the recipe and ingredient records are needed. This skips the images.
const sparsePaths = ["/LICENSE", "/data/cocktails/*/data.json", "/data/ingredients/*/data.json"];

function checkPin(pin) {
  if (!/^https:\/\/\S+$/.test(pin.repository)) {
    throw new Error("bar-assistant-source.json: repository must be an https URL");
  }
  if (!/^[\w][\w./-]*$/.test(pin.branch)) {
    throw new Error("bar-assistant-source.json: branch is invalid");
  }
  if (!/^[0-9a-f]{40}$/.test(pin.commit)) {
    throw new Error("bar-assistant-source.json: commit must be a full 40-character hash");
  }
  return pin;
}

function readPin() {
  return checkPin(JSON.parse(fs.readFileSync(pinPath, "utf8")));
}

function git(args) {
  try {
    return execFileSync("git", args, {
      encoding: "utf8",
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
      stdio: ["ignore", "pipe", "pipe"]
    }).trim();
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new Error("Git is required to download the Bar Assistant data, but it was not found.");
    }
    throw new Error(`git ${args.join(" ")} failed: ${String(error.stderr || error.message).trim()}`);
  }
}

// Naming the Git folder stops Git from falling back to Coupe's own repository.
function gitIn(dir, args) {
  return git([`--git-dir=${path.join(dir, ".git")}`, `--work-tree=${dir}`, ...args]);
}

function isComplete(dir, commit) {
  if (!fs.existsSync(path.join(dir, ".git"))) return false;
  try {
    return (
      gitIn(dir, ["rev-parse", "HEAD"]) === commit && gitIn(dir, ["status", "--porcelain"]) === ""
    );
  } catch {
    return false;
  }
}

function removeDir(dir) {
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

// Returns the folder holding the given commit, downloading it if needed.
function fetchSource(pin) {
  checkPin(pin);
  const target = path.join(cacheRoot, pin.commit);
  if (isComplete(target, pin.commit)) return target;

  console.log(`Downloading Bar Assistant data at ${pin.commit.slice(0, 7)}...`);
  // Download straight into the final folder: Windows can refuse to rename a
  // folder that was just written. isComplete rejects an interrupted download.
  removeDir(target);
  fs.mkdirSync(target, { recursive: true });
  try {
    git(["init", "--quiet", "--template=", target]);
    gitIn(target, ["config", "core.autocrlf", "false"]);
    gitIn(target, ["remote", "add", "origin", pin.repository]);
    gitIn(target, ["config", "core.sparseCheckout", "true"]);
    fs.mkdirSync(path.join(target, ".git", "info"), { recursive: true });
    fs.writeFileSync(
      path.join(target, ".git", "info", "sparse-checkout"),
      sparsePaths.join("\n") + "\n"
    );
    gitIn(target, ["fetch", "--quiet", "--depth=1", "--filter=blob:none", "origin", pin.commit]);
    gitIn(target, ["checkout", "--quiet", "--detach", pin.commit]);
    if (!isComplete(target, pin.commit)) throw new Error("The download is incomplete.");
  } catch (error) {
    removeDir(target);
    throw error;
  }

  for (const name of fs.readdirSync(cacheRoot)) {
    if (name !== pin.commit) removeDir(path.join(cacheRoot, name));
  }
  return target;
}

function latestCommit({ repository, branch }) {
  const ref = `refs/heads/${branch}`;
  const [commit] = git(["ls-remote", repository, ref]).split(/\s+/);
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error(`Branch not found: ${branch}`);
  return commit;
}

if (require.main === module) {
  try {
    console.log(`Bar Assistant data is ready in ${fetchSource(readPin())}`);
  } catch (error) {
    console.error(`Could not fetch the Bar Assistant data: ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { fetchSource, git, latestCommit, pinPath, readPin };
