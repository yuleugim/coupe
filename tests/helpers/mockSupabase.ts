import { vi } from "vitest";
import { handleRequest } from "../../worker/handleRequest";

export const mockUser = {
  id: "00000000-0000-0000-0000-000000000001",
  email: "mock-user@example.test",
};

export const mockSession = {
  user: mockUser,
  access_token: "mock-access-token",
};

export interface BarRow {
  id: string;
  user_id: string;
  name: string;
  normalized_name: string;
  created_at: string;
}

// The shopping list has the same columns as the bar.
export type ShoppingRow = BarRow;

export interface MarkRow {
  user_id: string;
  recipe_id: string;
  tried: boolean;
  favorite: boolean;
  rating?: number | null;
  note?: string;
}

export interface ChangeRow {
  id: string;
  user_id: string;
  client_name: string;
  kind: "bar" | "list" | "tried" | "favorite" | "rating" | "note";
  was_on_list: boolean;
  old_value: string | null;
  new_value: string | null;
  action: "added" | "removed";
  name: string;
  normalized_name: string;
  created_at: string;
  undone_at: string | null;
}

export interface MockGrant {
  client: { id: string; name: string; uri: string; logo_uri: string };
  scopes: string[];
  granted_at: string;
}

export interface MockSupabaseOptions {
  session?: typeof mockSession | null;
  rows?: BarRow[];
  listError?: string;
  insertError?: string;
  deleteError?: string;
  shopping?: ShoppingRow[];
  shoppingListError?: string;
  shoppingSaveError?: string;
  marks?: MarkRow[];
  marksListError?: string;
  marksSaveError?: string;
  changes?: ChangeRow[];
  undoError?: string;
  grants?: MockGrant[];
  // What Supabase says about an agent's request, or null when it has expired.
  authorization?: object | null;
}

interface MockState {
  session: typeof mockSession | null;
  rows: BarRow[];
  shopping: ShoppingRow[];
  marks: MarkRow[];
  changes: ChangeRow[];
  grants: MockGrant[];
  listeners: Set<(event: string, session: typeof mockSession | null) => void>;
}

