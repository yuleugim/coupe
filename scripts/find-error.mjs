// Finds the lines of source code behind the places in a log; see docs/monitoring.md.
//   npm run find:error -- index-B8IFTi1M.js:12:3456 [more places]
// Builds the code as it is now, so check out the version that the log is about first.
import { existsSync, readFileSync, rmSync } from "node:fs";
import { SourceMap } from "node:module";
import { dirname, relative, resolve } from "node:path";
import { build } from "vite";

const root = resolve(import.meta.dirname, "..");
const outDir = resolve(root, "node_modules/.cache/coupe-find-error");
const places = process.argv.slice(2).map((text) => /^([\w-]+\.js):(\d+):(\d+)$/.exec(text));
if (places.length === 0 || places.includes(null)) {
  console.error("Give one or more places, such as index-B8IFTi1M.js:12:3456");
  process.exit(1);
}

// The Worker's only file is index.js. Files of the site have a code in their name.
const isWorker = places.every(([, file]) => file === "index.js");
await build({
  root,
  logLevel: "error",
  build: {
    outDir,
    emptyOutDir: true,
    sourcemap: "hidden",
    ...(isWorker && { ssr: "worker/index.ts" }),
  },
});

try {
  for (const [place, file, line, column] of places) {
    const mapFile = resolve(outDir, isWorker ? "" : "assets", `${file}.map`);
    if (!existsSync(mapFile)) {
      console.log(`${place}  not in this version. Check out the commit that was live, and see docs/monitoring.md.`);
      process.exitCode = 1;
      continue;
    }
    const map = new SourceMap(JSON.parse(readFileSync(mapFile, "utf8")));
    const { originalSource, originalLine, originalColumn } = map.findEntry(line - 1, column - 1);
    console.log(
      originalSource
        ? `${place}  ${relative(root, resolve(dirname(mapFile), originalSource)).replaceAll("\\", "/")}:${originalLine + 1}:${originalColumn + 1}`
        : `${place}  has no source`,
    );
  }
} finally {
  rmSync(outDir, { recursive: true, force: true });
}
