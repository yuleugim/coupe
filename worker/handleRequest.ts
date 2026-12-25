import { formerIngredients, ingredients, recipeIds } from "virtual:saveable-items";
import { maxNoteLength, maxRating } from "../src/lib/recipeMarks";
import {
  isAgentToken,
  LoginError,
  readToken,
  sendToDatabase,
  type DatabaseRequest,
  type SaveConfig,
} from "./database";
import { logProblem, routeName } from "./log";

// More than any recipe has.
const maxShoppingItems = 50;
// Fits the longest note when each of its characters takes several bytes.
const maxBodyLength = 4_000;
const uuidPattern = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
// Former names are still accepted, because a guest who saved one before it was
// merged takes it along to their account.
const ingredientNames = new Map([...formerIngredients, ...ingredients]);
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
    const token = readToken(request);
    if (!token) throw new LoginError();
    // Agents have their own tools, with their own limits; see mcp.ts.
    if (isAgentToken(token)) throw new RequestError(403, "Agents can't use this address.");

    await sendToDatabase(await readChange(request), token, config);
    return new Response(null, { status: 204 });
  } catch (cause) {
    if (cause instanceof LoginError) return errorResponse(401, "Sign in to save changes.");
    if (cause instanceof RequestError) return errorResponse(cause.status, cause.message);
    logProblem("save_failed", { route: routeName(request) }, cause);
    return errorResponse(502, "Could not save the change.");
  }
}

async function readChange(request: Request): Promise<DatabaseRequest> {
  const { pathname } = new URL(request.url);
  const route = `${request.method} ${pathname}`;

  if (route === "POST /api/bar-ingredients") {
    const { ingredient } = await readBody(request);
    return {
      method: "POST",
      path: "bar_ingredients?on_conflict=user_id,normalized_name",
      prefer: "resolution=ignore-duplicates,return=minimal",
      body: toRow(ingredient),
    };
  }

  const rowId = /^DELETE \/api\/bar-ingredients\/([^/]+)$/.exec(route)?.[1];
  if (rowId) {
    if (!uuidPattern.test(rowId)) throw new RequestError(400, "Invalid ingredient id.");
    return { method: "DELETE", path: `bar_ingredients?id=eq.${rowId}`, prefer: "return=minimal" };
  }

  if (route === "POST /api/shopping-items") {
    const { ingredients: added } = await readBody(request);
    if (!Array.isArray(added) || added.length === 0 || added.length > maxShoppingItems) {
      throw new RequestError(400, "Invalid list of ingredients.");
    }
    return {
      method: "POST",
      path: "shopping_items?on_conflict=user_id,normalized_name",
      prefer: "resolution=ignore-duplicates,return=minimal",
      body: added.map(toRow),
    };
  }

  const itemId = /^DELETE \/api\/shopping-items\/([^/]+)$/.exec(route)?.[1];
  if (itemId) {
    if (!uuidPattern.test(itemId)) throw new RequestError(400, "Invalid item id.");
    return { method: "DELETE", path: `shopping_items?id=eq.${itemId}`, prefer: "return=minimal" };
  }

  const changeId = /^POST \/api\/agent-changes\/([^/]+)\/undo$/.exec(route)?.[1];
  if (changeId) {
    if (!uuidPattern.test(changeId)) throw new RequestError(400, "Invalid change id.");
    return { method: "POST", path: "rpc/undo_agent_change", body: { change_id: changeId } };
  }

  if (route === "PUT /api/recipe-marks") {
    const { recipeId, mark, value } = await readBody(request);
    if (typeof recipeId !== "string" || !knownRecipeIds.has(recipeId)) {
      throw new RequestError(400, "Unknown recipe.");
    }
    if (typeof mark !== "string" || !isValidMark(mark, value)) {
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

function toRow(ingredient: unknown) {
  const name = typeof ingredient === "string" ? ingredientNames.get(ingredient) : undefined;
  if (!name) throw new RequestError(400, "Unknown ingredient.");
  return { name, normalized_name: ingredient };
}

function isValidMark(mark: string, value: unknown): boolean {
  switch (mark) {
    case "tried":
    case "favorite":
      return typeof value === "boolean";
    case "rating":
      return (
        value === null || (Number.isInteger(value) && Number(value) >= 1 && Number(value) <= maxRating)
      );
    case "note":
      // The database can't store a null character.
      return typeof value === "string" && value.length <= maxNoteLength && !value.includes("\0");
    default:
      return false;
  }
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

function errorResponse(status: number, error: string): Response {
  return Response.json({ error }, { status });
}
