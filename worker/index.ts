import type { SaveConfig } from "./database";
import { handleErrorReport, type RateLimiter } from "./errorReports";
import { handleRequest } from "./handleRequest";
import { handleHealthCheck } from "./health";
import { logProblem, noteIfSlow, routeName } from "./log";
import { handleLoginMetadata, handleMcp, isLoginMetadata } from "./mcp";

interface Env {
  ASSETS: { fetch(url: URL): Promise<Response> };
  COUPE_SAVE_KEY?: string;
  ERROR_REPORT_LIMIT?: RateLimiter;
}

function answer(request: Request, env: Env): Promise<Response> | Response {
  // The Supabase settings are public and written in by Vite during the build.
  // The save key is a Cloudflare secret, so it is only read while running.
  const config: SaveConfig = {
    supabaseUrl: import.meta.env.VITE_SUPABASE_URL as string | undefined,
    supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined,
    saveKey: env.COUPE_SAVE_KEY,
  };
  const readSiteFile = (path: string) => env.ASSETS.fetch(new URL(path, request.url));
  const { pathname } = new URL(request.url);
  if (isLoginMetadata(pathname)) return handleLoginMetadata(request, config);
  if (pathname === "/mcp") return handleMcp(request, readSiteFile, config);
  if (pathname === "/api/health") return handleHealthCheck(request, readSiteFile);
  if (pathname === "/api/errors") return handleErrorReport(request, env.ERROR_REPORT_LIMIT);
  return handleRequest(request, config);
}

export default {
  fetch: async (request: Request, env: Env): Promise<Response> => {
    const route = routeName(request);
    const started = Date.now();
    try {
      const response = await answer(request, env);
      noteIfSlow(started, { route });
      if (route.endsWith(" /mcp") && response.status >= 500) {
        logProblem("agent_request_failed", { status: response.status });
      }
      return response;
    } catch (cause) {
      logProblem("request_crashed", { route }, cause);
      return Response.json({ error: "Something went wrong. Try again later." }, { status: 500 });
    }
  },
};
