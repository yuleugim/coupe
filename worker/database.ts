export interface SaveConfig {
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  saveKey?: string;
}

export interface DatabaseRequest {
  method: "GET" | "POST" | "DELETE";
  path: string;
  prefer?: string;
  body?: unknown;
}

// The login is missing, expired, or no longer allowed.
export class LoginError extends Error {}

// Agents have made as many changes to the account as they may in one day.
export class DailyLimitError extends Error {}

// Sends a request as the person whose login it carries. Supabase checks the
// login, so the Worker never handles user ids.
export async function sendToDatabase(
  { method, path, prefer, body }: DatabaseRequest,
  token: string,
  { supabaseUrl, supabaseAnonKey, saveKey }: SaveConfig,
): Promise<Response> {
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
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (response.ok) return response;
  if (response.status === 401) throw new LoginError("Supabase refused the login.");
  if (response.status === 429 && (await isDailyLimit(response.clone()))) {
    throw new DailyLimitError("Agents reached the daily limit.");
  }
  throw new Error(`Supabase answered ${response.status}: ${await response.text()}`);
}

// Supabase can also answer 429 for reasons of its own. This code is from schema.sql.
async function isDailyLimit(response: Response): Promise<boolean> {
  try {
    return ((await response.json()) as { code?: unknown }).code === "PT429";
  } catch {
    return false;
  }
}

export function readToken(request: Request): string | undefined {
  return /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
}

// Logins of connected AI agents carry the agent's id. This only reads the
// token; the database checks that it is genuine.
export function isAgentToken(token: string): boolean {
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return typeof JSON.parse(atob(payload)).client_id === "string";
  } catch {
    return false;
  }
}
