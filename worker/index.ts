import { handleRequest } from "./handleRequest";
import { handleMcp } from "./mcp";

interface Env {
  ASSETS: { fetch(url: URL): Promise<Response> };
  COUPE_SAVE_KEY?: string;
}

// The Supabase settings are public and written in by Vite during the build.
// The save key is a Cloudflare secret, so it is only read while running.
export default {
  fetch: (request: Request, env: Env) => {
    if (new URL(request.url).pathname === "/mcp") {
      return handleMcp(request, (path) => env.ASSETS.fetch(new URL(path, request.url)));
    }
    return handleRequest(request, {
      supabaseUrl: import.meta.env.VITE_SUPABASE_URL as string | undefined,
      supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined,
      saveKey: env.COUPE_SAVE_KEY,
    });
  },
};
