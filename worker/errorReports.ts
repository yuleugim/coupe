import { readErrorReport } from "../src/lib/errorReport";
import { logProblem } from "./log";

// Cloudflare's rate limiter, set up in wrangler.jsonc.
export interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

const maxReportLength = 1_500;

// Notes an error that a page reported. Anyone can send something here, so it logs only
// what readErrorReport knows, and only so often for each visitor.
export async function handleErrorReport(request: Request, limiter?: RateLimiter): Promise<Response> {
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { allow: "POST" } });
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return new Response(null, { status: 403 });
  }
  if (Number(request.headers.get("content-length") ?? Infinity) > maxReportLength) {
    return new Response(null, { status: 413 });
  }
  // The address is only counted with, never logged.
  const visitor = request.headers.get("cf-connecting-ip") ?? "unknown";
  if (limiter && !(await limiter.limit({ key: visitor })).success) {
    return new Response(null, { status: 429 });
  }

  const report = readErrorReport(await request.json().catch(() => null));
  if (!report) return new Response(null, { status: 400 });
  logProblem("browser_error", { ...report });
  return new Response(null, { status: 204 });
}
