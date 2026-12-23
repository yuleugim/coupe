import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const text = readFileSync(resolve(process.cwd(), "wrangler.jsonc"), "utf8");
const config = JSON.parse(text.replace(/^\s*\/\/.*$/gm, ""));

describe("Cloudflare config", () => {
  it("serves the built site and opens client-side routes directly", () => {
    expect(config.assets).toEqual({
      directory: "./dist",
      not_found_handling: "single-page-application",
    });
  });

  it("has no script of its own", () => {
    expect(config.main).toBeUndefined();
  });

  it("does not contain the site's settings", () => {
    expect(text).not.toMatch(/VITE_|supabase/i);
    expect(config.vars).toBeUndefined();
  });
});
