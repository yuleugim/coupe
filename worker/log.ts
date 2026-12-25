import { describeError } from "../src/lib/errorDetails";
import { DatabaseError } from "./database";

// The names to filter by in Cloudflare's logs; see docs/monitoring.md.
type LogEvent =
  | "save_failed"
  | "agent_tool_failed"
  | "agent_request_failed"
  | "agent_daily_limit"
  | "health_check_failed"
  | "request_crashed"
  | "slow_request"
  | "browser_error";

type Details = Record<string, string | number | string[] | undefined>;

// Cloudflare makes every field one to filter by. Pass only names and numbers of
// Coupe's own, never anything that a person typed or saved, or part of a login.
export function logProblem(event: LogEvent, details: Details = {}, cause?: unknown): void {
  console.error({ event, ...details, ...(cause !== undefined && describeCause(cause)) });
}

export function logNotice(event: LogEvent, details: Details = {}): void {
  console.warn({ event, ...details });
}

// In milliseconds. Cloudflare's clock only moves while the Worker waits for something,
// so this is nearly all time spent waiting for Supabase.
const slowAfter = 2_000;

export function noteIfSlow(started: number, details: Details): void {
  const duration = Date.now() - started;
  if (duration >= slowAfter) logNotice("slow_request", { ...details, duration });
}

function describeCause(cause: unknown): Details {
  const { error, reason, places } = describeError(cause);
  if (cause instanceof DatabaseError) {
    return { error: "DatabaseError", reason: cause.message, status: cause.status, code: cause.code };
  }
  return { error, reason, places };
}

const routes = [
  "/api/bar-ingredients",
  "/api/shopping-items",
  "/api/recipe-marks",
  "/api/agent-changes",
  "/api/errors",
  "/api/health",
  "/mcp",
];

// The kind of request, without the ids in its address.
export function routeName({ method, url }: Request): string {
  const { pathname } = new URL(url);
  const route = routes.find((start) => pathname === start || pathname.startsWith(`${start}/`));
  return `${method} ${route ?? "other"}`;
}
