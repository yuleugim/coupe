import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { createPageFiles } from "../worker/pageFiles";
import { createHeadersFile } from "../worker/siteHeaders";

const indexHtml = readFileSync(resolve(process.cwd(), "index.html"), "utf8");
const supabaseUrl = "https://project.supabase.co";

function readPolicy(headers: string): Record<string, string[]> {
  const [, policy] = headers.match(/^\/\*\n {2}Content-Security-Policy: (.+)\n/)!;
  return Object.fromEntries(
    policy.split("; ").map((rule) => {
      const [name, ...sources] = rule.split(" ");
      return [name, sources];
    }),
  );
}

const inlineScripts = (html: string) =>
  [...new DOMParser().parseFromString(html, "text/html").querySelectorAll("script:not([src])")].map(
    (script) => script.textContent!,
  );
const hashOf = (script: string) =>
  `'sha256-${createHash("sha256").update(script).digest("base64")}'`;

describe("Site headers", () => {
  const headers = createHeadersFile(indexHtml, { supabaseUrl });
  const policy = readPolicy(headers);

  it("allow only Coupe's own files, and connections to Coupe and Supabase", () => {
    expect(policy).toEqual({
      "default-src": ["'self'"],
      "script-src": ["'self'", ...inlineScripts(indexHtml).map(hashOf)],
      "connect-src": ["'self'", supabaseUrl],
      "object-src": ["'none'"],
      "base-uri": ["'none'"],
      "form-action": ["'self'"],
      "frame-ancestors": ["'none'"],
    });
    expect(headers).toContain("\n  X-Frame-Options: DENY\n");
    // Cloudflare skips longer lines.
    for (const line of headers.split("\n")) expect(line.length).toBeLessThan(2_000);
  });

  it("allow the script inside every page", () => {
    const pages = createPageFiles(indexHtml).filter(({ fileName }) => fileName.endsWith(".html"));
    for (const { fileName, source } of [...pages.slice(0, 20), pages.at(-1)!]) {
      const scripts = inlineScripts(source);
      expect(scripts, fileName).toHaveLength(1);
      expect(policy["script-src"]).toContain(hashOf(scripts[0]));
      expect(source).not.toMatch(/<style|\sstyle=|\son\w+=/);
    }
  });

  it("are the same when the files have Windows line endings", () => {
    const windows = indexHtml.replace(/\r?\n/g, "\r\n");
    expect(createHeadersFile(windows, { supabaseUrl })).toBe(
      createHeadersFile(indexHtml.replace(/\r\n/g, "\n"), { supabaseUrl }),
    );
  });

  it("work without accounts, and use only the address of the Supabase setting", () => {
    expect(readPolicy(createHeadersFile(indexHtml))["connect-src"]).toEqual(["'self'"]);
    expect(readPolicy(createHeadersFile(indexHtml, { supabaseUrl: `${supabaseUrl}/` }))["connect-src"]).toEqual([
      "'self'",
      supabaseUrl,
    ]);
  });
});
