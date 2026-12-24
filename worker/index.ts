import type { SaveConfig } from "./database";
import { handleRequest } from "./handleRequest";
import { handleLoginMetadata, handleMcp, isLoginMetadata } from "./mcp";

interface Env {
  ASSETS: { fetch(url: URL): Promise<Response> };
  COUPE_SAVE_KEY?: string;
}

// The Supabase settings are public and written in by Vite during the build.
// The save key is a Cloudflare secret, so it is only read while running.
export default {
  fetch: async (request: Request, env: Env): Promise<Response> => {
    const config: SaveConfig = {
      supabaseUrl: import.meta.env.VITE_SUPABASE_URL as string | undefined,
      supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined,
      saveKey: env.COUPE_SAVE_KEY,
    };
    const { pathname } = new URL(request.url);
    if (isLoginMetadata(pathname)) return handleLoginMetadata(request, config);
    if (pathname === "/mcp") {
      return handleMcp(request, (path) => env.ASSETS.fetch(new URL(path, request.url)), config);
    }
    return handleRequest(request, config);
  },
};
