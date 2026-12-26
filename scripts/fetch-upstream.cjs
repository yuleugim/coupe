const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

function checkUpstream({ repository, branch, forkedFrom, reviewedUpTo }) {
  if (!/^https:\/\/\S+$/.test(repository)) throw new Error("sources.json: repository must be an https URL");
  if (!/^[\w][\w./-]*$/.test(branch)) throw new Error("sources.json: branch is invalid");
  for (const commit of [forkedFrom, reviewedUpTo]) {
    if (!isCommit(commit)) throw new Error("sources.json: commits must be full 40-character hashes");
  }
}

const isCommit = (value) => /^[0-9a-f]{40}$/.test(value);

function git(args) {
  try {
    return execFileSync("git", args, {
      encoding: "utf8",
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
      stdio: ["ignore", "pipe", "pipe"]
    }).trim();
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new Error("Git is required to download the recipe data, but it was not found.");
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

// Returns the folder holding the given commit, downloading the listed paths if needed.
function fetchCommit({ repository, commit, cacheRoot, sparsePaths }) {
  const target = path.join(cacheRoot, commit);
  if (isComplete(target, commit)) return target;

  // Download straight into the final folder: Windows can refuse to rename a
  // folder that was just written. isComplete rejects an interrupted download.
  removeDir(target);
  fs.mkdirSync(target, { recursive: true });
  try {
    git(["init", "--quiet", "--template=", target]);
    gitIn(target, ["config", "core.autocrlf", "false"]);
    // Indexotica has long file names, which Windows limits by default.
    gitIn(target, ["config", "core.longpaths", "true"]);
    gitIn(target, ["remote", "add", "origin", repository]);
    gitIn(target, ["config", "core.sparseCheckout", "true"]);
    fs.mkdirSync(path.join(target, ".git", "info"), { recursive: true });
    fs.writeFileSync(
      path.join(target, ".git", "info", "sparse-checkout"),
      sparsePaths.join("\n") + "\n"
    );
    gitIn(target, ["fetch", "--quiet", "--depth=1", "--filter=blob:none", "origin", commit]);
    gitIn(target, ["checkout", "--quiet", "--detach", commit]);
    if (!isComplete(target, commit)) throw new Error("The download is incomplete.");
  } catch (error) {
    removeDir(target);
    throw error;
  }
  return target;
}

// Deletes the downloads of other commits.
function keepOnly(cacheRoot, commits) {
  for (const name of fs.readdirSync(cacheRoot)) {
    if (isCommit(name) && !commits.includes(name)) removeDir(path.join(cacheRoot, name));
  }
}

function latestCommit({ repository, branch }) {
  const ref = `refs/heads/${branch}`;
  const [commit] = git(["ls-remote", repository, ref]).split(/\s+/);
  if (!isCommit(commit)) throw new Error(`Branch not found: ${branch}`);
  return commit;
}

module.exports = { checkUpstream, fetchCommit, keepOnly, latestCommit };
