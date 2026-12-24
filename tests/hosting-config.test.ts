import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const text = readFileSync(resolve(process.cwd(), "wrangler.jsonc"), "utf8");
const config = JSON.parse(text.replace(/^\s*\/\/.*$/gm, ""));

describe("Cloudflare config", () => {
  it("serves the built site and answers unknown addresses with the not found page", () => {
    expect(config.assets).toEqual({
      directory: "./dist",
      binding: "ASSETS",
      not_found_handling: "404-page",
      run_worker_first: ["/api/*", "/mcp"],
    });
  });

  it("runs the endpoint that the build creates", () => {
    const { scripts } = JSON.parse(readFileSync(resolve(process.cwd(), "package.json"), "utf8"));
    expect(config.main).toBe("./dist-worker/index.js");
    expect(scripts.build).toContain("--ssr worker/index.ts --outDir dist-worker");
  });

  it("does not contain the site's settings", () => {
    expect(text).not.toMatch(/VITE_|supabase|COUPE_SAVE_KEY/i);
    expect(config.vars).toBeUndefined();
  });
});
