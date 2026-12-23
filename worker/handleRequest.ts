import { ingredients, recipeIds } from "virtual:saveable-items";

export interface SaveConfig {
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  saveKey?: string;
}

interface DatabaseRequest {
  method: "POST" | "DELETE";
  path: string;
  prefer?: string;
  body?: Record<string, unknown>;
}

const maxBodyLength = 1_000;
const uuidPattern = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const ingredientNames = new Map(ingredients);
const knownRecipeIds = new Set(recipeIds);

class RequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

// Checks a change against Coupe's own lists, then saves it as the person who
// sent it. Supabase checks their login, so this code never handles user ids.
export async function handleRequest(request: Request, config: SaveConfig): Promise<Response> {
  try {
    const token = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
    if (!token) throw new RequestError(401, "Log in to save changes.");

    await sendToDatabase(await readChange(request), token, config);
    return new Response(null, { status: 204 });
  } catch (cause) {
    if (cause instanceof RequestError) return errorResponse(cause.status, cause.message);
    console.error("Saving failed", cause);
    return errorResponse(502, "Could not save the change.");
  }
}

async function readChange(request: Request): Promise<DatabaseRequest> {
  const { pathname } = new URL(request.url);
  const route = `${request.method} ${pathname}`;

  if (route === "POST /api/bar-ingredients") {
    const { ingredient } = await readBody(request);
    const name = typeof ingredient === "string" ? ingredientNames.get(ingredient) : undefined;
    if (!name) throw new RequestError(400, "Unknown ingredient.");
    return {
      method: "POST",
      path: "bar_ingredients?on_conflict=user_id,normalized_name",
      prefer: "resolution=ignore-duplicates,return=minimal",
      body: { name, normalized_name: ingredient },
    };
  }

  const rowId = /^DELETE \/api\/bar-ingredients\/([^/]+)$/.exec(route)?.[1];
  if (rowId) {
    if (!uuidPattern.test(rowId)) throw new RequestError(400, "Invalid ingredient id.");
    return { method: "DELETE", path: `bar_ingredients?id=eq.${rowId}`, prefer: "return=minimal" };
  }

  if (route === "PUT /api/recipe-marks") {
    const { recipeId, mark, value } = await readBody(request);
    if (typeof recipeId !== "string" || !knownRecipeIds.has(recipeId)) {
      throw new RequestError(400, "Unknown recipe.");
    }
    if ((mark !== "tried" && mark !== "favorite") || typeof value !== "boolean") {
      throw new RequestError(400, "Invalid mark.");
    }
    // Sends only the mark being changed, so saving one never overwrites the other.
    return {
      method: "POST",
      path: "recipe_marks?on_conflict=user_id,recipe_id",
      prefer: "resolution=merge-duplicates,return=minimal",
      body: { recipe_id: recipeId, [mark]: value },
    };
  }

  throw new RequestError(404, "Not found.");
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  if (Number(request.headers.get("content-length")) > maxBodyLength) {
    throw new RequestError(413, "Request is too large.");
  }
  const text = await request.text();
  if (text.length > maxBodyLength) throw new RequestError(413, "Request is too large.");

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new RequestError(400, "Invalid JSON.");
  }
  if (typeof body !== "object" || body === null) throw new RequestError(400, "Invalid JSON.");
  return body as Record<string, unknown>;
}

async function sendToDatabase(
  { method, path, prefer, body }: DatabaseRequest,
  token: string,
  { supabaseUrl, supabaseAnonKey, saveKey }: SaveConfig,
): Promise<void> {
  if (!supabaseUrl || !supabaseAnonKey) throw new Error("Supabase is not configured.");

  const response = await fetch(new URL(`/rest/v1/${path}`, supabaseUrl), {
    method,
    headers: {
      apikey: supabaseAnonKey,
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      ...(prefer && { prefer }),
      ...(saveKey && { "x-coupe-save-key": saveKey }),
    },
    body: body && JSON.stringify(body),
  });
  if (response.ok) return;
  if (response.status === 401) throw new RequestError(401, "Log in to save changes.");
  throw new Error(`Supabase answered ${response.status}: ${await response.text()}`);
}

function errorResponse(status: number, error: string): Response {
  return Response.json({ error }, { status });
}
