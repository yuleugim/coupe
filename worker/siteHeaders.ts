import { createHash } from "node:crypto";

// Cloudflare Web Analytics; see src/lib/visits.ts.
const visitsScript = "https://static.cloudflareinsights.com/beacon.min.js";
const visitsAddress = "https://cloudflareinsights.com";

export interface HeaderSettings {
  supabaseUrl?: string;
  countsVisits?: boolean;
}

// What a page may load and connect to. To allow another service, add its address to
// the lines it needs.
function contentPolicy(
  inlineScripts: string[],
  { supabaseUrl, countsVisits }: HeaderSettings,
): string {
  const rules: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'", ...inlineScripts.map(hashOf), ...(countsVisits ? [visitsScript] : [])],
    "connect-src": [
      "'self'",
      ...(supabaseUrl ? [new URL(supabaseUrl).origin] : []),
      ...(countsVisits ? [visitsAddress] : []),
    ],
    "object-src": ["'none'"],
    "base-uri": ["'none'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  return Object.entries(rules)
    .map(([name, sources]) => [name, ...sources].join(" "))
    .join("; ");
}

// Browsers read every line ending as \n before they compare the hash.
const hashOf = (script: string) =>
  `'sha256-${createHash("sha256").update(script.replace(/\r\n?/g, "\n")).digest("base64")}'`;

// The scripts written into the page itself, without a file of their own.
const findInlineScripts = (html: string) =>
  [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(([, script]) => script);

// Writes the `_headers` file, which Cloudflare adds to every page. The build makes
// it because the policy names the exact script in index.html and the Supabase project.
export function createHeadersFile(indexHtml: string, settings: HeaderSettings = {}): string {
  return [
    "/*",
    `  Content-Security-Policy: ${contentPolicy(findInlineScripts(indexHtml), settings)}`,
    "  X-Frame-Options: DENY",
    "",
  ].join("\n");
}
