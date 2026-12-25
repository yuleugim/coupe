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
      run_worker_first: ["/api/*", "/mcp", "/.well-known/oauth-protected-resource*"],
    });
  });

  it("runs the endpoint that the build creates", () => {
    const { scripts } = JSON.parse(readFileSync(resolve(process.cwd(), "package.json"), "utf8"));
    expect(config.main).toBe("./dist-worker/index.js");
    expect(scripts.build).toContain("--ssr worker/index.ts --outDir dist-worker");
  });

  it("deploys with one exact version of Wrangler", () => {
    const read = (file: string) => JSON.parse(readFileSync(resolve(process.cwd(), file), "utf8"));
    const version = read("package.json").devDependencies.wrangler;
    const { packages } = read("package-lock.json");
    expect(version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(packages["node_modules/wrangler"].version).toBe(version);
    // Cloudflare builds on Linux, whatever computer the lock file was made on.
    expect(packages).toHaveProperty(["node_modules/@cloudflare/workerd-linux-64"]);
  });

  it("keeps logs, but not Cloudflare's own line with each visitor's address", () => {
    expect(config.observability).toEqual({
      redact_query_string: true,
      logs: { enabled: true, invocation_logs: false },
    });
    expect(config.ratelimits).toMatchObject([{ name: "ERROR_REPORT_LIMIT", simple: { period: 60 } }]);
  });

  it("does not contain the site's settings", () => {
    expect(text).not.toMatch(/VITE_|supabase|COUPE_SAVE_KEY/i);
    expect(config.vars).toBeUndefined();
  });
});
