import { logProblem } from "./log";
import { handleMcp, type ReadSiteFile } from "./mcp";

const search = {
  jsonrpc: "2.0",
  id: 1,
  method: "tools/call",
  params: {
    name: "find_cocktails",
    arguments: { ingredients: ["gin", "campari", "sweet vermouth"], max_missing: 0, limit: 25 },
  },
};

// For a service that checks whether Coupe is up. /mcp only answers agents, so this
// asks it for a cocktail the way an agent does, and answers 200 only if it finds one.
export async function handleHealthCheck(request: Request, readSiteFile: ReadSiteFile): Promise<Response> {
  const headers = { "cache-control": "no-store" };
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(null, { status: 405, headers: { ...headers, allow: "GET, HEAD" } });
  }
  try {
    const response = await handleMcp(
      new Request(new URL("/mcp", request.url), {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: JSON.stringify(search),
      }),
      readSiteFile,
    );
    if (response.ok && (await response.text()).includes("negroni")) {
      return Response.json({ agents: "ok" }, { headers });
    }
    logProblem("health_check_failed", { status: response.status });
  } catch (cause) {
    logProblem("health_check_failed", {}, cause);
  }
  return Response.json({ agents: "failed" }, { status: 503, headers });
}