export function makeBarRow(overrides: Partial<BarRow> = {}): BarRow {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    user_id: mockUser.id,
    name: "lime juice",
    normalized_name: "lime juice",
    created_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function fakeIngredientTable(state: MockState, table: "rows" | "shopping", listError?: string) {
  return {
    select: (_columns: string) => ({
      order: async (_column: string, _options?: { ascending?: boolean }) =>
        listError
          ? { data: null, error: { message: listError } }
          : {
              data: state[table]
                .filter((row) => row.user_id === state.session?.user.id)
                .sort((a, b) => a.name.localeCompare(b.name)),
              error: null,
            },
    }),
  };
}

function fakeMarksTable(state: MockState, options: MockSupabaseOptions) {
  return {
    select: async (_columns: string) =>
      options.marksListError
        ? { data: null, error: { message: options.marksListError } }
        : {
            data: state.marks
              .filter((row) => row.user_id === state.session?.user.id)
              .map((row) => ({ rating: null, note: "", ...row })),
            error: null,
          },
  };
}

function fakeChangesTable(state: MockState) {
  return {
    select: (_columns: string) => ({
      order: (_column: string, _options?: { ascending?: boolean }) => ({
        limit: async (count: number) => ({
          data: state.changes
            .filter((row) => row.user_id === state.session?.user.id)
            .sort((a, b) => b.created_at.localeCompare(a.created_at))
            .slice(0, count),
          error: null,
        }),
      }),
    }),
  };
}

const databaseUrl = "https://supabase.example.test";

// Runs the app's changes through the real endpoint code, which then writes to
// the fake database below.
function fakeFetch(state: MockState, options: MockSupabaseOptions) {
  return async (input: string | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(input, "https://coupe.example.test");
    if (url.origin !== databaseUrl) {
      return handleRequest(new Request(url, init), {
        supabaseUrl: databaseUrl,
        supabaseAnonKey: "mock-anon-key",
        saveKey: "mock-save-key",
      });
    }
    return writeToDatabase(state, options, url, init);
  };
}

function writeToDatabase(
  state: MockState,
  options: MockSupabaseOptions,
  url: URL,
  init?: RequestInit,
): Response {
  const headers = new Headers(init?.headers);
  const userId = state.session?.user.id;
  if (!userId || headers.get("authorization") !== `Bearer ${state.session?.access_token}`) {
    return new Response(null, { status: 401 });
  }
  if (headers.get("x-coupe-save-key") !== "mock-save-key") {
    return new Response(null, { status: 403 });
  }

  const operation = `${init?.method} ${url.pathname.replace("/rest/v1/", "")}`;
  const failure = {
    "POST bar_ingredients": options.insertError,
    "DELETE bar_ingredients": options.deleteError,
    "POST shopping_items": options.shoppingSaveError,
    "DELETE shopping_items": options.shoppingSaveError,
    "POST recipe_marks": options.marksSaveError,
    "POST rpc/undo_agent_change": options.undoError,
  }[operation];
  if (failure) return new Response(failure, { status: 500 });

  if (init?.method === "DELETE") {
    const id = url.searchParams.get("id")?.replace("eq.", "");
    const table = operation === "DELETE bar_ingredients" ? "rows" : "shopping";
    state[table] = state[table].filter((row) => !(row.id === id && row.user_id === userId));
    return new Response(null, { status: 204 });
  }

  const payload = JSON.parse(String(init?.body));
  if (operation === "POST rpc/undo_agent_change") {
    const change = state.changes.find(
      (row) => row.id === payload.change_id && row.user_id === userId && !row.undone_at,
    );
    if (change) {
      const { name, normalized_name, kind, action, was_on_list } = change;
      const row = makeBarRow({ id: crypto.randomUUID(), name, normalized_name });
      const isOther = (other: BarRow) => other.normalized_name !== normalized_name;
      change.undone_at = "2026-01-02T00:00:00.000Z";
      if (kind === "bar") {
        state.rows = state.rows.filter(isOther);
        if (action === "removed") state.rows.push(row);
        if (was_on_list) state.shopping.push(row);
      } else if (kind === "list") {
        state.shopping = state.shopping.filter(isOther);
        if (action === "removed") state.shopping.push(row);
      } else {
        const marks = state.marks.find(({ recipe_id }) => recipe_id === normalized_name);
        if (marks && kind === "rating") marks.rating = change.old_value ? Number(change.old_value) : null;
        else if (marks && kind === "note") marks.note = change.old_value ?? "";
        else if (marks && (kind === "tried" || kind === "favorite")) marks[kind] = action === "removed";
      }
    }
    return new Response(null, { status: 204 });
  }
  if (operation === "POST bar_ingredients") {
    state.rows.push(
      makeBarRow({ id: crypto.randomUUID(), ...payload, user_id: userId }),
    );
    // As the database's trigger does.
    state.shopping = state.shopping.filter(
      (row) => row.normalized_name !== payload.normalized_name,
    );
  } else if (operation === "POST shopping_items") {
    for (const item of payload) {
      if (state.shopping.some((row) => row.normalized_name === item.normalized_name)) continue;
      state.shopping.push(makeBarRow({ id: crypto.randomUUID(), ...item, user_id: userId }));
    }
  } else {
    // Like the real API, this leaves columns it was not given unchanged.
    const existing = state.marks.find(
      (row) => row.user_id === userId && row.recipe_id === payload.recipe_id,
    );
    if (existing) Object.assign(existing, payload);
    else state.marks.push({ user_id: userId, tried: false, favorite: false, ...payload });
  }
  return new Response(null, { status: 201 });
}

export function createMockSupabase(options: MockSupabaseOptions = {}) {
  const state: MockState = {
    session: options.session === undefined ? mockSession : options.session,
    rows: [...(options.rows ?? [])],
    shopping: [...(options.shopping ?? [])],
    marks: [...(options.marks ?? [])],
    changes: [...(options.changes ?? [])],
    grants: [...(options.grants ?? [])],
    listeners: new Set(),
  };

  const emit = (event: string, session: typeof mockSession | null) => {
    for (const listener of state.listeners) listener(event, session);
  };

  const client = {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: state.session }, error: null })),
      onAuthStateChange: vi.fn(
        (callback: (event: string, session: typeof mockSession | null) => void) => {
          state.listeners.add(callback);
          return {
            data: {
              subscription: {
                unsubscribe: vi.fn(() => state.listeners.delete(callback)),
              },
            },
          };
        },
      ),
      signInWithOAuth: vi.fn(
        async (_options: { provider: string; options?: { redirectTo?: string } }) => ({
          data: { provider: "google", url: "https://accounts.example.test" },
          error: null as Error | null,
        }),
      ),
      oauth: {
        getAuthorizationDetails: vi.fn(async (_id: string) =>
          options.authorization
            ? { data: options.authorization, error: null }
            : { data: null, error: new Error("not found") },
        ),
        approveAuthorization: vi.fn(async (_id: string, _options?: object) => ({
          data: { redirect_url: "https://claude.ai/api/mcp/auth_callback?code=mock-code" },
          error: null as Error | null,
        })),
        denyAuthorization: vi.fn(async (_id: string, _options?: object) => ({
          data: { redirect_url: "https://claude.ai/api/mcp/auth_callback?error=access_denied" },
          error: null as Error | null,
        })),
        listGrants: vi.fn(async () => ({ data: [...state.grants], error: null })),
        revokeGrant: vi.fn(async ({ clientId }: { clientId: string }) => {
          state.grants = state.grants.filter(({ client }) => client.id !== clientId);
          return { data: {}, error: null as Error | null };
        }),
      },
      signOut: vi.fn(async () => {
        state.session = null;
        emit("SIGNED_OUT", null);
        return { error: null };
      }),
    },
    from: vi.fn((table: string) => {
      if (table === "recipe_marks") return fakeMarksTable(state, options);
      if (table === "shopping_items") {
        return fakeIngredientTable(state, "shopping", options.shoppingListError);
      }
      if (table === "agent_changes") return fakeChangesTable(state);
      if (table !== "bar_ingredients") throw new Error(`Unexpected table: ${table}`);
      return fakeIngredientTable(state, "rows", options.listError);
    }),
  };

  vi.stubGlobal("fetch", vi.fn(fakeFetch(state, options)));
  return { client, state };
}

let currentClient: ReturnType<typeof createMockSupabase>["client"] | null = null;

export function setMockClient(client: ReturnType<typeof createMockSupabase>["client"]) {
  currentClient = client;
}

export const mockSupabase = {
  get auth() {
    return currentClient?.auth;
  },
  get from() {
    return currentClient?.from;
  },
};
