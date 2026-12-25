import type { SupabaseClient } from "@supabase/supabase-js";

export class SaveError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

// Sends a change to Coupe's endpoint (see worker/), which checks it before
// saving. The database does not accept changes sent to it directly.
export async function saveChange(
  client: SupabaseClient,
  method: "POST" | "PUT" | "DELETE",
  path: string,
  errorMessage: string,
  body?: Record<string, unknown>,
): Promise<void> {
  const { data } = await client.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Your session is not available. Please sign in again.");

  let response: Response;
  try {
    response = await fetch(`/api/${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error(errorMessage);
  }
  if (response.status === 401) throw new Error("Your session has expired. Please sign in again.");
  if (!response.ok) throw new SaveError(errorMessage, response.status);
}
