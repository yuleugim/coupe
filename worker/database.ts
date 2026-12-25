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

// Supabase couldn't be reached, or refused for another reason. What it answered can quote
// what the person saved, so only its status and error code are kept.
export class DatabaseError extends Error {
  constructor(
    message: "Not configured" | "Unreachable" | "Refused",
    readonly status?: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

// Sends a request as the person whose login it carries. Supabase checks the
// login, so the Worker never handles user ids.
export async function sendToDatabase(
  { method, path, prefer, body }: DatabaseRequest,
  token: string,
  { supabaseUrl, supabaseAnonKey, saveKey }: SaveConfig,
): Promise<Response> {
  if (!supabaseUrl || !supabaseAnonKey) throw new DatabaseError("Not configured");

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
  }).catch(() => {
    throw new DatabaseError("Unreachable");
  });
  if (response.ok) return response;
  if (response.status === 401) throw new LoginError("Supabase refused the login.");
  const code = await readErrorCode(response);
  // Supabase can also answer 429 for reasons of its own. This code is from schema.sql.
  if (response.status === 429 && code === "PT429") {
    throw new DailyLimitError("Agents reached the daily limit.");
  }
  throw new DatabaseError("Refused", response.status, code);
}

// Such as 23505. Anything longer isn't a code.
async function readErrorCode(response: Response): Promise<string | undefined> {
  try {
    const { code } = (await response.json()) as { code?: unknown };
    return typeof code === "string" && /^[A-Z0-9]{3,10}$/.test(code) ? code : undefined;
  } catch {
    return undefined;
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
