import { createHash } from "node:crypto";

// Fills in src/serviceWorker.js: which files the installed app keeps for opening
// offline, and a version that changes whenever any of them does.
export function createServiceWorker(code: string, files: string[], indexHtml: string): string {
  const version = createHash("sha256")
    .update(JSON.stringify([code, files, indexHtml]))
    .digest("hex")
    .slice(0, 12);
  return code
    .replace("__FILES__", () => JSON.stringify(files))
    .replace("__VERSION__", () => JSON.stringify(version));
}
